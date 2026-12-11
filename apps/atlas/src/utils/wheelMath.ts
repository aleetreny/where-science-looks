import type {
  GroupCriterionKey,
  GroupMetrics,
  GroupPercentiles,
  PlaceDenominator,
  PlaceSortKey,
  ResearchGroup,
  StudiedPlace
} from '../types/atlas';

export function wrapIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  const mod = index % count;
  return mod < 0 ? mod + count : mod;
}

export function shortestCircularDelta(from: number, to: number, count: number): number {
  if (count <= 1) return 0;
  const wrappedFrom = wrapIndex(from, count);
  const wrappedTo = wrapIndex(to, count);
  let delta = wrappedTo - wrappedFrom;
  if (delta > count / 2) delta -= count;
  if (delta < -count / 2) delta += count;
  return delta;
}

export interface SpringState {
  position: number;
  velocity: number;
}

/**
 * Semi-implicit Euler step for a critically damped (or tuned) spring.
 * Clamps dt to avoid numerical instability after background tab throttling.
 */
export function stepSpring(
  state: SpringState,
  target: number,
  stiffness: number,
  damping: number,
  dtSeconds: number
): SpringState {
  const dt = Math.min(Math.max(dtSeconds, 0.001), 0.05);
  const displacement = state.position - target;
  const force = -stiffness * displacement - damping * state.velocity;
  const velocity = state.velocity + force * dt;
  const position = state.position + velocity * dt;
  return { position, velocity };
}

export interface ArcGeometry {
  cx: number;
  cy: number;
  radius: number;
  stepDeg: number;
}

export function computeArcGeometry(containerWidth: number, containerHeight: number): ArcGeometry {
  const safeHeight = Math.max(containerHeight, 360);
  const safeWidth = Math.max(containerWidth, 280);
  const radius = Math.max(460, Math.min(680, safeHeight * 0.72));
  // Position arc apex around ~13% of container width so full group names fit comfortably with zero clipping
  const arcApexX = Math.min(68, Math.max(40, safeWidth * 0.13));
  const cx = arcApexX - radius;
  const cy = safeHeight * 0.5;
  const stepDeg = safeHeight < 560 ? 5.6 : 4.85;
  return { cx, cy, radius, stepDeg };
}

export interface ArcSlotTransform {
  x: number;
  y: number;
  angleDeg: number;
  scale: number;
  opacity: number;
  dist: number;
  visible: boolean;
}

export function computeArcSlot(offsetFromCenter: number, geom: ArcGeometry): ArcSlotTransform {
  const angleDeg = offsetFromCenter * geom.stepDeg;
  const absDeg = Math.abs(angleDeg);
  const maxDeg = 54;
  const visible = absDeg < maxDeg;
  const rad = (angleDeg * Math.PI) / 180;
  const x = geom.cx + geom.radius * Math.cos(rad);
  const y = geom.cy + geom.radius * Math.sin(rad);
  const dist = Math.abs(offsetFromCenter);
  // Constant typography scale (zero jarring expansion/shrinking while spinning)
  const scale = 1;
  // Smooth cosine taper all the way down to 0.000 so words never pop in or out abruptly
  const norm = Math.min(1, absDeg / maxDeg);
  const opacity = visible ? Number(Math.pow(Math.cos(norm * (Math.PI / 2)), 1.65).toFixed(4)) : 0;
  return { x, y, angleDeg, scale, opacity, dist, visible };
}

export function getGroupCriterionValue(group: ResearchGroup, criterion: GroupCriterionKey): number {
  switch (criterion) {
    case 'fwci':
      return group.metrics.fwci;
    case 'top10':
      return group.metrics.top10Pct;
    case 'momentum3y':
      return group.metrics.momentum3yPct;
    case 'openScience':
      return group.metrics.openSciencePct;
    case 'geoBreadth':
      return group.metrics.geoBreadth;
    case 'perAuthor':
      return group.metrics.perAuthor;
    case 'collabRate':
      return group.metrics.collabRatePct;
    case 'alpha':
      return 0;
  }
}

export function formatGroupCriterionBadge(group: ResearchGroup, criterion: GroupCriterionKey): string {
  switch (criterion) {
    case 'fwci':
      return `${group.metrics.fwci.toFixed(2)}×`;
    case 'top10':
      return `${group.metrics.top10Pct.toFixed(0)}%`;
    case 'momentum3y':
      return `${group.metrics.momentum3yPct >= 0 ? '+' : ''}${group.metrics.momentum3yPct.toFixed(0)}%`;
    case 'openScience':
      return `${group.metrics.openSciencePct.toFixed(0)}%`;
    case 'geoBreadth':
      return `${group.metrics.geoBreadth}`;
    case 'perAuthor':
      return `${group.metrics.perAuthor.toFixed(1)}`;
    case 'collabRate':
      return `${group.metrics.collabRatePct.toFixed(0)}%`;
    case 'alpha':
      return group.countryIso3;
  }
}

export function sortGroupsByCriterion(
  groups: ResearchGroup[],
  criterion: GroupCriterionKey
): ResearchGroup[] {
  const copy = [...groups];
  if (criterion === 'alpha') {
    return copy.sort((a, b) => a.shortName.localeCompare(b.shortName));
  }
  return copy.sort((a, b) => {
    const diff = getGroupCriterionValue(b, criterion) - getGroupCriterionValue(a, criterion);
    if (Math.abs(diff) > 1e-9) return diff;
    return a.shortName.localeCompare(b.shortName);
  });
}

export function getPlaceDenominatorMetric(place: StudiedPlace, denominator: PlaceDenominator): number {
  switch (denominator) {
    case 'population':
      return place.attentionPerPop;
    case 'gdp':
      return place.attentionPerGdp;
    case 'area':
      return place.attentionPerArea;
    case 'localShare':
      return place.localSharePct / 100;
  }
}

export function formatPlaceBadge(
  place: StudiedPlace,
  sortKey: PlaceSortKey,
  denominator: PlaceDenominator
): string {
  if (sortKey === 'papers') return `${place.papersStudied}`;
  if (sortKey === 'localShare') return `${place.localSharePct.toFixed(0)}%`;
  if (sortKey === 'externalShare') return `${(100 - place.localSharePct).toFixed(0)}%`;
  if (sortKey === 'groupsCount') return `${place.activeGroupsCount}`;
  if (sortKey === 'alpha') return place.countryIso3;
  if (denominator === 'localShare') return `${place.localSharePct.toFixed(0)}%`;
  return `${getPlaceDenominatorMetric(place, denominator).toFixed(2)}×`;
}

export function sortPlacesByKey(
  places: StudiedPlace[],
  sortKey: PlaceSortKey,
  denominator: PlaceDenominator
): StudiedPlace[] {
  const copy = [...places];
  switch (sortKey) {
    case 'attentionGap':
      // Lowest attention ratio first; prioritize studied countries with real flows over 0-paper micro-territories
      return copy.sort((a, b) => {
        const aHasPapers = a.papersStudied > 0 ? 0 : 1;
        const bHasPapers = b.papersStudied > 0 ? 0 : 1;
        if (aHasPapers !== bHasPapers) return aHasPapers - bHasPapers;
        const diff =
          getPlaceDenominatorMetric(a, denominator) - getPlaceDenominatorMetric(b, denominator);
        if (Math.abs(diff) > 1e-9) return diff;
        return b.populationM - a.populationM;
      });
    case 'papers':
      return copy.sort((a, b) => b.papersStudied - a.papersStudied);
    case 'localShare':
      return copy.sort((a, b) => b.localSharePct - a.localSharePct);
    case 'externalShare':
      return copy.sort((a, b) => a.localSharePct - b.localSharePct);
    case 'groupsCount':
      return copy.sort((a, b) => b.activeGroupsCount - a.activeGroupsCount);
    case 'alpha':
      return copy.sort((a, b) => a.name.localeCompare(b.name));
  }
}

export function computePercentileRank(values: number[], value: number): number {
  if (values.length <= 1) return 100;
  let below = 0;
  let equal = 0;
  for (const v of values) {
    if (v < value) below += 1;
    else if (v === value) equal += 1;
  }
  return Math.round(((below + 0.5 * (equal - 1)) / (values.length - 1)) * 100);
}

export function enrichGroupPercentiles(groups: ResearchGroup[]): ResearchGroup[] {
  const keys: (keyof GroupMetrics)[] = [
    'fwci',
    'top10Pct',
    'momentum3yPct',
    'openSciencePct',
    'geoBreadth',
    'perAuthor',
    'collabRatePct'
  ];
  const pools = Object.fromEntries(
    keys.map((k) => [k, groups.map((g) => g.metrics[k])])
  ) as Record<keyof GroupMetrics, number[]>;

  return groups.map((group) => {
    const percentiles = {} as GroupPercentiles;
    for (const k of keys) {
      percentiles[k] = computePercentileRank(pools[k], group.metrics[k]);
    }
    return { ...group, percentiles };
  });
}

export function findTypeaheadMatch(
  labels: string[],
  query: string,
  currentIndex: number
): number {
  const clean = query.trim().toLowerCase();
  const compact = clean.replace(/\s+/g, '');
  if (!clean || labels.length === 0) return -1;

  // Prefer prefix match first, cycling from currentIndex
  for (let step = 0; step < labels.length; step++) {
    const idx = wrapIndex(currentIndex + step, labels.length);
    const low = labels[idx].toLowerCase();
    if (low.startsWith(clean) || low.replace(/\s+/g, '').startsWith(compact)) return idx;
  }
  // Fall back to substring match
  for (let step = 0; step < labels.length; step++) {
    const idx = wrapIndex(currentIndex + step, labels.length);
    const low = labels[idx].toLowerCase();
    if (low.includes(clean) || low.replace(/\s+/g, '').includes(compact)) return idx;
  }
  return -1;
}
