import React, { useEffect, useMemo, useRef, useState } from 'react';
import { geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import worldAtlasRaw from 'world-atlas/countries-110m.json';
import {
  NATURAL_EARTH_NAME_TO_ISO3,
  normalizeNumericId,
  NUMERIC_TO_ISO3
} from '../data/countryIso';
import { COPY, PILLAR_COLORS, PLACE_DENOMINATOR_LABELS } from '../i18n/translations';
import type {
  AtlasViewMode,
  CollabEdge,
  GroupCriterionKey,
  Locale,
  OdFlow,
  PlaceDenominator,
  ResearchGroup,
  StudiedPlace
} from '../types/atlas';
import {
  formatGroupCriterionBadge,
  getGroupCriterionValue,
  getPlaceDenominatorMetric
} from '../utils/wheelMath';

interface AtlasMapProps {
  mode: Extract<AtlasViewMode, 'groups' | 'places'>;
  locale: Locale;
  groups: ResearchGroup[];
  allGroups: ResearchGroup[];
  places: StudiedPlace[];
  allPlaces: StudiedPlace[];
  odFlows: OdFlow[];
  collabEdges: CollabEdge[];
  selectedGroupId: string;
  selectedPlaceId: string;
  criterion: GroupCriterionKey;
  denominator: PlaceDenominator;
  zoomed: boolean;
  showCollab: boolean;
  showOdArcs: boolean;
  reducedMotion: boolean;
  onSelectGroup: (id: string) => void;
  onSelectPlace: (id: string) => void;
}

const VIEW_W = 1000;
const VIEW_H = 520;

interface CameraState {
  tx: number;
  ty: number;
  k: number;
}

function buildCurvedArc(x1: number, y1: number, x2: number, y2: number, lift = 0.22): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return `M${x1},${y1} L${x2},${y2}`;
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  // Bend gracefully toward northern arc so flows read clearly like cartographic rhumb curves
  const bend = Math.min(115, dist * lift);
  const nx = -dy / dist;
  const ny = dx / dist;
  const sign = ny < 0 ? 1 : -1;
  const cx = mx + nx * bend * sign;
  const cy = my + ny * bend * sign;
  return `M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
}

function getChoroplethFill(place: StudiedPlace | undefined, denominator: PlaceDenominator): string {
  if (!place) return 'var(--land)';
  if (denominator === 'localShare') {
    const pct = place.localSharePct;
    if (pct < 24) return '#C85B42'; // parachute-heavy alert
    if (pct < 42) return '#D9A96A'; // external majority
    if (pct < 60) return '#9CB4C9'; // balanced / mixed
    if (pct < 72) return '#5FA193'; // local majority
    return '#1E7A69'; // strongly local-led
  }

  const ratio = getPlaceDenominatorMetric(place, denominator);
  if (ratio < 0.22) return '#B93B1F'; // acute epistemic desert
  if (ratio < 0.52) return '#D67C63'; // under-studied
  if (ratio < 0.92) return '#DFC297'; // below parity
  if (ratio < 1.65) return '#C5D8D1'; // near parity
  if (ratio < 3.0) return '#5C9D8F'; // high attention
  return '#176E5D'; // dense hotspot
}

function formatCoords(lon: number, lat: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns}  ${Math.abs(lon).toFixed(2)}°${ew}`;
}

export const AtlasMap: React.FC<AtlasMapProps> = ({
  mode,
  locale,
  groups,
  allGroups,
  places,
  allPlaces,
  odFlows,
  collabEdges,
  selectedGroupId,
  selectedPlaceId,
  criterion,
  denominator,
  zoomed,
  showCollab,
  showOdArcs,
  reducedMotion,
  onSelectGroup,
  onSelectPlace
}) => {
  const t = COPY[locale];
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [camera, setCamera] = useState<CameraState>({ tx: 0, ty: 0, k: 1 });
  const cameraRef = useRef<CameraState>({ tx: 0, ty: 0, k: 1 });
  const targetCameraRef = useRef<CameraState>({ tx: 0, ty: 0, k: 1 });
  const rafRef = useRef<number | null>(null);
  const panRef = useRef<{ active: boolean; startX: number; startY: number; baseTx: number; baseTy: number }>({
    active: false,
    startX: 0,
    startY: 0,
    baseTx: 0,
    baseTy: 0
  });

  const [hoverInfo, setHoverInfo] = useState<{
    title: string;
    subtitle: string;
    stat: string;
    x: number;
    y: number;
  } | null>(null);

  // Build world geometry once from bundled Natural Earth 110m TopoJSON
  const worldGeo = useMemo(() => {
    const topo = worldAtlasRaw as unknown as Topology<{ countries: GeometryCollection }>;
    const countriesFc = feature(topo, topo.objects.countries) as FeatureCollection<Geometry>;
    const filteredFeatures: Feature<Geometry>[] = countriesFc.features.filter(
      (f) => normalizeNumericId(f.id) !== '010' // exclude Antarctica for tighter inhabited-world framing
    );
    const filteredFc: FeatureCollection<Geometry> = {
      type: 'FeatureCollection',
      features: filteredFeatures
    };
    const projection = geoNaturalEarth1().fitExtent(
      [
        [18, 18],
        [VIEW_W - 18, VIEW_H - 22]
      ],
      filteredFc
    );
    const pathGen = geoPath(projection);
    const bordersPath = pathGen(
      mesh(topo, topo.objects.countries, (a, b) => a !== b)
    ) ?? '';
    const graticulePath = pathGen(geoGraticule10()) ?? '';

    const countryPaths = filteredFeatures.map((feat) => {
      const numId = normalizeNumericId(feat.id);
      const rawName = String((feat.properties as { name?: string } | null)?.name ?? '');
      const iso3 =
        (numId ? NUMERIC_TO_ISO3[numId] : undefined) ??
        NATURAL_EARTH_NAME_TO_ISO3[rawName] ??
        '';
      return {
        numId: numId || rawName,
        iso3,
        name: rawName || iso3,
        d: pathGen(feat) ?? ''
      };
    });

    return { projection, countryPaths, bordersPath, graticulePath };
  }, []);

  const groupById = useMemo(() => new Map(allGroups.map((g) => [g.id, g])), [allGroups]);
  const placeById = useMemo(() => new Map(allPlaces.map((p) => [p.id, p])), [allPlaces]);
  const placeByIso3 = useMemo(() => {
    const map = new Map<string, StudiedPlace>();
    for (const p of allPlaces) {
      if (!map.has(p.countryIso3)) map.set(p.countryIso3, p);
    }
    return map;
  }, [allPlaces]);

  const activeGroup = groupById.get(selectedGroupId) ?? groups[0] ?? allGroups[0];
  const activePlace = placeById.get(selectedPlaceId) ?? places[0] ?? allPlaces[0];

  // Smooth animated camera interpolation when zoomed or active item changes
  useEffect(() => {
    let target: CameraState = { tx: 0, ty: 0, k: 1 };
    if (zoomed) {
      const focusCoord: [number, number] | null =
        mode === 'groups' && activeGroup
          ? [activeGroup.lon, activeGroup.lat]
          : mode === 'places' && activePlace
            ? [activePlace.lon, activePlace.lat]
            : null;
      if (focusCoord) {
        const pt = worldGeo.projection(focusCoord);
        if (pt) {
          const k = 2.85;
          const tx = VIEW_W * 0.5 - pt[0] * k;
          const ty = VIEW_H * 0.5 - pt[1] * k;
          target = { tx, ty, k };
        }
      }
    }

    targetCameraRef.current = target;

    if (reducedMotion) {
      cameraRef.current = target;
      setCamera(target);
      return;
    }

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const animate = () => {
      const cur = cameraRef.current;
      const dst = targetCameraRef.current;
      const alpha = 0.14;
      const next: CameraState = {
        tx: cur.tx + (dst.tx - cur.tx) * alpha,
        ty: cur.ty + (dst.ty - cur.ty) * alpha,
        k: cur.k + (dst.k - cur.k) * alpha
      };
      cameraRef.current = next;
      setCamera(next);

      if (
        Math.abs(next.tx - dst.tx) < 0.35 &&
        Math.abs(next.ty - dst.ty) < 0.35 &&
        Math.abs(next.k - dst.k) < 0.004
      ) {
        cameraRef.current = dst;
        setCamera(dst);
        rafRef.current = null;
        return;
      }
      rafRef.current = requestAnimationFrame(animate);
    };
    rafRef.current = requestAnimationFrame(animate);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [zoomed, mode, activeGroup, activePlace, worldGeo, reducedMotion]);

  // Direct pointer pan on the SVG plate
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-interactive="true"]')) return;
    panRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseTx: cameraRef.current.tx,
      baseTy: cameraRef.current.ty
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!panRef.current.active || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = VIEW_W / Math.max(rect.width, 1);
    const scaleY = VIEW_H / Math.max(rect.height, 1);
    const dx = (e.clientX - panRef.current.startX) * scaleX;
    const dy = (e.clientY - panRef.current.startY) * scaleY;
    const next = {
      ...cameraRef.current,
      tx: panRef.current.baseTx + dx,
      ty: panRef.current.baseTy + dy
    };
    cameraRef.current = next;
    targetCameraRef.current = next;
    setCamera(next);
  };

  const handlePointerUp = () => {
    panRef.current.active = false;
  };

  const handleWheelZoom = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * VIEW_W;
    const my = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * VIEW_H;
    const cur = cameraRef.current;
    const factor = e.deltaY < 0 ? 1.16 : 0.86;
    const nextK = Math.max(1, Math.min(6, cur.k * factor));
    const ratio = nextK / cur.k;
    const next: CameraState = {
      k: nextK,
      tx: nextK === 1 ? 0 : mx - (mx - cur.tx) * ratio,
      ty: nextK === 1 ? 0 : my - (my - cur.ty) * ratio
    };
    cameraRef.current = next;
    targetCameraRef.current = next;
    setCamera(next);
  };

  // Compute proportional bubble radii for groups based on active criterion
  const groupRadiusMap = useMemo(() => {
    const vals = allGroups.map((g) => Math.max(0, getGroupCriterionValue(g, criterion)));
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals, minVal + 1e-6);
    const map = new Map<string, number>();
    for (const g of allGroups) {
      if (criterion === 'alpha') {
        map.set(g.id, 5.8);
      } else {
        const norm = (Math.max(0, getGroupCriterionValue(g, criterion)) - minVal) / (maxVal - minVal);
        map.set(g.id, 4.4 + norm * 5.6);
      }
    }
    return map;
  }, [allGroups, criterion]);

  // Active group's outgoing OD flows & partner collaborations
  const activeGroupFlows = useMemo(() => {
    if (mode !== 'groups' || !activeGroup) return [];
    return odFlows
      .filter((f) => f.groupId === activeGroup.id)
      .sort((a, b) => b.papers - a.papers)
      .slice(0, 7);
  }, [mode, activeGroup, odFlows]);

  const activeGroupCollabs = useMemo(() => {
    if (mode !== 'groups' || !activeGroup) return [];
    return collabEdges
      .filter((e) => e.sourceGroupId === activeGroup.id || e.targetGroupId === activeGroup.id)
      .map((e) => ({
        partnerId: e.sourceGroupId === activeGroup.id ? e.targetGroupId : e.sourceGroupId,
        sharedPapers: e.sharedPapers
      }))
      .sort((a, b) => b.sharedPapers - a.sharedPapers)
      .slice(0, 6);
  }, [mode, activeGroup, collabEdges]);

  // Active place's top incoming OD flows from global labs (capped at 12 for cartographic clarity)
  const activePlaceIncomingFlows = useMemo(() => {
    if (mode !== 'places' || !activePlace) return [];
    return odFlows
      .filter((f) => f.placeId === activePlace.id || f.placeIso3 === activePlace.countryIso3)
      .sort((a, b) => b.papers - a.papers)
      .slice(0, 12);
  }, [mode, activePlace, odFlows]);

  const filteredGroupIds = useMemo(() => new Set(groups.map((g) => g.id)), [groups]);
  const invScale = 1 / Math.sqrt(Math.max(camera.k, 1));

  const activeCoordsLabel =
    mode === 'groups' && activeGroup
      ? `${activeGroup.shortName}  ${formatCoords(activeGroup.lon, activeGroup.lat)}`
      : activePlace
        ? `${locale === 'es' ? activePlace.nameEs : activePlace.name}  ${formatCoords(
            activePlace.lon,
            activePlace.lat
          )}`
        : '';

  const showTooltip = (
    e: React.MouseEvent,
    title: string,
    subtitle: string,
    stat: string
  ) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    setHoverInfo({
      title,
      subtitle,
      stat,
      x: Math.min(rect.width - 210, Math.max(12, e.clientX - rect.left + 14)),
      y: Math.min(rect.height - 76, Math.max(12, e.clientY - rect.top - 12))
    });
  };

  return (
    <div className="atlas-map-wrap">
      <svg
        ref={svgRef}
        className="atlas-map-svg"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          handlePointerUp();
          setHoverInfo(null);
        }}
        onWheel={handleWheelZoom}
        role="img"
        aria-label={mode === 'groups' ? 'Global research groups map' : 'Epistemic attention choropleth map'}
      >
        <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="var(--ocean)" />

        <g transform={`translate(${camera.tx.toFixed(2)}, ${camera.ty.toFixed(2)}) scale(${camera.k.toFixed(4)})`}>
          {/* Hydrographic graticule */}
          <path
            d={worldGeo.graticulePath}
            fill="none"
            stroke="#CAD4D3"
            strokeWidth={0.55 * invScale}
            strokeDasharray="2 3"
          />

          {/* Landmasses / Country Choropleth */}
          <g>
            {worldGeo.countryPaths.map((country) => {
              const place = country.iso3 ? placeByIso3.get(country.iso3) : undefined;
              const isSelectedCountry =
                mode === 'places' && activePlace && country.iso3 === activePlace.countryIso3;
              const fill =
                mode === 'places' ? getChoroplethFill(place, denominator) : 'var(--land)';

              return (
                <path
                  key={country.numId + country.name}
                  d={country.d}
                  fill={fill}
                  stroke={isSelectedCountry ? 'var(--ink)' : 'var(--ocean)'}
                  strokeWidth={(isSelectedCountry ? 1.5 : 0.45) * invScale}
                  data-interactive={place ? 'true' : undefined}
                  className={place && mode === 'places' ? 'map-country-interactive' : undefined}
                  onClick={() => {
                    if (mode === 'places' && place) {
                      onSelectPlace(place.id);
                    }
                  }}
                  onMouseMove={(e) => {
                    if (mode === 'places' && place) {
                      const ratioText =
                        denominator === 'localShare'
                          ? `${place.localSharePct.toFixed(0)}% ${t.localAuthorship.toLowerCase()}`
                          : `${getPlaceDenominatorMetric(place, denominator).toFixed(2)}× / ${place.papersStudied} docs`;
                      showTooltip(
                        e,
                        locale === 'es' ? place.nameEs : place.name,
                        `${place.activeGroupsCount} ${t.groupsStudying.toLowerCase()}`,
                        ratioText
                      );
                    }
                  }}
                  onMouseLeave={() => setHoverInfo(null)}
                />
              );
            })}
          </g>

          {/* Subtle interior borders */}
          <path
            d={worldGeo.bordersPath}
            fill="none"
            stroke="#F6F8F4"
            strokeOpacity="0.65"
            strokeWidth={0.45 * invScale}
            pointerEvents="none"
          />

          {/* MODE 1: GROUPS ATLAS OVERLAYS */}
          {mode === 'groups' && activeGroup && (() => {
            const origin = worldGeo.projection([activeGroup.lon, activeGroup.lat]);
            if (!origin) return null;

            return (
              <g pointerEvents="none">
                {/* Partner collaboration edges */}
                {showCollab &&
                  activeGroupCollabs.map((c) => {
                    const partner = groupById.get(c.partnerId);
                    if (!partner) return null;
                    const dst = worldGeo.projection([partner.lon, partner.lat]);
                    if (!dst) return null;
                    return (
                      <path
                        key={`collab-${c.partnerId}`}
                        d={buildCurvedArc(origin[0], origin[1], dst[0], dst[1], 0.16)}
                        fill="none"
                        stroke="var(--ink-muted)"
                        strokeOpacity="0.5"
                        strokeWidth={Math.min(2.2, 0.8 + c.sharedPapers * 0.04) * invScale}
                        strokeDasharray={`${3 * invScale} ${3 * invScale}`}
                      />
                    );
                  })}

                {/* Outgoing OD arcs to top studied places */}
                {showOdArcs &&
                  activeGroupFlows.map((flow) => {
                    const place = placeById.get(flow.placeId);
                    if (!place) return null;
                    const dst = worldGeo.projection([place.lon, place.lat]);
                    if (!dst) return null;
                    const strokeColor = flow.isLocal ? 'var(--verdigris)' : 'var(--cobalt)';
                    const width = Math.min(3.4, 1.05 + Math.sqrt(flow.papers) * 0.18) * invScale;
                    return (
                      <g key={flow.id}>
                        <path
                          d={buildCurvedArc(origin[0], origin[1], dst[0], dst[1], 0.24)}
                          fill="none"
                          stroke={strokeColor}
                          strokeOpacity={flow.isLocal ? 0.85 : 0.72}
                          strokeWidth={width}
                          strokeLinecap="round"
                        />
                        <circle
                          cx={dst[0]}
                          cy={dst[1]}
                          r={3.2 * invScale}
                          fill={strokeColor}
                          stroke="var(--surface)"
                          strokeWidth={0.9 * invScale}
                        />
                      </g>
                    );
                  })}
              </g>
            );
          })()}

          {/* MODE 1: RESEARCH GROUP MARKERS (inactive first, active LAST so it is never buried) */}
          {mode === 'groups' && (
            <g>
              {allGroups
                .filter((g) => g.id !== activeGroup?.id)
                .map((group) => {
                  const pt = worldGeo.projection([group.lon, group.lat]);
                  if (!pt) return null;
                  const inFilter = filteredGroupIds.has(group.id);
                  const baseR = (groupRadiusMap.get(group.id) ?? 5.5) * invScale;
                  const fill = PILLAR_COLORS[group.dominantPillar];

                  return (
                    <g
                      key={group.id}
                      data-interactive="true"
                      className="map-node"
                      onClick={() => onSelectGroup(group.id)}
                      onMouseMove={(e) =>
                        showTooltip(
                          e,
                          group.shortName,
                          `${group.city}, ${group.country}`,
                          `${formatGroupCriterionBadge(group, criterion)} / ${group.articlesCount} art.`
                        )
                      }
                      onMouseLeave={() => setHoverInfo(null)}
                    >
                      <circle
                        cx={pt[0]}
                        cy={pt[1]}
                        r={baseR}
                        fill={fill}
                        fillOpacity={inFilter ? 0.82 : 0.2}
                        stroke="var(--surface)"
                        strokeWidth={0.9 * invScale}
                      />
                    </g>
                  );
                })}

              {activeGroup && (() => {
                const pt = worldGeo.projection([activeGroup.lon, activeGroup.lat]);
                if (!pt) return null;
                const baseR = (groupRadiusMap.get(activeGroup.id) ?? 5.8) * invScale;
                return (
                  <g
                    key={`active-${activeGroup.id}`}
                    data-interactive="true"
                    className="map-node is-selected-node"
                    onClick={() => onSelectGroup(activeGroup.id)}
                    onMouseMove={(e) =>
                      showTooltip(
                        e,
                        activeGroup.shortName,
                        `${activeGroup.city}, ${activeGroup.country}`,
                        `${formatGroupCriterionBadge(activeGroup, criterion)} / ${activeGroup.articlesCount} art.`
                      )
                    }
                    onMouseLeave={() => setHoverInfo(null)}
                  >
                    <circle
                      cx={pt[0]}
                      cy={pt[1]}
                      r={baseR + 10 * invScale}
                      fill="none"
                      stroke="var(--vermilion)"
                      strokeWidth={1.35 * invScale}
                      className={reducedMotion ? undefined : 'map-pulse-ring'}
                    />
                    <circle
                      cx={pt[0]}
                      cy={pt[1]}
                      r={baseR + 4.2 * invScale}
                      fill="var(--surface)"
                      fillOpacity="0.9"
                      stroke="var(--ink)"
                      strokeWidth={1.25 * invScale}
                    />
                    <circle
                      cx={pt[0]}
                      cy={pt[1]}
                      r={Math.max(4.8 * invScale, baseR * 1.12)}
                      fill="var(--vermilion)"
                      stroke="var(--surface)"
                      strokeWidth={1.6 * invScale}
                    />
                  </g>
                );
              })()}
            </g>
          )}

          {/* MODE 2: WHERE SCIENCE LOOKS — INCOMING OD ARCS & PLACE MARKERS */}
          {mode === 'places' && activePlace && (() => {
            const dst = worldGeo.projection([activePlace.lon, activePlace.lat]);
            if (!dst) return null;

            return (
              <g pointerEvents="none">
                {activePlaceIncomingFlows.map((flow) => {
                  const originGroup = groupById.get(flow.groupId);
                  if (!originGroup) return null;
                  const src = worldGeo.projection([originGroup.lon, originGroup.lat]);
                  if (!src) return null;
                  const strokeColor = flow.isLocal ? 'var(--verdigris)' : 'var(--cobalt)';
                  const width = Math.min(3.5, 1.1 + Math.sqrt(flow.papers) * 0.2) * invScale;

                  return (
                    <g key={`in-${flow.id}`}>
                      <path
                        d={buildCurvedArc(src[0], src[1], dst[0], dst[1], 0.25)}
                        fill="none"
                        stroke={strokeColor}
                        strokeOpacity={flow.isLocal ? 0.92 : 0.78}
                        strokeWidth={width}
                        strokeLinecap="round"
                      />
                      <circle
                        cx={src[0]}
                        cy={src[1]}
                        r={3.2 * invScale}
                        fill={strokeColor}
                        stroke="var(--surface)"
                        strokeWidth={0.9 * invScale}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })()}

          {/* MODE 2: ACTIVE PLACE TARGET RETICLE (keep choropleth clean without 190 overlapping dots) */}
          {mode === 'places' && activePlace && (() => {
            const pt = worldGeo.projection([activePlace.lon, activePlace.lat]);
            if (!pt) return null;
            const r = (4.2 + Math.min(3.4, Math.sqrt(activePlace.papersStudied) * 0.12)) * invScale;

            return (
              <g
                key={`active-place-${activePlace.id}`}
                data-interactive="true"
                className="map-node is-selected-node"
                onClick={() => onSelectPlace(activePlace.id)}
                onMouseMove={(e) =>
                  showTooltip(
                    e,
                    locale === 'es' ? activePlace.nameEs : activePlace.name,
                    `${activePlace.localSharePct.toFixed(0)}% ${t.localAuthorship.toLowerCase()}`,
                    `${activePlace.papersStudied} docs / ${getPlaceDenominatorMetric(
                      activePlace,
                      denominator
                    ).toFixed(2)}×`
                  )
                }
                onMouseLeave={() => setHoverInfo(null)}
              >
                <circle
                  cx={pt[0]}
                  cy={pt[1]}
                  r={r + 8.5 * invScale}
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth={1.45 * invScale}
                  className={reducedMotion ? undefined : 'map-pulse-ring'}
                />
                <circle
                  cx={pt[0]}
                  cy={pt[1]}
                  r={r + 3.2 * invScale}
                  fill="var(--surface)"
                  fillOpacity="0.88"
                  stroke="var(--ink)"
                  strokeWidth={1.15 * invScale}
                />
                <circle
                  cx={pt[0]}
                  cy={pt[1]}
                  r={r}
                  fill="var(--ink)"
                  stroke="var(--surface)"
                  strokeWidth={1.5 * invScale}
                />
              </g>
            );
          })()}
        </g>
      </svg>

      {/* Live coordinate plate readout (bottom-left corner) */}
      <div className="map-coord-plate" aria-live="polite">
        <span className="mono-tabular">{activeCoordsLabel}</span>
      </div>

      {/* Crisp Cartographic Legend (bottom-right corner) */}
      <div className="map-legend-plate">
        {mode === 'groups' ? (
          <>
            <span className="legend-item">
              <span className="legend-line is-verdigris" />
              {t.localStudy}
            </span>
            <span className="legend-item">
              <span className="legend-line is-cobalt" />
              {t.externalStudy}
            </span>
            <span className="legend-item">
              <span className="legend-line is-dashed" />
              {t.collabLinks}
            </span>
          </>
        ) : denominator === 'localShare' ? (
          <>
            <span className="legend-denom-tag mono-tabular">
              {PLACE_DENOMINATOR_LABELS.localShare[locale]}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#C85B42' }} />
              &lt;25%
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#D9A96A' }} />
              25–42%
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#9CB4C9' }} />
              42–60%
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#1E7A69' }} />
              &gt;70%
            </span>
          </>
        ) : (
          <>
            <span className="legend-denom-tag mono-tabular">
              {PLACE_DENOMINATOR_LABELS[denominator][locale]}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#B93B1F' }} />
              {t.epistemicDesert} (&lt;0.2×)
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#DFC297' }} />
              0.5–0.9×
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#C5D8D1' }} />
              {t.parity}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: '#176E5D' }} />
              {t.overRepresented} (&gt;3×)
            </span>
          </>
        )}
      </div>

      {/* Hover Tooltip */}
      {hoverInfo && (
        <div
          className="map-tooltip"
          style={{ left: `${hoverInfo.x}px`, top: `${hoverInfo.y}px` }}
          role="status"
        >
          <div className="map-tooltip-title">{hoverInfo.title}</div>
          <div className="map-tooltip-sub">{hoverInfo.subtitle}</div>
          <div className="map-tooltip-stat mono-tabular">{hoverInfo.stat}</div>
        </div>
      )}
    </div>
  );
};
