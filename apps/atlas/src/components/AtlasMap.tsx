import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import worldAtlasRaw from 'world-atlas/countries-110m.json';
import {
  COUNTRY_NAME_ES,
  NATURAL_EARTH_NAME_TO_ISO3,
  normalizeNumericId,
  NUMERIC_TO_ISO3
} from '../data/countryIso';
import { COPY, GROUP_CRITERIA_LABELS, PLACE_DENOMINATOR_LABELS } from '../i18n/translations';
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
  attentionShort,
  countryNameFromIso3,
  criterionValueText,
  fmtNum,
  fmtPct,
  placeName
} from '../utils/narrative';
import { getGroupCriterionValue, getPlaceDenominatorMetric } from '../utils/wheelMath';

interface AtlasMapProps {
  mode: Extract<AtlasViewMode, 'groups' | 'places'>;
  locale: Locale;
  groups: ResearchGroup[];
  allGroups: ResearchGroup[];
  places: StudiedPlace[];
  allPlaces: StudiedPlace[];
  odFlows: OdFlow[];
  collabEdges: CollabEdge[];
  collabCountById: Map<string, number>;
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
  /** Groups view: select a group in place. Places view: open the group in the Groups view. */
  onSelectGroup: (id: string) => void;
  /** Places view: select a country in place. */
  onSelectPlace: (id: string) => void;
  /** Groups view: open a country in the Places view. */
  onInspectPlace: (id: string) => void;
  onToggleOdArcs?: () => void;
  onToggleCollab?: () => void;
  onZoomStateChange?: (zoomed: boolean) => void;
}

const VIEW_W = 1000;
const VIEW_H = 520;
const MIN_K = 1;
const MAX_K = 7.5;
/** Below this zoom the plate is not pannable, so a press is always a click. */
const PANNABLE_K = 1.01;
/** A press must travel this far (px) before it becomes a pan; anything shorter is a click. */
const DRAG_THRESHOLD_PX = 8;

interface CameraState {
  tx: number;
  ty: number;
  k: number;
}

interface HoverInfo {
  title: string;
  subtitle: string;
  stat: string;
  action?: string;
  x: number;
  y: number;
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
  if (!place || place.papersStudied <= 0) return NO_DATA_FILL;
  if (denominator === 'localShare') return pickStep(LOCAL_SHARE_SCALE, place.localSharePct).fill;
  return pickStep(ATTENTION_SCALE, getPlaceDenominatorMetric(place, denominator)).fill;
}

/** Fill for countries the active group studies, and for the one under the pointer (Groups view). */
const STUDIED_FILL = '#D2D2C9';
const HOVER_FILL = '#C9C9BE';

export const AtlasMap: React.FC<AtlasMapProps> = ({
  mode,
  locale,
  groups,
  allGroups,
  places,
  allPlaces,
  odFlows,
  collabEdges,
  collabCountById,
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
  const es = locale === 'es';
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [camera, setCamera] = useState<CameraState>({ tx: 0, ty: 0, k: 1 });
  const cameraRef = useRef<CameraState>({ tx: 0, ty: 0, k: 1 });
  const targetCameraRef = useRef<CameraState>({ tx: 0, ty: 0, k: 1 });
  const rafRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const panRef = useRef<{
    active: boolean;
    canPan: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    baseTx: number;
    baseTy: number;
    moved: boolean;
  }>({
    active: false,
    canPan: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    baseTx: 0,
    baseTy: 0,
    moved: false
  });
  const suppressClickUntilRef = useRef<number>(0);

  const [hoveredArcKey, setHoveredArcKey] = useState<string | null>(null);
  const [hoveredIso3, setHoveredIso3] = useState<string | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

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
      if (nextK <= 1.001) onZoomStateChange?.(false);
    },
    [animateCameraTo, onZoomStateChange]
  );

  const resetCamera = useCallback(() => {
    animateCameraTo({ tx: 0, ty: 0, k: 1 });
    onZoomStateChange?.(false);
  }, [animateCameraTo, onZoomStateChange]);

  /*
   * Press / drag / click.
   * At 1× the plate cannot pan, so a press never turns into a drag and every
   * click (mouse or trackpad tap, however shaky) reaches the country, arc or
   * marker underneath. Once zoomed in, a press that travels more than 8px pans
   * the plate and swallows the click that follows it; shorter presses still click.
   */
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const canPan = cameraRef.current.k > PANNABLE_K;
    if (canPan && rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    panRef.current = {
      active: true,
      canPan,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseTx: cameraRef.current.tx,
      baseTy: cameraRef.current.ty,
      moved: false
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pan = panRef.current;
    if (!pan.active || !pan.canPan || !svgRef.current) return;
    const rawDx = e.clientX - pan.startX;
    const rawDy = e.clientY - pan.startY;
    if (!pan.moved && Math.hypot(rawDx, rawDy) > DRAG_THRESHOLD_PX) {
      pan.moved = true;
      setIsDragging(true);
      setHoverInfo(null);
      try {
        svgRef.current.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unavailable
      }
    }
    if (!pan.moved) return;

    const rect = svgRef.current.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
    const next = clampCamera({
      ...cameraRef.current,
      tx: pan.baseTx + rawDx / Math.max(scale, 0.001),
      ty: pan.baseTy + rawDy / Math.max(scale, 0.001)
    });
    cameraRef.current = next;
    targetCameraRef.current = next;
    setCamera(next);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const pan = panRef.current;
    if (!pan.active) return;
    const wasMoved = pan.moved;
    if (wasMoved && svgRef.current) {
      try {
        svgRef.current.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    panRef.current = { ...pan, active: false, pointerId: null, moved: false };
    if (wasMoved) {
      setIsDragging(false);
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

  // Proportional bubble radii for groups based on active criterion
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

  // Every country the active group studies (for hover text and the faint tint)
  const activeGroupFlowByPlace = useMemo(() => {
    const map = new Map<string, OdFlow>();
    if (mode !== 'groups' || !activeGroup) return map;
    for (const f of odFlows) {
      if (f.groupId === activeGroup.id) map.set(f.placeIso3, f);
    }
    return map;
  }, [mode, activeGroup, odFlows]);

  // Active group's top outgoing flows (drawn as lines) & partner collaborations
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
    const placed: Array<{ id: string; x: number; y: number; text: string }> = [];
    if (origin) placed.push({ id: '__origin__', x: origin[0], y: origin[1], text: '' });
    const minDist = 42 / Math.sqrt(Math.max(camera.k, 1));
    for (const flow of activeGroupFlows.slice(0, 5)) {
      const place = placeById.get(flow.placeId);
      if (!place) continue;
      const dst = worldGeo.projection([place.lon, place.lat]);
      if (!dst) continue;
      const tooClose = placed.some((p) => Math.hypot(p.x - dst[0], p.y - dst[1]) < minDist);
      if (tooClose) continue;
      placed.push({
        id: flow.placeId,
        x: dst[0],
        y: dst[1],
        text: `${placeName(place, locale)} ${fmtNum(flow.papers, locale)}`
      });
      if (placed.length >= 6) break;
    }
    return placed.filter((p) => p.id !== '__origin__');
  }, [mode, activeGroup, showOdArcs, activeGroupFlows, placeById, worldGeo, locale, camera.k]);

  const filteredGroupIds = useMemo(() => new Set(groups.map((g) => g.id)), [groups]);
  const invScale = 1 / Math.sqrt(Math.max(camera.k, 1));
  const isPannable = camera.k > PANNABLE_K;

  const countryLabel = (iso3: string, fallback: string) => {
    const place = iso3 ? placeByIso3.get(iso3) : undefined;
    return place ? placeName(place, locale) : countryNameFromIso3(iso3, fallback, locale, COUNTRY_NAME_ES);
  };

  const groupCountryLabel = (g: ResearchGroup) => countryLabel(g.countryIso3, g.country);

  const showTooltip = (e: React.MouseEvent, info: Omit<HoverInfo, 'x' | 'y'>) => {
    if (panRef.current.moved) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    setHoverInfo({
      ...info,
      x: Math.min(rect.width - 244, Math.max(12, e.clientX - rect.left + 14)),
      y: Math.min(rect.height - 104, Math.max(12, e.clientY - rect.top - 12))
    });
  };

  const clearHover = () => {
    setHoverInfo(null);
    setHoveredArcKey(null);
    setHoveredIso3(null);
  };

  const hasAnyHighlight = Boolean(highlightedPlaceId || highlightedGroupId || hoveredArcKey);

  const criterionLabel = GROUP_CRITERIA_LABELS[criterion][locale];
  const groupStat = (g: ResearchGroup) =>
    criterion === 'alpha'
      ? `${fmtNum(g.articlesCount + g.preprintsCount, locale)} ${es ? 'trabajos' : 'works'}`
      : `${criterionLabel}: ${criterionValueText(g, criterion, locale, collabCountById.get(g.id) ?? 0)}`;

  const attentionLine = (place: StudiedPlace) => {
    if (denominator === 'localShare') {
      return es
        ? `${fmtPct(place.localSharePct, locale)} firmado por grupos locales`
        : `${fmtPct(place.localSharePct, locale)} written by local groups`;
    }
    const ratio = getPlaceDenominatorMetric(place, denominator);
    const by = PLACE_DENOMINATOR_LABELS[denominator][locale].toLowerCase();
    return es
      ? `Atención ${by}: ${attentionShort(ratio, locale)}`
      : `Attention ${by}: ${attentionShort(ratio, locale)}`;
  };

  /* ---------- Country hover & click (both views) ---------- */

  const handleCountryMove = (
    e: React.MouseEvent,
    iso3: string,
    rawName: string,
    place: StudiedPlace | undefined
  ) => {
    const name = countryLabel(iso3, rawName);
    if (!place || place.papersStudied <= 0) {
      setHoveredIso3(place ? iso3 : null);
      setHoveredArcKey(null);
      showTooltip(e, {
        title: name,
        subtitle: es
          ? 'Sin trabajos geolocalizados en el corpus'
          : 'No geolocated works in the corpus',
        stat: '',
        action: place
          ? mode === 'places'
            ? es
              ? 'Clic para ver el país'
              : 'Click to view the country'
            : es
              ? 'Clic para verlo en Lugares'
              : 'Click to open in Places'
          : undefined
      });
      return;
    }

    setHoveredIso3(iso3);
    const papersText = `${fmtNum(place.papersStudied, locale)} ${es ? 'trabajos' : 'works'} · ${fmtNum(
      place.activeGroupsCount,
      locale
    )} ${es ? 'grupos' : 'groups'}`;

    if (mode === 'places') {
      setHoveredArcKey(null);
      const isSelected = activePlace && place.id === activePlace.id;
      showTooltip(e, {
        title: name,
        subtitle: attentionLine(place),
        stat: papersText,
        action: isSelected
          ? es
            ? 'Seleccionado'
            : 'Selected'
          : es
            ? 'Clic para ver el país'
            : 'Click to view the country'
      });
      return;
    }

    // Groups view: tie the country to the active group when it studies it
    const flow = activeGroupFlowByPlace.get(iso3);
    setHoveredArcKey(flow && showOdArcs ? `od-${flow.placeId}` : null);
    showTooltip(e, {
      title: name,
      subtitle:
        flow && activeGroup
          ? es
            ? `${fmtNum(flow.papers, locale)} trabajos de ${activeGroup.shortName} sobre este país`
            : `${fmtNum(flow.papers, locale)} works by ${activeGroup.shortName} on this country`
          : attentionLine({ ...place }),
      stat: papersText,
      action: es
        ? 'Clic para ver el país en Lugares'
        : 'Click to open the country in Places'
    });
  };

  const handleCountryClick = (place: StudiedPlace | undefined) => {
    if (isClickSuppressed() || !place) return;
    if (mode === 'places') onSelectPlace(place.id);
    else onInspectPlace(place.id);
  };

  /* ---------- Render ---------- */

  const origin =
    mode === 'groups' && activeGroup ? worldGeo.projection([activeGroup.lon, activeGroup.lat]) : null;
  const placeTarget =
    mode === 'places' && activePlace ? worldGeo.projection([activePlace.lon, activePlace.lat]) : null;

  return (
    <div
      ref={wrapRef}
      className={`atlas-map-wrap ${isDragging ? 'is-dragging' : ''} ${isPannable ? 'is-pannable' : ''}`}
    >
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
        onPointerLeave={clearHover}
        role="img"
        aria-label={
          mode === 'groups'
            ? es
              ? 'Mapa de grupos de investigación y países que estudian'
              : 'Map of research groups and the countries they study'
            : es
              ? 'Mapa de atención científica por país'
              : 'Map of scientific attention by country'
        }
      >
        <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="var(--ground)" />

        <g
          transform={`translate(${camera.tx.toFixed(2)}, ${camera.ty.toFixed(2)}) scale(${camera.k.toFixed(4)})`}
        >
          <path
            d={worldGeo.graticulePath}
            fill="none"
            stroke="var(--grid)"
            strokeWidth={0.5 * invScale}
            pointerEvents="none"
          />

          {/* Countries: every one answers hover, every one with data answers click, in both views */}
          <g>
            {worldGeo.countryPaths.map((country) => {
              const place = country.iso3 ? placeByIso3.get(country.iso3) : undefined;
              const isHovered = hoveredIso3 !== null && country.iso3 === hoveredIso3;
              const isSelectedCountry =
                mode === 'places' && activePlace && country.iso3 === activePlace.countryIso3;
              const studiedFlow =
                mode === 'groups' ? activeGroupFlowByPlace.get(country.iso3) : undefined;
              const isLinked =
                mode === 'groups' &&
                place &&
                (highlightedPlaceId === place.id || hoveredArcKey === `od-${place.id}`);

              let fill: string;
              if (mode === 'places') {
                fill = getChoroplethFill(place, denominator);
              } else if (isHovered || isLinked) {
                fill = place ? HOVER_FILL : 'var(--land)';
              } else if (studiedFlow && showOdArcs) {
                fill = STUDIED_FILL;
              } else {
                fill = 'var(--land)';
              }

              const strong = isSelectedCountry || isLinked || (mode === 'groups' && isHovered && place);
              return (
                <path
                  key={country.numId + country.name}
                  d={country.d}
                  fill={fill}
                  stroke={strong ? 'var(--graphite)' : 'var(--coast)'}
                  strokeWidth={(strong ? 1.0 : 0.4) * invScale}
                  className={place ? 'map-country is-interactive' : 'map-country'}
                  data-iso3={country.iso3 || undefined}
                  onClick={() => handleCountryClick(place)}
                  onMouseMove={(e) => handleCountryMove(e, country.iso3, country.name, place)}
                  onMouseLeave={clearHover}
                />
              );
            })}
          </g>

          <path
            d={worldGeo.bordersPath}
            fill="none"
            stroke={mode === 'places' ? 'var(--ground)' : 'var(--coast)'}
            strokeOpacity={mode === 'places' ? 0.9 : 0.55}
            strokeWidth={(mode === 'places' ? 0.6 : 0.35) * invScale}
            pointerEvents="none"
          />

          {/* ===== GROUPS VIEW ===== */}
          {mode === 'groups' && activeGroup && origin && (
            <>
              {/* 1. Visible lines (never intercept the pointer) */}
              <g pointerEvents="none">
                {showCollab &&
                  activeGroupCollabs.map((c) => {
                    const partner = groupById.get(c.partnerId);
                    const dst = partner && worldGeo.projection([partner.lon, partner.lat]);
                    if (!partner || !dst) return null;
                    const arcKey = `collab-${c.partnerId}`;
                    const isEmph = hoveredArcKey === arcKey || highlightedGroupId === c.partnerId;
                    return (
                      <path
                        key={arcKey}
                        d={buildCurvedArc(origin[0], origin[1], dst[0], dst[1], 0.16)}
                        fill="none"
                        stroke={isEmph ? 'var(--uguisu)' : 'var(--slate)'}
                        strokeOpacity={isEmph ? 1 : hasAnyHighlight ? 0.22 : 0.72}
                        strokeWidth={
                          (isEmph ? 1.9 : Math.min(1.35, 0.7 + c.sharedPapers * 0.025)) * invScale
                        }
                        strokeLinecap="round"
                        strokeDasharray={`${0.1 * invScale} ${3 * invScale}`}
                      />
                    );
                  })}
                {showOdArcs &&
                  activeGroupFlows.map((flow) => {
                    const place = placeById.get(flow.placeId);
                    const dst = place && worldGeo.projection([place.lon, place.lat]);
                    if (!place || !dst) return null;
                    const arcKey = `od-${flow.placeId}`;
                    const isEmph = hoveredArcKey === arcKey || highlightedPlaceId === flow.placeId;
                    return (
                      <path
                        key={flow.id}
                        d={buildCurvedArc(origin[0], origin[1], dst[0], dst[1], 0.24)}
                        fill="none"
                        stroke={isEmph ? 'var(--uguisu)' : 'var(--graphite)'}
                        strokeOpacity={
                          isEmph ? 1 : hasAnyHighlight ? 0.18 : flow.isLocal ? 0.9 : 0.7
                        }
                        strokeWidth={
                          (isEmph ? 2.1 : Math.min(1.65, 0.6 + Math.sqrt(flow.papers) * 0.085)) *
                          invScale
                        }
                        strokeDasharray={flow.isLocal ? undefined : `${4 * invScale} ${2.5 * invScale}`}
                      />
                    );
                  })}
              </g>

              {/* 2. Generous invisible hit strokes along each line */}
              <g>
                {showCollab &&
                  activeGroupCollabs.map((c) => {
                    const partner = groupById.get(c.partnerId);
                    const dst = partner && worldGeo.projection([partner.lon, partner.lat]);
                    if (!partner || !dst) return null;
                    const arcKey = `collab-${c.partnerId}`;
                    return (
                      <path
                        key={`hit-${arcKey}`}
                        data-kind="collab-hit"
                        data-id={partner.id}
                        className="map-hit"
                        d={buildCurvedArc(origin[0], origin[1], dst[0], dst[1], 0.16)}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14 * invScale}
                        onMouseEnter={() => setHoveredArcKey(arcKey)}
                        onMouseMove={(e) => {
                          setHoveredArcKey(arcKey);
                          showTooltip(e, {
                            title: `${activeGroup.shortName} ↔ ${partner.shortName}`,
                            subtitle: es
                              ? 'Han firmado trabajos juntos'
                              : 'They have co-authored works',
                            stat: es
                              ? `${fmtNum(c.sharedPapers, locale)} trabajos en común`
                              : `${fmtNum(c.sharedPapers, locale)} shared works`,
                            action: es
                              ? `Clic para abrir ${partner.shortName}`
                              : `Click to open ${partner.shortName}`
                          });
                        }}
                        onMouseLeave={clearHover}
                        onClick={() => {
                          if (isClickSuppressed()) return;
                          clearHover();
                          onSelectGroup(partner.id);
                        }}
                      />
                    );
                  })}
                {showOdArcs &&
                  activeGroupFlows.map((flow) => {
                    const place = placeById.get(flow.placeId);
                    const dst = place && worldGeo.projection([place.lon, place.lat]);
                    if (!place || !dst) return null;
                    const arcKey = `od-${flow.placeId}`;
                    return (
                      <path
                        key={`hit-${flow.id}`}
                        data-kind="od-hit"
                        data-id={flow.placeId}
                        className="map-hit"
                        d={buildCurvedArc(origin[0], origin[1], dst[0], dst[1], 0.24)}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14 * invScale}
                        onMouseEnter={() => setHoveredArcKey(arcKey)}
                        onMouseMove={(e) => {
                          setHoveredArcKey(arcKey);
                          showTooltip(e, {
                            title: `${activeGroup.shortName} → ${placeName(place, locale)}`,
                            subtitle: flow.isLocal
                              ? es
                                ? 'Estudia su propio país'
                                : 'Studies its own country'
                              : es
                                ? 'Estudia un país extranjero'
                                : 'Studies a foreign country',
                            stat: es
                              ? `${fmtNum(flow.papers, locale)} trabajos sobre ${placeName(place, locale)}`
                              : `${fmtNum(flow.papers, locale)} works on ${placeName(place, locale)}`,
                            action: es
                              ? 'Clic para ver el país en Lugares'
                              : 'Click to open the country in Places'
                          });
                        }}
                        onMouseLeave={clearHover}
                        onClick={() => {
                          if (isClickSuppressed()) return;
                          clearHover();
                          onInspectPlace(place.id);
                        }}
                      />
                    );
                  })}
              </g>

              {/* 3. All other group markers, each with a transparent hit ring */}
              <g>
                {allGroups
                  .filter((g) => g.id !== activeGroup.id)
                  .map((group) => {
                    const pt = worldGeo.projection([group.lon, group.lat]);
                    if (!pt) return null;
                    const inFilter = filteredGroupIds.has(group.id);
                    const baseR = (groupRadiusMap.get(group.id) ?? 5.5) * invScale;
                    const isEmph =
                      highlightedGroupId === group.id || hoveredArcKey === `collab-${group.id}`;
                    return (
                      <g
                        key={group.id}
                        data-kind="group-marker"
                        data-id={group.id}
                        className="map-node"
                        onClick={() => {
                          if (isClickSuppressed()) return;
                          clearHover();
                          onSelectGroup(group.id);
                        }}
                        onMouseMove={(e) =>
                          showTooltip(e, {
                            title: group.shortName,
                            subtitle: `${group.city}, ${groupCountryLabel(group)}`,
                            stat: groupStat(group),
                            action: es ? 'Clic para seleccionar el grupo' : 'Click to select the group'
                          })
                        }
                        onMouseLeave={clearHover}
                      >
                        <circle
                          cx={pt[0]}
                          cy={pt[1]}
                          r={baseR}
                          fill={isEmph ? 'var(--uguisu)' : 'var(--graphite)'}
                          fillOpacity={isEmph ? 0.9 : inFilter ? 0.42 : 0.12}
                          stroke="var(--ground)"
                          strokeWidth={0.6 * invScale}
                        />
                        <circle
                          cx={pt[0]}
                          cy={pt[1]}
                          r={baseR + 4.5 * invScale}
                          fill="transparent"
                          className="map-hit"
                        />
                      </g>
                    );
                  })}
              </g>

              {/* 4. Destination targets: the end of each line is a clickable point */}
              {showOdArcs && (
                <g>
                  {activeGroupFlows.map((flow) => {
                    const place = placeById.get(flow.placeId);
                    const dst = place && worldGeo.projection([place.lon, place.lat]);
                    if (!place || !dst) return null;
                    const arcKey = `od-${flow.placeId}`;
                    const isEmph = hoveredArcKey === arcKey || highlightedPlaceId === flow.placeId;
                    return (
                      <g
                        key={`dst-${flow.id}`}
                        data-kind="od-target"
                        data-id={flow.placeId}
                        className="map-node"
                        onMouseEnter={() => setHoveredArcKey(arcKey)}
                        onMouseMove={(e) => {
                          setHoveredArcKey(arcKey);
                          showTooltip(e, {
                            title: placeName(place, locale),
                            subtitle: es
                              ? `${fmtNum(flow.papers, locale)} trabajos de ${activeGroup.shortName} sobre este país`
                              : `${fmtNum(flow.papers, locale)} works by ${activeGroup.shortName} on this country`,
                            stat: `${fmtNum(place.papersStudied, locale)} ${es ? 'trabajos en total' : 'works in total'}`,
                            action: es
                              ? 'Clic para ver el país en Lugares'
                              : 'Click to open the country in Places'
                          });
                        }}
                        onMouseLeave={clearHover}
                        onClick={() => {
                          if (isClickSuppressed()) return;
                          clearHover();
                          onInspectPlace(place.id);
                        }}
                      >
                        <circle
                          cx={dst[0]}
                          cy={dst[1]}
                          r={(isEmph ? 3.2 : 2.1) * invScale}
                          fill={isEmph ? 'var(--uguisu)' : 'var(--graphite)'}
                          fillOpacity={isEmph || !hasAnyHighlight ? 0.95 : 0.28}
                        />
                        <circle cx={dst[0]} cy={dst[1]} r={7 * invScale} fill="transparent" className="map-hit" />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* 5. The selected group, on top */}
              {(() => {
                const baseR = (groupRadiusMap.get(activeGroup.id) ?? 5.8) * invScale;
                return (
                  <g
                    className="map-node is-selected-node"
                    onMouseMove={(e) =>
                      showTooltip(e, {
                        title: activeGroup.shortName,
                        subtitle: `${activeGroup.city}, ${groupCountryLabel(activeGroup)}`,
                        stat: groupStat(activeGroup),
                        action: es ? 'Grupo seleccionado' : 'Selected group'
                      })
                    }
                    onMouseLeave={clearHover}
                  >
                    <circle
                      cx={origin[0]}
                      cy={origin[1]}
                      r={baseR + 9 * invScale}
                      fill="none"
                      stroke="var(--uguisu)"
                      strokeWidth={0.6 * invScale}
                      className={reducedMotion ? undefined : 'map-pulse-ring'}
                      pointerEvents="none"
                    />
                    <circle
                      cx={origin[0]}
                      cy={origin[1]}
                      r={baseR + 3.5 * invScale}
                      fill="var(--ground)"
                      stroke="var(--graphite)"
                      strokeWidth={0.75 * invScale}
                    />
                    <circle
                      cx={origin[0]}
                      cy={origin[1]}
                      r={Math.max(3 * invScale, baseR * 0.8)}
                      fill="var(--uguisu)"
                    />
                  </g>
                );
              })()}

              {/* 6. Destination names, last, never intercepting the pointer */}
              {showOdArcs &&
                mapDestinationLabels.map((lbl) => {
                  const isEmph = highlightedPlaceId === lbl.id || hoveredArcKey === `od-${lbl.id}`;
                  return (
                    <text
                      key={`lbl-${lbl.id}`}
                      x={lbl.x + 7 * invScale}
                      y={lbl.y + 3 * invScale}
                      fontSize={8.5 * invScale}
                      fontFamily="var(--font-sans)"
                      fill={isEmph ? 'var(--uguisu-deep)' : 'var(--graphite)'}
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
            </>
          )}

          {/* ===== PLACES VIEW: groups that study the selected country ===== */}
          {mode === 'places' && activePlace && placeTarget && (
            <>
              <g pointerEvents="none">
                {activePlaceIncomingFlows.map((flow) => {
                  const g = groupById.get(flow.groupId);
                  const src = g && worldGeo.projection([g.lon, g.lat]);
                  if (!g || !src) return null;
                  const arcKey = `in-${flow.groupId}`;
                  const isEmph = hoveredArcKey === arcKey || highlightedGroupId === flow.groupId;
                  return (
                    <path
                      key={`in-${flow.id}`}
                      d={buildCurvedArc(src[0], src[1], placeTarget[0], placeTarget[1], 0.25)}
                      fill="none"
                      stroke={isEmph ? 'var(--uguisu)' : 'var(--graphite)'}
                      strokeOpacity={isEmph ? 1 : hasAnyHighlight ? 0.22 : flow.isLocal ? 0.95 : 0.78}
                      strokeWidth={
                        (isEmph ? 2.1 : Math.min(1.8, 0.6 + Math.sqrt(flow.papers) * 0.1)) * invScale
                      }
                      strokeDasharray={flow.isLocal ? undefined : `${4 * invScale} ${2.5 * invScale}`}
                    />
                  );
                })}
              </g>

              <g>
                {activePlaceIncomingFlows.map((flow) => {
                  const g = groupById.get(flow.groupId);
                  const src = g && worldGeo.projection([g.lon, g.lat]);
                  if (!g || !src) return null;
                  const arcKey = `in-${flow.groupId}`;
                  const isEmph = hoveredArcKey === arcKey || highlightedGroupId === flow.groupId;
                  const info = {
                    title: `${g.shortName} → ${placeName(activePlace, locale)}`,
                    subtitle: flow.isLocal
                      ? es
                        ? 'Grupo del propio país'
                        : 'A local group'
                      : es
                        ? `Grupo de fuera, con sede en ${g.city}`
                        : `A group from abroad, based in ${g.city}`,
                    stat: es
                      ? `${fmtNum(flow.papers, locale)} trabajos sobre ${placeName(activePlace, locale)}`
                      : `${fmtNum(flow.papers, locale)} works on ${placeName(activePlace, locale)}`,
                    action: es ? 'Clic para abrir el grupo' : 'Click to open the group'
                  };
                  const open = () => {
                    if (isClickSuppressed()) return;
                    clearHover();
                    onSelectGroup(g.id);
                  };
                  return (
                    <g key={`in-hit-${flow.id}`}>
                      <path
                        data-kind="in-hit"
                        data-id={g.id}
                        className="map-hit"
                        d={buildCurvedArc(src[0], src[1], placeTarget[0], placeTarget[1], 0.25)}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14 * invScale}
                        onMouseEnter={() => setHoveredArcKey(arcKey)}
                        onMouseMove={(e) => {
                          setHoveredArcKey(arcKey);
                          showTooltip(e, info);
                        }}
                        onMouseLeave={clearHover}
                        onClick={open}
                      />
                      <g
                        className="map-node"
                        onMouseEnter={() => setHoveredArcKey(arcKey)}
                        onMouseMove={(e) => {
                          setHoveredArcKey(arcKey);
                          showTooltip(e, info);
                        }}
                        onMouseLeave={clearHover}
                        onClick={open}
                      >
                        <circle
                          cx={src[0]}
                          cy={src[1]}
                          r={(isEmph ? 3.2 : 2.1) * invScale}
                          fill={isEmph ? 'var(--uguisu)' : 'var(--graphite)'}
                          stroke="var(--ground)"
                          strokeWidth={0.6 * invScale}
                        />
                        <circle cx={src[0]} cy={src[1]} r={7 * invScale} fill="transparent" className="map-hit" />
                      </g>
                    </g>
                  );
                })}
              </g>

              {(() => {
                const r = (3.4 + Math.min(2.6, Math.sqrt(activePlace.papersStudied) * 0.1)) * invScale;
                return (
                  <g className="map-reticle" pointerEvents="none">
                    <circle
                      cx={placeTarget[0]}
                      cy={placeTarget[1]}
                      r={r + 8 * invScale}
                      fill="none"
                      stroke="var(--graphite)"
                      strokeWidth={0.6 * invScale}
                      className={reducedMotion ? undefined : 'map-pulse-ring'}
                    />
                    <circle
                      cx={placeTarget[0]}
                      cy={placeTarget[1]}
                      r={r + 2.6 * invScale}
                      fill="var(--sheet)"
                      stroke="var(--graphite)"
                      strokeWidth={0.8 * invScale}
                    />
                    <circle cx={placeTarget[0]} cy={placeTarget[1]} r={r * 0.55} fill="var(--graphite)" />
                  </g>
                );
              })()}
            </>
          )}
        </g>
      </svg>

      {/* Zoom: + / − / back to 1× */}
      <div className="map-zoom-controls" aria-label={es ? 'Zoom del mapa' : 'Map zoom'}>
        <button
          type="button"
          className="map-zoom-btn"
          onClick={() => zoomByStep(1.45)}
          aria-label={es ? 'Acercar mapa' : 'Zoom in'}
          title={es ? 'Acercar (también con la rueda o el trackpad)' : 'Zoom in (or scroll / pinch)'}
        >
          +
        </button>
        <button
          type="button"
          className="map-zoom-btn"
          onClick={() => zoomByStep(1 / 1.45)}
          disabled={camera.k <= PANNABLE_K}
          aria-label={es ? 'Alejar mapa' : 'Zoom out'}
          title={es ? 'Alejar' : 'Zoom out'}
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
      {isPannable && !isDragging && (
        <p className="map-pan-hint">{es ? 'Arrastra para mover' : 'Drag to move'}</p>
      )}

      {/* Caption: what is selected */}
      <div className="map-coord-plate" aria-live="polite">
        <span className="map-coord-name">
          {mode === 'groups' ? activeGroup?.shortName : activePlace ? placeName(activePlace, locale) : ''}
        </span>
      </div>

      {/* Legend: every line type is a labelled on/off switch */}
      <div className="map-legend-plate">
        {mode === 'groups' ? (
          <>
            <button
              type="button"
              className={`legend-btn ${showOdArcs ? 'is-on' : 'is-off'}`}
              onClick={onToggleOdArcs}
              aria-pressed={showOdArcs}
              title={
                es
                  ? 'Mostrar u ocultar las líneas hacia los países que estudia el grupo'
                  : 'Show or hide the lines to the countries this group studies'
              }
            >
              <span className="legend-check" aria-hidden="true" />
              <span>{es ? 'Países que estudia' : 'Countries it studies'}</span>
              <span className="legend-sample">
                <svg className="legend-line" viewBox="0 0 18 4" aria-hidden="true">
                  <line x1="0" y1="2" x2="18" y2="2" />
                </svg>
                {es ? 'el suyo' : 'own'}
              </span>
              <span className="legend-sample">
                <svg className="legend-line" viewBox="0 0 18 4" aria-hidden="true">
                  <line x1="0" y1="2" x2="18" y2="2" strokeDasharray="4 2.5" />
                </svg>
                {es ? 'otros' : 'others'}
              </span>
            </button>
            <button
              type="button"
              className={`legend-btn ${showCollab ? 'is-on' : 'is-off'}`}
              onClick={onToggleCollab}
              aria-pressed={showCollab}
              title={
                es
                  ? 'Mostrar u ocultar las líneas hacia los grupos con los que coescribe'
                  : 'Show or hide the lines to groups it co-authors with'
              }
            >
              <span className="legend-check" aria-hidden="true" />
              <span>{es ? 'Coautorías' : 'Co-authors'}</span>
              <svg className="legend-line is-dotted" viewBox="0 0 18 4" aria-hidden="true">
                <line x1="1" y1="2" x2="18" y2="2" strokeDasharray="0.1 3" />
              </svg>
            </button>
            {criterion !== 'alpha' && (
              <span className="legend-note">
                <span className="legend-dot" aria-hidden="true" />
                {es ? `tamaño = ${criterionLabel.toLowerCase()}` : `size = ${criterionLabel.toLowerCase()}`}
              </span>
            )}
          </>
        ) : (
          (() => {
            const scale = denominator === 'localShare' ? LOCAL_SHARE_SCALE : ATTENTION_SCALE;
            return (
              <div className="legend-scale">
                <span className="legend-title">
                  {denominator === 'localShare'
                    ? es
                      ? 'Firmado por grupos del propio país'
                      : 'Written by groups from the country itself'
                    : es
                      ? `Atención ${PLACE_DENOMINATOR_LABELS[denominator][locale].toLowerCase()} · 1× = lo que le corresponde`
                      : `Attention ${PLACE_DENOMINATOR_LABELS[denominator][locale].toLowerCase()} · 1× = fair share`}
                </span>
                <div className="legend-steps">
                  {scale.map((step) => (
                    <span key={step.fill + step.max} className="legend-step">
                      <span className="legend-swatch" style={{ background: step.fill }} />
                      <span className="legend-step-label num">{es ? step.labelEs : step.labelEn}</span>
                    </span>
                  ))}
                  <span className="legend-step is-nodata">
                    <span className="legend-swatch" style={{ background: NO_DATA_FILL }} />
                    <span className="legend-step-label">{es ? 'sin datos' : 'no data'}</span>
                  </span>
                </div>
                <div className="legend-ends">
                  <span>
                    {denominator === 'localShare'
                      ? es
                        ? 'Estudiado desde fuera'
                        : 'Studied from abroad'
                      : t.epistemicDesert}
                  </span>
                  <span>
                    {denominator === 'localShare'
                      ? es
                        ? 'Estudiado desde dentro'
                        : 'Studied from within'
                      : t.overRepresented}
                  </span>
                </div>
              </div>
            );
          })()
        )}
      </div>

      {hoverInfo && (
        <div
          className="map-tooltip"
          style={{ left: `${hoverInfo.x}px`, top: `${hoverInfo.y}px` }}
          role="status"
        >
          <div className="map-tooltip-title">{hoverInfo.title}</div>
          <div className="map-tooltip-sub">{hoverInfo.subtitle}</div>
          {hoverInfo.stat && <div className="map-tooltip-stat num">{hoverInfo.stat}</div>}
          {hoverInfo.action && <div className="map-tooltip-action">{hoverInfo.action}</div>}
        </div>
      )}
    </div>
  );
};
