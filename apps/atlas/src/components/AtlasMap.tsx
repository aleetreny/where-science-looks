import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { COPY, PLACE_DENOMINATOR_LABELS } from '../i18n/translations';
import { ATTENTION_SCALE, LOCAL_SHARE_SCALE, NO_DATA_FILL, pickStep } from '../styles/palette';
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
  highlightedPlaceId?: string | null;
  highlightedGroupId?: string | null;
  criterion: GroupCriterionKey;
  denominator: PlaceDenominator;
  zoomed: boolean;
  showCollab: boolean;
  showOdArcs: boolean;
  reducedMotion: boolean;
  onSelectGroup: (id: string) => void;
  onSelectPlace: (id: string) => void;
  onInspectPlace?: (id: string) => void;
  onToggleOdArcs?: () => void;
  onToggleCollab?: () => void;
  onZoomStateChange?: (zoomed: boolean) => void;
}

const VIEW_W = 1000;
const VIEW_H = 520;
const MIN_K = 1;
const MAX_K = 7.5;

interface CameraState {
  tx: number;
  ty: number;
  k: number;
}

function clampCamera(cam: CameraState): CameraState {
  const k = Math.max(MIN_K, Math.min(MAX_K, cam.k));
  if (k <= 1.001) return { tx: 0, ty: 0, k: 1 };
  // Keep the map generously pannable without ever letting the world vanish off-screen
  const marginX = VIEW_W * 0.25;
  const marginY = VIEW_H * 0.25;
  const minTx = VIEW_W - VIEW_W * k - marginX;
  const maxTx = marginX;
  const minTy = VIEW_H - VIEW_H * k - marginY;
  const maxTy = marginY;
  return {
    k,
    tx: Math.max(minTx, Math.min(maxTx, cam.tx)),
    ty: Math.max(minTy, Math.min(maxTy, cam.ty))
  };
}

function buildCurvedArc(x1: number, y1: number, x2: number, y2: number, lift = 0.22): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return `M${x1},${y1} L${x2},${y2}`;
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const bend = Math.min(110, dist * lift);
  const nx = -dy / dist;
  const ny = dx / dist;
  const sign = ny < 0 ? 1 : -1;
  const cx = mx + nx * bend * sign;
  const cy = my + ny * bend * sign;
  return `M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
}

function getChoroplethFill(place: StudiedPlace | undefined, denominator: PlaceDenominator): string {
  if (!place) return NO_DATA_FILL;
  if (denominator === 'localShare') return pickStep(LOCAL_SHARE_SCALE, place.localSharePct).fill;
  return pickStep(ATTENTION_SCALE, getPlaceDenominatorMetric(place, denominator)).fill;
}

function formatCoords(lon: number, lat: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}° ${ns}   ${Math.abs(lon).toFixed(2)}° ${ew}`;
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
  highlightedPlaceId = null,
  highlightedGroupId = null,
  criterion,
  denominator,
  zoomed,
  showCollab,
  showOdArcs,
  reducedMotion,
  onSelectGroup,
  onSelectPlace,
  onInspectPlace,
  onToggleOdArcs,
  onToggleCollab,
  onZoomStateChange
}) => {
  const t = COPY[locale];
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [camera, setCamera] = useState<CameraState>({ tx: 0, ty: 0, k: 1 });
  const cameraRef = useRef<CameraState>({ tx: 0, ty: 0, k: 1 });
  const targetCameraRef = useRef<CameraState>({ tx: 0, ty: 0, k: 1 });
  const rafRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const panRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    baseTx: number;
    baseTy: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    baseTx: 0,
    baseTy: 0,
    moved: false
  });
  const suppressClickUntilRef = useRef<number>(0);

  const [hoveredArcKey, setHoveredArcKey] = useState<string | null>(null);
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
      (f) => normalizeNumericId(f.id) !== '010'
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
    const bordersPath =
      pathGen(mesh(topo, topo.objects.countries, (a, b) => a !== b)) ?? '';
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

  const animateCameraTo = useCallback(
    (rawTarget: CameraState) => {
      const target = clampCamera(rawTarget);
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
        const alpha = 0.18;
        const next: CameraState = {
          tx: cur.tx + (dst.tx - cur.tx) * alpha,
          ty: cur.ty + (dst.ty - cur.ty) * alpha,
          k: cur.k + (dst.k - cur.k) * alpha
        };
        cameraRef.current = next;
        setCamera(next);

        if (
          Math.abs(next.tx - dst.tx) < 0.3 &&
          Math.abs(next.ty - dst.ty) < 0.3 &&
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
    },
    [reducedMotion]
  );

  // Smooth animated camera interpolation when zoomed toggle or active selection changes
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
          const k = 2.6;
          target = clampCamera({
            k,
            tx: VIEW_W * 0.5 - pt[0] * k,
            ty: VIEW_H * 0.5 - pt[1] * k
          });
        }
      }
    }
    animateCameraTo(target);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [zoomed, mode, activeGroup, activePlace, worldGeo, animateCameraTo]);

  // Convert client pointer position to exact SVG viewBox coordinates (respecting preserveAspectRatio="xMidYMid meet")
  const clientToSvgCoords = useCallback((clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [VIEW_W * 0.5, VIEW_H * 0.5];
    const rect = svg.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
    const renderedW = VIEW_W * scale;
    const renderedH = VIEW_H * scale;
    const offsetX = rect.left + (rect.width - renderedW) * 0.5;
    const offsetY = rect.top + (rect.height - renderedH) * 0.5;
    return [
      (clientX - offsetX) / Math.max(scale, 0.001),
      (clientY - offsetY) / Math.max(scale, 0.001)
    ];
  }, []);

  // Native non-passive wheel listener: smooth proportional zoom centered at cursor on BOTH trackpads and mice
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const [mx, my] = clientToSvgCoords(e.clientX, e.clientY);
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 28;
      else if (e.deltaMode === 2) dy *= 200;
      // Clamp single wheel impulse so trackpad pinch/scroll glides gently instead of jumping to max zoom
      const clampedDy = Math.max(-110, Math.min(110, dy));
      const factor = Math.exp(-clampedDy * 0.0028);

      const cur = cameraRef.current;
      const nextK = Math.max(MIN_K, Math.min(MAX_K, cur.k * factor));
      const ratio = nextK / cur.k;
      const next = clampCamera({
        k: nextK,
        tx: nextK <= 1.001 ? 0 : mx - (mx - cur.tx) * ratio,
        ty: nextK <= 1.001 ? 0 : my - (my - cur.ty) * ratio
      });
      cameraRef.current = next;
      targetCameraRef.current = next;
      setCamera(next);
    };

    svg.addEventListener('wheel', onWheelNative, { passive: false });
    return () => svg.removeEventListener('wheel', onWheelNative);
  }, [clientToSvgCoords]);

  // Smooth zoom buttons (+, -, reset)
  const zoomByStep = useCallback(
    (factor: number) => {
      const cur = cameraRef.current;
      const nextK = Math.max(MIN_K, Math.min(MAX_K, cur.k * factor));
      const ratio = nextK / cur.k;
      const cx = VIEW_W * 0.5;
      const cy = VIEW_H * 0.5;
      animateCameraTo({
        k: nextK,
        tx: nextK <= 1.001 ? 0 : cx - (cx - cur.tx) * ratio,
        ty: nextK <= 1.001 ? 0 : cy - (cy - cur.ty) * ratio
      });
    },
    [animateCameraTo]
  );

  const resetCamera = useCallback(() => {
    animateCameraTo({ tx: 0, ty: 0, k: 1 });
    onZoomStateChange?.(false);
  }, [animateCameraTo, onZoomStateChange]);

  // Drag-to-pan ANYWHERE on the map (land, ocean, countries — only clicks <= 5px fire selection!)
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    panRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseTx: cameraRef.current.tx,
      baseTy: cameraRef.current.ty,
      moved: false
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!panRef.current.active || !svgRef.current) return;
    const rawDx = e.clientX - panRef.current.startX;
    const rawDy = e.clientY - panRef.current.startY;
    if (!panRef.current.moved && Math.hypot(rawDx, rawDy) > 5) {
      panRef.current.moved = true;
      setIsDragging(true);
      setHoverInfo(null);
      try {
        svgRef.current.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unavailable
      }
    }
    if (!panRef.current.moved) return;

    const rect = svgRef.current.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
    const dx = rawDx / Math.max(scale, 0.001);
    const dy = rawDy / Math.max(scale, 0.001);
    const next = clampCamera({
      ...cameraRef.current,
      tx: panRef.current.baseTx + dx,
      ty: panRef.current.baseTy + dy
    });
    cameraRef.current = next;
    targetCameraRef.current = next;
    setCamera(next);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!panRef.current.active) return;
    const wasMoved = panRef.current.moved;
    if (panRef.current.pointerId !== null && svgRef.current) {
      try {
        svgRef.current.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    panRef.current.active = false;
    panRef.current.pointerId = null;
    panRef.current.moved = false;
    setIsDragging(false);
    if (wasMoved) {
      suppressClickUntilRef.current = performance.now() + 180;
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const [mx, my] = clientToSvgCoords(e.clientX, e.clientY);
    const cur = cameraRef.current;
    const nextK = Math.min(MAX_K, cur.k * 1.8);
    const ratio = nextK / cur.k;
    animateCameraTo({
      k: nextK,
      tx: mx - (mx - cur.tx) * ratio,
      ty: my - (my - cur.ty) * ratio
    });
  };

  const isClickSuppressed = () => performance.now() < suppressClickUntilRef.current;

  // Compute proportional bubble radii for groups based on active criterion
  const groupRadiusMap = useMemo(() => {
    const vals = allGroups.map((g) => Math.max(0, getGroupCriterionValue(g, criterion)));
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals, minVal + 1e-6);
    const map = new Map<string, number>();
    for (const g of allGroups) {
      if (criterion === 'alpha') {
        map.set(g.id, 3.6);
      } else {
        const norm =
          (Math.max(0, getGroupCriterionValue(g, criterion)) - minVal) / (maxVal - minVal);
        map.set(g.id, 2.4 + norm * 4.4);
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

  const activePlaceIncomingFlows = useMemo(() => {
    if (mode !== 'places' || !activePlace) return [];
    return odFlows
      .filter((f) => f.placeId === activePlace.id || f.placeIso3 === activePlace.countryIso3)
      .sort((a, b) => b.papers - a.papers)
      .slice(0, 12);
  }, [mode, activePlace, odFlows]);

  // Collision-avoided direct destination labels for the active group's top studied countries
  const mapDestinationLabels = useMemo(() => {
    if (mode !== 'groups' || !activeGroup || !showOdArcs) return [];
    const origin = worldGeo.projection([activeGroup.lon, activeGroup.lat]);
    const placed: Array<{ id: string; x: number; y: number; text: string; isLocal: boolean }> = [];
    if (origin) {
      placed.push({ id: '__origin__', x: origin[0], y: origin[1], text: '', isLocal: true });
    }
    const minDist = 42 / Math.sqrt(Math.max(camera.k, 1));
    for (const flow of activeGroupFlows.slice(0, 5)) {
      const place = placeById.get(flow.placeId);
      if (!place) continue;
      const dst = worldGeo.projection([place.lon, place.lat]);
      if (!dst) continue;
      const tooClose = placed.some((p) => Math.hypot(p.x - dst[0], p.y - dst[1]) < minDist);
      if (tooClose) continue;
      const label = locale === 'es' ? place.nameEs : place.name;
      placed.push({
        id: flow.placeId,
        x: dst[0],
        y: dst[1],
        text: `${label} ${flow.papers}`,
        isLocal: flow.isLocal
      });
      if (placed.length >= 5) break;
    }
    return placed.filter((p) => p.id !== '__origin__');
  }, [mode, activeGroup, showOdArcs, activeGroupFlows, placeById, worldGeo, locale, camera.k]);

  const filteredGroupIds = useMemo(() => new Set(groups.map((g) => g.id)), [groups]);
  const invScale = 1 / Math.sqrt(Math.max(camera.k, 1));

  const activeCoordsLabel =
    mode === 'groups' && activeGroup
      ? { name: activeGroup.shortName, coords: formatCoords(activeGroup.lon, activeGroup.lat) }
      : activePlace
        ? {
            name: locale === 'es' ? activePlace.nameEs : activePlace.name,
            coords: formatCoords(activePlace.lon, activePlace.lat)
          }
        : { name: '', coords: '' };

  const showTooltip = (
    e: React.MouseEvent,
    title: string,
    subtitle: string,
    stat: string
  ) => {
    if (isDragging) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    setHoverInfo({
      title,
      subtitle,
      stat,
      x: Math.min(rect.width - 240, Math.max(12, e.clientX - rect.left + 14)),
      y: Math.min(rect.height - 84, Math.max(12, e.clientY - rect.top - 12))
    });
  };

  const hasAnyHighlight = Boolean(highlightedPlaceId || highlightedGroupId || hoveredArcKey);

  return (
    <div ref={wrapRef} className={`atlas-map-wrap ${isDragging ? 'is-dragging' : ''}`}>
      <svg
        ref={svgRef}
        className="atlas-map-svg"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onPointerLeave={() => {
          setHoverInfo(null);
          setHoveredArcKey(null);
        }}
        role="img"
        aria-label={
          mode === 'groups' ? 'Global research groups map' : 'Epistemic attention choropleth map'
        }
      >
        <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="var(--ground)" />

        <g
          transform={`translate(${camera.tx.toFixed(2)}, ${camera.ty.toFixed(2)}) scale(${camera.k.toFixed(4)})`}
        >
          {/* Hydrographic graticule */}
          <path
            d={worldGeo.graticulePath}
            fill="none"
            stroke="var(--grid)"
            strokeWidth={0.5 * invScale}
          />

          {/* Landmasses / Country Choropleth */}
          <g>
            {worldGeo.countryPaths.map((country) => {
              const place = country.iso3 ? placeByIso3.get(country.iso3) : undefined;
              const isSelectedCountry =
                mode === 'places' && activePlace && country.iso3 === activePlace.countryIso3;
              const isHighlightedCountry =
                mode === 'groups' &&
                place &&
                (highlightedPlaceId === place.id || hoveredArcKey === `od-${place.id}`);
              const fill =
                mode === 'places'
                  ? getChoroplethFill(place, denominator)
                  : isHighlightedCountry
                    ? '#D2D2C4'
                    : 'var(--land)';

              return (
                <path
                  key={country.numId + country.name}
                  d={country.d}
                  fill={fill}
                  stroke={
                    isSelectedCountry || isHighlightedCountry ? 'var(--graphite)' : 'var(--coast)'
                  }
                  strokeWidth={((isSelectedCountry || isHighlightedCountry) ? 1.0 : 0.4) * invScale}
                  className={place && mode === 'places' ? 'map-country-interactive' : undefined}
                  onClick={() => {
                    if (isClickSuppressed()) return;
                    if (mode === 'places' && place) {
                      onSelectPlace(place.id);
                    }
                  }}
                  onMouseMove={(e) => {
                    if (mode === 'places' && place) {
                      const ratioText =
                        denominator === 'localShare'
                          ? `${place.localSharePct.toFixed(0)}% ${t.localAuthorship.toLowerCase()}`
                          : `${getPlaceDenominatorMetric(place, denominator).toFixed(2)}× · ${place.papersStudied} docs`;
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
            stroke={mode === 'places' ? 'var(--ground)' : 'var(--coast)'}
            strokeOpacity={mode === 'places' ? 0.9 : 0.55}
            strokeWidth={(mode === 'places' ? 0.6 : 0.35) * invScale}
            pointerEvents="none"
          />

          {/* MODE 1: GROUPS ATLAS OVERLAYS (HOVERABLE & CLICKABLE ARCS!) */}
          {mode === 'groups' &&
            activeGroup &&
            (() => {
              const origin = worldGeo.projection([activeGroup.lon, activeGroup.lat]);
              if (!origin) return null;

              return (
                <g>
                  {/* Partner collaboration edges */}
                  {showCollab &&
                    activeGroupCollabs.map((c) => {
                      const partner = groupById.get(c.partnerId);
                      if (!partner) return null;
                      const dst = worldGeo.projection([partner.lon, partner.lat]);
                      if (!dst) return null;
                      const arcKey = `collab-${c.partnerId}`;
                      const isEmphasized =
                        hoveredArcKey === arcKey || highlightedGroupId === c.partnerId;
                      const arcD = buildCurvedArc(origin[0], origin[1], dst[0], dst[1], 0.16);

                      return (
                        <g key={arcKey} className="map-arc-interactive">
                          <path
                            d={arcD}
                            fill="none"
                            stroke={isEmphasized ? 'var(--uguisu)' : 'var(--slate)'}
                            strokeOpacity={
                              isEmphasized ? 1 : hasAnyHighlight ? 0.22 : 0.72
                            }
                            strokeWidth={
                              (isEmphasized
                                ? 1.9
                                : Math.min(1.35, 0.7 + c.sharedPapers * 0.025)) * invScale
                            }
                            strokeLinecap="round"
                            strokeDasharray={`${0.1 * invScale} ${3 * invScale}`}
                            pointerEvents="none"
                          />
                          <path
                            d={arcD}
                            fill="none"
                            stroke="transparent"
                            strokeWidth={11 * invScale}
                            onMouseEnter={() => setHoveredArcKey(arcKey)}
                            onMouseMove={(e) =>
                              showTooltip(
                                e,
                                `${activeGroup.shortName} ↔ ${partner.shortName}`,
                                locale === 'es'
                                  ? 'Coautoría entre grupos de investigación'
                                  : 'Inter-group co-authorship',
                                locale === 'es'
                                  ? `${c.sharedPapers} publicaciones conjuntas`
                                  : `${c.sharedPapers} co-authored papers`
                              )
                            }
                            onMouseLeave={() => {
                              setHoveredArcKey(null);
                              setHoverInfo(null);
                            }}
                            onClick={() => {
                              if (isClickSuppressed()) return;
                              onSelectGroup(partner.id);
                            }}
                          />
                        </g>
                      );
                    })}

                  {/* Outgoing OD arcs to top studied places */}
                  {showOdArcs &&
                    activeGroupFlows.map((flow) => {
                      const place = placeById.get(flow.placeId);
                      if (!place) return null;
                      const dst = worldGeo.projection([place.lon, place.lat]);
                      if (!dst) return null;
                      const arcKey = `od-${flow.placeId}`;
                      const isEmphasized =
                        hoveredArcKey === arcKey || highlightedPlaceId === flow.placeId;
                      const width =
                        (isEmphasized
                          ? 2.1
                          : Math.min(1.65, 0.6 + Math.sqrt(flow.papers) * 0.085)) * invScale;
                      const arcD = buildCurvedArc(origin[0], origin[1], dst[0], dst[1], 0.24);
                      const placeLabel = locale === 'es' ? place.nameEs : place.name;

                      return (
                        <g key={flow.id} className="map-arc-interactive">
                          <path
                            d={arcD}
                            fill="none"
                            stroke={isEmphasized ? 'var(--uguisu)' : 'var(--graphite)'}
                            strokeOpacity={
                              isEmphasized
                                ? 1
                                : hasAnyHighlight
                                  ? 0.18
                                  : flow.isLocal
                                    ? 0.9
                                    : 0.7
                            }
                            strokeWidth={width}
                            strokeDasharray={
                              flow.isLocal ? undefined : `${4 * invScale} ${2.5 * invScale}`
                            }
                            pointerEvents="none"
                          />
                          <circle
                            cx={dst[0]}
                            cy={dst[1]}
                            r={(isEmphasized ? 3.2 : 2.1) * invScale}
                            fill={isEmphasized ? 'var(--uguisu)' : 'var(--graphite)'}
                            fillOpacity={isEmphasized || !hasAnyHighlight ? 0.95 : 0.28}
                            pointerEvents="none"
                          />
                          <path
                            d={arcD}
                            fill="none"
                            stroke="transparent"
                            strokeWidth={11 * invScale}
                            onMouseEnter={() => setHoveredArcKey(arcKey)}
                            onMouseMove={(e) =>
                              showTooltip(
                                e,
                                `${activeGroup.shortName} → ${placeLabel}`,
                                flow.isLocal
                                  ? locale === 'es'
                                    ? 'Estudia su propio país (investigación local)'
                                    : 'Studies home country (local research)'
                                  : locale === 'es'
                                    ? 'Estudia otro país (investigación externa)'
                                    : 'Studies foreign country (external research)',
                                locale === 'es'
                                  ? `${flow.papers} publicaciones · clic para abrir país`
                                  : `${flow.papers} papers · click to inspect country`
                              )
                            }
                            onMouseLeave={() => {
                              setHoveredArcKey(null);
                              setHoverInfo(null);
                            }}
                            onClick={() => {
                              if (isClickSuppressed()) return;
                              if (onInspectPlace) onInspectPlace(place.id);
                              else onSelectPlace(place.id);
                            }}
                          />
                        </g>
                      );
                    })}
                </g>
              );
            })()}

          {/* MODE 1: RESEARCH GROUP MARKERS (inactive first, active LAST) */}
          {mode === 'groups' && (
            <g>
              {allGroups
                .filter((g) => g.id !== activeGroup?.id)
                .map((group) => {
                  const pt = worldGeo.projection([group.lon, group.lat]);
                  if (!pt) return null;
                  const inFilter = filteredGroupIds.has(group.id);
                  const baseR = (groupRadiusMap.get(group.id) ?? 5.5) * invScale;

                  return (
                    <g
                      key={group.id}
                      className="map-node"
                      onClick={() => {
                        if (isClickSuppressed()) return;
                        onSelectGroup(group.id);
                      }}
                      onMouseMove={(e) =>
                        showTooltip(
                          e,
                          group.shortName,
                          `${group.city}, ${group.country}`,
                          `${formatGroupCriterionBadge(group, criterion)} · ${group.articlesCount} art.`
                        )
                      }
                      onMouseLeave={() => setHoverInfo(null)}
                    >
                      <circle
                        cx={pt[0]}
                        cy={pt[1]}
                        r={baseR}
                        fill="var(--graphite)"
                        fillOpacity={inFilter ? 0.42 : 0.1}
                        stroke="var(--ground)"
                        strokeWidth={0.6 * invScale}
                      />
                    </g>
                  );
                })}

              {activeGroup &&
                (() => {
                  const pt = worldGeo.projection([activeGroup.lon, activeGroup.lat]);
                  if (!pt) return null;
                  const baseR = (groupRadiusMap.get(activeGroup.id) ?? 5.8) * invScale;
                  return (
                    <g
                      key={`active-${activeGroup.id}`}
                      className="map-node is-selected-node"
                      onClick={() => {
                        if (isClickSuppressed()) return;
                        onSelectGroup(activeGroup.id);
                      }}
                      onMouseMove={(e) =>
                        showTooltip(
                          e,
                          activeGroup.shortName,
                          `${activeGroup.city}, ${activeGroup.country}`,
                          `${formatGroupCriterionBadge(activeGroup, criterion)} · ${activeGroup.articlesCount} art.`
                        )
                      }
                      onMouseLeave={() => setHoverInfo(null)}
                    >
                      <circle
                        cx={pt[0]}
                        cy={pt[1]}
                        r={baseR + 9 * invScale}
                        fill="none"
                        stroke="var(--uguisu)"
                        strokeWidth={0.6 * invScale}
                        className={reducedMotion ? undefined : 'map-pulse-ring'}
                      />
                      <circle
                        cx={pt[0]}
                        cy={pt[1]}
                        r={baseR + 3.5 * invScale}
                        fill="var(--ground)"
                        stroke="var(--graphite)"
                        strokeWidth={0.75 * invScale}
                      />
                      <circle
                        cx={pt[0]}
                        cy={pt[1]}
                        r={Math.max(3 * invScale, baseR * 0.8)}
                        fill="var(--uguisu)"
                      />
                    </g>
                  );
                })()}

              {/* Direct destination labels rendered LAST on top with ground halo for crisp readability */}
              {showOdArcs &&
                mapDestinationLabels.map((lbl) => {
                  const isEmph =
                    highlightedPlaceId === lbl.id || hoveredArcKey === `od-${lbl.id}`;
                  return (
                    <text
                      key={`lbl-${lbl.id}`}
                      x={lbl.x + 7 * invScale}
                      y={lbl.y + 3 * invScale}
                      fontSize={8.5 * invScale}
                      fontFamily="var(--font-sans)"
                      fill={isEmph ? 'var(--uguisu)' : 'var(--graphite)'}
                      fillOpacity={isEmph || !hasAnyHighlight ? 0.92 : 0.25}
                      stroke="var(--ground)"
                      strokeWidth={3.2 * invScale}
                      strokeLinejoin="round"
                      paintOrder="stroke"
                      pointerEvents="none"
                    >
                      {lbl.text}
                    </text>
                  );
                })}
            </g>
          )}

          {/* MODE 2: WHERE SCIENCE LOOKS — HOVERABLE INCOMING OD ARCS */}
          {mode === 'places' &&
            activePlace &&
            (() => {
              const dst = worldGeo.projection([activePlace.lon, activePlace.lat]);
              if (!dst) return null;
              const placeLabel = locale === 'es' ? activePlace.nameEs : activePlace.name;

              return (
                <g>
                  {activePlaceIncomingFlows.map((flow) => {
                    const originGroup = groupById.get(flow.groupId);
                    if (!originGroup) return null;
                    const src = worldGeo.projection([originGroup.lon, originGroup.lat]);
                    if (!src) return null;
                    const arcKey = `in-${flow.groupId}`;
                    const isEmph =
                      hoveredArcKey === arcKey || highlightedGroupId === flow.groupId;
                    const width =
                      (isEmph ? 2.1 : Math.min(1.8, 0.6 + Math.sqrt(flow.papers) * 0.1)) * invScale;
                    const arcD = buildCurvedArc(src[0], src[1], dst[0], dst[1], 0.25);

                    return (
                      <g key={`in-${flow.id}`} className="map-arc-interactive">
                        <path
                          d={arcD}
                          fill="none"
                          stroke={isEmph ? 'var(--uguisu)' : 'var(--graphite)'}
                          strokeOpacity={
                            isEmph ? 1 : hasAnyHighlight ? 0.22 : flow.isLocal ? 0.95 : 0.78
                          }
                          strokeWidth={width}
                          strokeDasharray={
                            flow.isLocal ? undefined : `${4 * invScale} ${2.5 * invScale}`
                          }
                          pointerEvents="none"
                        />
                        <circle
                          cx={src[0]}
                          cy={src[1]}
                          r={(isEmph ? 3.2 : 2.1) * invScale}
                          fill={isEmph ? 'var(--uguisu)' : 'var(--graphite)'}
                          stroke="var(--ground)"
                          strokeWidth={0.6 * invScale}
                          pointerEvents="none"
                        />
                        <path
                          d={arcD}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={11 * invScale}
                          onMouseEnter={() => setHoveredArcKey(arcKey)}
                          onMouseMove={(e) =>
                            showTooltip(
                              e,
                              `${originGroup.shortName} → ${placeLabel}`,
                              flow.isLocal
                                ? locale === 'es'
                                  ? 'Grupo local estudiando su propio país'
                                  : 'Local group studying home country'
                                : locale === 'es'
                                  ? `Grupo extranjero (${originGroup.city})`
                                  : `External group (${originGroup.city})`,
                              locale === 'es'
                                ? `${flow.papers} publicaciones · clic para abrir grupo`
                                : `${flow.papers} papers · click to inspect group`
                            )
                          }
                          onMouseLeave={() => {
                            setHoveredArcKey(null);
                            setHoverInfo(null);
                          }}
                          onClick={() => {
                            if (isClickSuppressed()) return;
                            onSelectGroup(originGroup.id);
                          }}
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })()}

          {/* MODE 2: ACTIVE PLACE TARGET RETICLE */}
          {mode === 'places' &&
            activePlace &&
            (() => {
              const pt = worldGeo.projection([activePlace.lon, activePlace.lat]);
              if (!pt) return null;
              const r =
                (3.4 + Math.min(2.6, Math.sqrt(activePlace.papersStudied) * 0.1)) * invScale;

              return (
                <g
                  key={`active-place-${activePlace.id}`}
                  className="map-node is-selected-node"
                  onClick={() => {
                    if (isClickSuppressed()) return;
                    onSelectPlace(activePlace.id);
                  }}
                  onMouseMove={(e) =>
                    showTooltip(
                      e,
                      locale === 'es' ? activePlace.nameEs : activePlace.name,
                      `${activePlace.localSharePct.toFixed(0)}% ${t.localAuthorship.toLowerCase()}`,
                      `${activePlace.papersStudied} docs · ${getPlaceDenominatorMetric(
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
                    r={r + 8 * invScale}
                    fill="none"
                    stroke="var(--graphite)"
                    strokeWidth={0.6 * invScale}
                    className={reducedMotion ? undefined : 'map-pulse-ring'}
                  />
                  <circle
                    cx={pt[0]}
                    cy={pt[1]}
                    r={r + 2.6 * invScale}
                    fill="var(--sheet)"
                    stroke="var(--graphite)"
                    strokeWidth={0.8 * invScale}
                  />
                  <circle cx={pt[0]} cy={pt[1]} r={r * 0.55} fill="var(--graphite)" />
                </g>
              );
            })()}
        </g>
      </svg>

      {/* Architectural zoom & pan controls (+ / - / 1x) */}
      <div className="map-zoom-controls" aria-label="Map zoom controls">
        <button
          type="button"
          className="map-zoom-btn"
          onClick={() => zoomByStep(1.45)}
          aria-label={locale === 'es' ? 'Acercar mapa' : 'Zoom in'}
          title={locale === 'es' ? 'Acercar (o rueda del ratón)' : 'Zoom in (or scroll wheel)'}
        >
          +
        </button>
        <button
          type="button"
          className="map-zoom-btn"
          onClick={() => zoomByStep(1 / 1.45)}
          disabled={camera.k <= 1.01}
          aria-label={locale === 'es' ? 'Alejar mapa' : 'Zoom out'}
          title={locale === 'es' ? 'Alejar' : 'Zoom out'}
        >
          −
        </button>
        {camera.k > 1.05 && (
          <button
            type="button"
            className="map-zoom-btn map-zoom-reset num"
            onClick={resetCamera}
            aria-label={t.zoomGlobal}
            title={t.zoomGlobal}
          >
            1×
          </button>
        )}
      </div>

      {/* Coordinates of the selected item + subtle drag hint */}
      <div className="map-coord-plate" aria-live="polite">
        <span className="map-coord-name">{activeCoordsLabel.name}</span>
        <span className="num">{activeCoordsLabel.coords}</span>
      </div>

      {/* Plain-language interactive legend */}
      <div className="map-legend-plate">
        {mode === 'groups' ? (
          <>
            <button
              type="button"
              className={`legend-item legend-btn ${showOdArcs ? '' : 'is-off'}`}
              onClick={onToggleOdArcs}
              title={
                locale === 'es'
                  ? 'Mostrar u ocultar qué países estudia este grupo'
                  : 'Toggle countries studied by this group'
              }
            >
              <svg className="legend-line" viewBox="0 0 24 4" aria-hidden="true">
                <line x1="0" y1="2" x2="24" y2="2" />
              </svg>
              {locale === 'es' ? 'Estudia su país' : 'Studies home country'}
            </button>
            <button
              type="button"
              className={`legend-item legend-btn ${showOdArcs ? '' : 'is-off'}`}
              onClick={onToggleOdArcs}
            >
              <svg className="legend-line" viewBox="0 0 24 4" aria-hidden="true">
                <line x1="0" y1="2" x2="24" y2="2" strokeDasharray="4 2.5" />
              </svg>
              {locale === 'es' ? 'Estudia otro país' : 'Studies foreign country'}
            </button>
            <button
              type="button"
              className={`legend-item legend-btn ${showCollab ? '' : 'is-off'}`}
              onClick={onToggleCollab}
              title={
                locale === 'es'
                  ? 'Mostrar u ocultar coautorías con otros grupos'
                  : 'Toggle co-authorships with partner labs'
              }
            >
              <svg className="legend-line is-dotted" viewBox="0 0 24 4" aria-hidden="true">
                <line x1="1" y1="2" x2="24" y2="2" strokeDasharray="0.1 3" />
              </svg>
              {locale === 'es' ? 'Coautoría con otro grupo' : 'Co-authorship with lab'}
            </button>
          </>
        ) : (
          (() => {
            const scale = denominator === 'localShare' ? LOCAL_SHARE_SCALE : ATTENTION_SCALE;
            return (
              <div className="legend-scale">
                <span className="legend-title">{PLACE_DENOMINATOR_LABELS[denominator][locale]}</span>
                <div className="legend-steps">
                  {scale.map((step) => (
                    <span key={step.fill + step.max} className="legend-step">
                      <span className="legend-swatch" style={{ background: step.fill }} />
                      <span className="legend-step-label num">
                        {locale === 'es' ? step.labelEs : step.labelEn}
                      </span>
                    </span>
                  ))}
                </div>
                <div className="legend-ends">
                  <span>
                    {denominator === 'localShare'
                      ? locale === 'es'
                        ? 'Paracaídas (externa)'
                        : 'Parachute (external)'
                      : t.epistemicDesert}
                  </span>
                  <span>
                    {denominator === 'localShare'
                      ? locale === 'es'
                        ? 'Autoría local'
                        : 'Local authorship'
                      : t.overRepresented}
                  </span>
                </div>
              </div>
            );
          })()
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
          <div className="map-tooltip-stat num">{hoverInfo.stat}</div>
        </div>
      )}
    </div>
  );
};
