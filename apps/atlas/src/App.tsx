import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AtlasMap } from './components/AtlasMap';
import { FocalPlate } from './components/FocalPlate';
import { FullDossierDrawer } from './components/FullDossierDrawer';
import { MethodologyModal } from './components/MethodologyModal';
import { MonthlyPulse, type PulseScope } from './components/MonthlyPulse';
import { RotaryWheel, type WheelItem } from './components/RotaryWheel';
import { loadAtlasData } from './data/parseAtlas';
import { SAMPLE_ATLAS_DATA } from './data/sample-atlas';
import {
  COPY,
  GROUP_CRITERIA_LABELS,
  PILLAR_COLORS,
  PILLAR_LABELS,
  PLACE_DENOMINATOR_LABELS,
  PLACE_SORT_LABELS,
  VIEW_LABELS
} from './i18n/translations';
import type {
  AtlasData,
  AtlasViewMode,
  GroupCriterionKey,
  Locale,
  PlaceDenominator,
  PlaceSortKey,
  ResearchGroup,
  StudiedPlace,
  ThematicPillarId
} from './types/atlas';
import { detentAudio } from './utils/detentAudio';
import {
  attentionShort,
  criterionValueText,
  criterionValueTitle,
  fmtNum,
  fmtPct,
  fmtRatio,
  median,
  placeName,
  recentSinceLabel,
  regionLabel
} from './utils/narrative';

const isDesktop = () =>
  typeof window !== 'undefined' && window.matchMedia('(min-width: 960px)').matches;
import {
  findTypeaheadMatch,
  getPlaceDenominatorMetric,
  sortGroupsByCriterion,
  sortPlacesByKey,
  wrapIndex
} from './utils/wheelMath';

/* Impact per author stays in the CSV downloads; it is too indirect to read on screen. */
const GROUP_CRITERIA_ORDER: GroupCriterionKey[] = [
  'fwci',
  'top10',
  'momentum3y',
  'openScience',
  'geoBreadth',
  'collabRate',
  'alpha'
];

const PLACE_SORT_ORDER: PlaceSortKey[] = [
  'attentionGap',
  'papers',
  'externalShare',
  'localShare',
  'groupsCount',
  'alpha'
];

const DENOMINATOR_ORDER: PlaceDenominator[] = ['population', 'gdp', 'area', 'localShare'];

const PILLAR_KEYS: ThematicPillarId[] = [
  'urban_mobility',
  'spatial_economics',
  'demography_migration',
  'complex_networks',
  'geoai_sensing',
  'urban_planning',
  'climate_resilience',
  'housing_inequality'
];

interface Highlight {
  id: string;
  label: string;
  note: string;
}

export const App: React.FC = () => {
  const [data, setData] = useState<AtlasData>(SAMPLE_ATLAS_DATA);
  const [locale, setLocale] = useState<Locale>('es');
  const [viewMode, setViewMode] = useState<AtlasViewMode>('groups');

  // Wheel & filter state (group and place regions use different taxonomies, so each view keeps its own)
  const [criterion, setCriterion] = useState<GroupCriterionKey>('fwci');
  const [placeSort, setPlaceSort] = useState<PlaceSortKey>('attentionGap');
  const [denominator, setDenominator] = useState<PlaceDenominator>('population');
  const [themeFilter, setThemeFilter] = useState<ThematicPillarId | 'all'>('all');
  const [groupRegion, setGroupRegion] = useState<string>('all');
  const [placeRegion, setPlaceRegion] = useState<string>('all');

  // Selection state
  const [selectedGroupId, setSelectedGroupId] = useState<string>(SAMPLE_ATLAS_DATA.groups[0].id);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(SAMPLE_ATLAS_DATA.places[0].id);

  // Map & stage controls
  const [zoomed, setZoomed] = useState<boolean>(false);
  const [showCollab, setShowCollab] = useState<boolean>(true);
  const [showOdArcs, setShowOdArcs] = useState<boolean>(true);
  const [highlightedPlaceId, setHighlightedPlaceId] = useState<string | null>(null);
  const [highlightedGroupId, setHighlightedGroupId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [spinNonce, setSpinNonce] = useState<number>(0);

  // Pulse filters
  const [selectedMonth, setSelectedMonth] = useState<string | 'all'>('all');
  const [paperTypeFilter, setPaperTypeFilter] = useState<'all' | 'article' | 'preprint'>('all');
  const [pulseScope, setPulseScope] = useState<PulseScope>({ kind: 'all' });

  // Overlays & typeahead
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [methodOpen, setMethodOpen] = useState<boolean>(false);
  const [methodSection, setMethodSection] = useState<'top' | 'glossary'>('top');
  const [filterOpen, setFilterOpen] = useState<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const focusSearchOnOpenRef = useRef<boolean>(false);
  const searchQueryRef = useRef<string>('');
  const lastTypedAtRef = useRef<number>(0);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Load the audited atlas-data.json deployed alongside the static bundle
  useEffect(() => {
    let active = true;
    void loadAtlasData('./data/atlas-data.json').then((loaded) => {
      if (!active) return;
      setData(loaded);
      if (loaded.groups.length > 0) {
        setSelectedGroupId(sortGroupsByCriterion(loaded.groups, 'fwci')[0].id);
      }
      if (loaded.places.length > 0) {
        setSelectedPlaceId(sortPlacesByKey(loaded.places, 'attentionGap', 'population')[0].id);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title =
      locale === 'es'
        ? 'Dónde mira la ciencia — Ciencia espacial, 2018–2026'
        : 'Where Science Looks — Spatial science, 2018–2026';
  }, [locale]);

  const t = COPY[locale];
  const es = locale === 'es';

  /* ---------- Derived context used across panels ---------- */

  const collabCountById = useMemo(() => {
    const partners = new Map<string, Set<string>>();
    for (const e of data.collabEdges) {
      if (!partners.has(e.sourceGroupId)) partners.set(e.sourceGroupId, new Set());
      if (!partners.has(e.targetGroupId)) partners.set(e.targetGroupId, new Set());
      partners.get(e.sourceGroupId)?.add(e.targetGroupId);
      partners.get(e.targetGroupId)?.add(e.sourceGroupId);
    }
    return new Map(Array.from(partners.entries()).map(([id, set]) => [id, set.size]));
  }, [data.collabEdges]);

  const atlasMedianFwci = useMemo(
    () => median(data.groups.map((g) => g.metrics.fwci)),
    [data.groups]
  );

  const groupRegions = useMemo(
    () => Array.from(new Set(data.groups.map((g) => g.region))).sort(),
    [data.groups]
  );
  const placeRegions = useMemo(
    () => Array.from(new Set(data.places.map((p) => p.region))).sort(),
    [data.places]
  );

  const groupPassesFilters = useCallback(
    (g: ResearchGroup) =>
      (themeFilter === 'all' || g.dominantPillar === themeFilter) &&
      (groupRegion === 'all' || g.region === groupRegion),
    [themeFilter, groupRegion]
  );

  const orderedGroups = useMemo(() => {
    const filtered = data.groups.filter(groupPassesFilters);
    if (viewMode === 'pulse') {
      return [...filtered].sort(
        (a, b) => b.monthlyPapers - a.monthlyPapers || a.shortName.localeCompare(b.shortName)
      );
    }
    return sortGroupsByCriterion(filtered, criterion);
  }, [data.groups, groupPassesFilters, criterion, viewMode]);

  const orderedPlaces = useMemo(() => {
    const filtered = data.places.filter((p) => placeRegion === 'all' || p.region === placeRegion);
    return sortPlacesByKey(filtered, placeSort, denominator);
  }, [data.places, placeRegion, placeSort, denominator]);

  // Keep selections valid when filters change
  useEffect(() => {
    if (orderedGroups.length > 0 && !orderedGroups.some((g) => g.id === selectedGroupId)) {
      setSelectedGroupId(orderedGroups[0].id);
    }
  }, [orderedGroups, selectedGroupId]);

  useEffect(() => {
    if (orderedPlaces.length > 0 && !orderedPlaces.some((p) => p.id === selectedPlaceId)) {
      setSelectedPlaceId(orderedPlaces[0].id);
    }
  }, [orderedPlaces, selectedPlaceId]);

  const activeGroup = useMemo(
    () =>
      orderedGroups.find((g) => g.id === selectedGroupId) ??
      data.groups.find((g) => g.id === selectedGroupId) ??
      orderedGroups[0],
    [orderedGroups, data.groups, selectedGroupId]
  );

  const activePlace = useMemo(
    () =>
      orderedPlaces.find((p) => p.id === selectedPlaceId) ??
      data.places.find((p) => p.id === selectedPlaceId) ??
      orderedPlaces[0],
    [orderedPlaces, data.places, selectedPlaceId]
  );

  /* ---------- Selection that never gets silently reverted by a filter ---------- */

  const focusGroup = useCallback(
    (id: string) => {
      const g = data.groups.find((x) => x.id === id);
      if (!g) return;
      if (themeFilter !== 'all' && g.dominantPillar !== themeFilter) setThemeFilter('all');
      if (groupRegion !== 'all' && g.region !== groupRegion) setGroupRegion('all');
      setSelectedGroupId(id);
    },
    [data.groups, themeFilter, groupRegion]
  );

  const focusPlace = useCallback(
    (id: string) => {
      const p = data.places.find((x) => x.id === id);
      if (!p) return;
      if (placeRegion !== 'all' && p.region !== placeRegion) setPlaceRegion('all');
      setSelectedPlaceId(id);
    },
    [data.places, placeRegion]
  );

  /** Group → country it studies */
  const openPlace = useCallback(
    (placeId: string) => {
      focusPlace(placeId);
      setSearchQuery('');
      setHighlightedPlaceId(null);
      setViewMode('places');
    },
    [focusPlace]
  );

  /** Country → group that studies it */
  const openGroup = useCallback(
    (groupId: string) => {
      focusGroup(groupId);
      setSearchQuery('');
      setHighlightedGroupId(null);
      setViewMode('groups');
    },
    [focusGroup]
  );

  /** Group or country → its recent works in the Pulse view */
  const openPapers = useCallback(
    (scope: PulseScope) => {
      if (scope.kind === 'group' && scope.groupId) focusGroup(scope.groupId);
      setPulseScope(scope);
      setSelectedMonth('all');
      setViewMode('pulse');
    },
    [focusGroup]
  );

  /* ---------- Dial items ---------- */

  const wheelItems: WheelItem[] = useMemo(() => {
    if (viewMode === 'places') {
      return orderedPlaces.map((p, idx) => {
        const hasPapers = p.papersStudied > 0;
        const ratio = getPlaceDenominatorMetric(p, denominator);
        const isDesert = hasPapers && (denominator !== 'localShare' ? ratio < 0.35 : p.localSharePct < 25);
        let badge: string;
        let badgeTitle: string;
        if (!hasPapers) {
          badge = '—';
          badgeTitle = es ? 'Sin trabajos geolocalizados' : 'No geolocated works';
        } else if (placeSort === 'papers') {
          badge = fmtNum(p.papersStudied, locale);
          badgeTitle = es ? `${badge} trabajos sobre este país` : `${badge} works on this country`;
        } else if (placeSort === 'localShare') {
          badge = fmtPct(p.localSharePct, locale);
          badgeTitle = es ? `${badge} firmado por grupos locales` : `${badge} written by local groups`;
        } else if (placeSort === 'externalShare') {
          badge = fmtPct(100 - p.localSharePct, locale);
          badgeTitle = es ? `${badge} firmado desde fuera` : `${badge} written from abroad`;
        } else if (placeSort === 'groupsCount') {
          badge = fmtNum(p.activeGroupsCount, locale);
          badgeTitle = es ? `${badge} grupos lo estudian` : `${badge} groups study it`;
        } else if (denominator === 'localShare') {
          badge = fmtPct(p.localSharePct, locale);
          badgeTitle = es ? `${badge} firmado por grupos locales` : `${badge} written by local groups`;
        } else {
          badge = fmtRatio(ratio, locale);
          badgeTitle = `${PLACE_DENOMINATOR_LABELS[denominator][locale]}: ${attentionShort(ratio, locale)}`;
        }
        if (placeSort === 'alpha') badge = '';
        return {
          id: p.id,
          label: placeName(p, locale),
          sublabel: `${regionLabel(p.region, locale)} · ${fmtNum(p.papersStudied, locale)} ${es ? 'trabajos' : 'works'}`,
          badge,
          badgeTitle,
          rank: placeSort === 'alpha' || !hasPapers ? undefined : String(idx + 1),
          accentColor: isDesert ? 'var(--uguisu)' : 'var(--ash)',
          alertFlag: isDesert
        };
      });
    }

    if (viewMode === 'pulse') {
      return orderedGroups.map((g, idx) => ({
        id: g.id,
        label: g.shortName,
        sublabel: `${g.city}`,
        badge: fmtNum(g.monthlyPapers, locale),
        badgeTitle: es
          ? `${g.monthlyPapers} trabajos publicados ${recentSinceLabel(locale)}`
          : `${g.monthlyPapers} works published ${recentSinceLabel(locale)}`,
        rank: String(idx + 1),
        accentColor: PILLAR_COLORS[g.dominantPillar]
      }));
    }

    return orderedGroups.map((g, idx) => {
      const partners = collabCountById.get(g.id) ?? 0;
      return {
        id: g.id,
        label: g.shortName,
        sublabel: `${g.city} · ${PILLAR_LABELS[g.dominantPillar][locale]}`,
        badge: criterionValueText(g, criterion, locale, partners),
        badgeTitle: criterionValueTitle(g, criterion, locale, partners),
        rank: criterion === 'alpha' ? undefined : String(idx + 1),
        accentColor: PILLAR_COLORS[g.dominantPillar]
      };
    });
  }, [viewMode, orderedPlaces, orderedGroups, locale, es, denominator, placeSort, criterion, collabCountById]);

  const activeWheelId = viewMode === 'places' ? activePlace?.id ?? '' : activeGroup?.id ?? '';
  const activeWheelIndex = useMemo(() => {
    const idx = wheelItems.findIndex((item) => item.id === activeWheelId);
    return idx >= 0 ? idx : 0;
  }, [wheelItems, activeWheelId]);

  const handleWheelSelect = useCallback(
    (id: string) => {
      if (viewMode === 'places') setSelectedPlaceId(id);
      else setSelectedGroupId(id);
    },
    [viewMode]
  );

  const triggerSpin = useCallback(() => {
    detentAudio.unlock();
    setSpinNonce((n) => n + 1);
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      detentAudio.setEnabled(next);
      if (next) {
        detentAudio.unlock();
        detentAudio.playTick(1);
      }
      return next;
    });
  }, []);

  const handleResetFilters = useCallback(() => {
    setThemeFilter('all');
    setGroupRegion('all');
    setPlaceRegion('all');
    setSearchQuery('');
  }, []);

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchQuery(value);
      const q = value.trim();
      if (!q || wheelItems.length === 0) return;
      const matchIdx = findTypeaheadMatch(
        wheelItems.map((i) => `${i.label} ${i.sublabel}`),
        q,
        activeWheelIndex
      );
      if (matchIdx >= 0 && wheelItems[matchIdx]) {
        detentAudio.unlock();
        handleWheelSelect(wheelItems[matchIdx].id);
      }
    },
    [wheelItems, activeWheelIndex, handleWheelSelect]
  );

  const switchView = useCallback((m: AtlasViewMode) => {
    setViewMode(m);
    setSearchQuery('');
  }, []);

  /* ---------- "Start here" examples, chosen from the data ---------- */

  const highlights: Highlight[] = useMemo(() => {
    if (viewMode === 'groups') {
      const robust = data.groups.filter((g) => g.articlesCount >= 100);
      const topImpact = sortGroupsByCriterion(robust.length ? robust : data.groups, 'fwci')[0];
      const widest = sortGroupsByCriterion(data.groups, 'geoBreadth')[0];
      const mostCollab = [...data.groups].sort(
        (a, b) => (collabCountById.get(b.id) ?? 0) - (collabCountById.get(a.id) ?? 0)
      )[0];
      const out: Highlight[] = [];
      if (topImpact)
        out.push({ id: topImpact.id, label: topImpact.shortName, note: es ? 'más citado' : 'most cited' });
      if (widest && widest.id !== topImpact?.id)
        out.push({ id: widest.id, label: widest.shortName, note: es ? 'más países' : 'most countries' });
      if (mostCollab && !out.some((h) => h.id === mostCollab.id))
        out.push({ id: mostCollab.id, label: mostCollab.shortName, note: es ? 'más colaborador' : 'most connected' });
      return out;
    }
    if (viewMode === 'places') {
      const studied = data.places.filter((p) => p.papersStudied > 0);
      const pick = (arr: StudiedPlace[], cmp: (a: StudiedPlace, b: StudiedPlace) => number) =>
        [...arr].sort(cmp)[0] as StudiedPlace | undefined;
      const ignored = pick(
        studied.filter((p) => p.populationM >= 50),
        (a, b) => a.attentionPerPop - b.attentionPerPop
      );
      const most = pick(studied, (a, b) => b.papersStudied - a.papersStudied);
      const over = pick(
        studied.filter((p) => p.populationM >= 10),
        (a, b) => b.attentionPerPop - a.attentionPerPop
      );
      const parachute = pick(
        studied.filter((p) => p.populationM >= 20 && p.papersStudied >= 30),
        (a, b) => a.localSharePct - b.localSharePct
      );
      const out: Highlight[] = [];
      if (ignored) out.push({ id: ignored.id, label: placeName(ignored, locale), note: es ? 'muy ignorado' : 'most overlooked' });
      if (over) out.push({ id: over.id, label: placeName(over, locale), note: es ? 'sobreestudiado' : 'over-studied' });
      if (most) out.push({ id: most.id, label: placeName(most, locale), note: es ? 'el más estudiado' : 'most studied' });
      if (parachute)
        out.push({ id: parachute.id, label: placeName(parachute, locale), note: es ? 'estudiado desde fuera' : 'studied from abroad' });
      return out;
    }
    return [];
  }, [viewMode, data.groups, data.places, collabCountById, es, locale]);

  const openMethod = useCallback((section: 'top' | 'glossary' = 'top') => {
    setMethodSection(section);
    setMethodOpen(true);
  }, []);

  /* ---------- Filter panel: closed by default, unfolds on demand ---------- */

  useEffect(() => {
    searchQueryRef.current = searchQuery;
  }, [searchQuery]);

  useEffect(() => {
    if (filterOpen && focusSearchOnOpenRef.current) {
      focusSearchOnOpenRef.current = false;
      const el = searchInputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }
  }, [filterOpen]);

  const openFilters = useCallback((focusSearch: boolean) => {
    focusSearchOnOpenRef.current = focusSearch;
    setFilterOpen(true);
  }, []);

  const closeFilters = useCallback(() => {
    setFilterOpen(false);
    setSearchQuery('');
  }, []);

  const toggleFilters = useCallback(() => {
    if (filterOpen) closeFilters();
    else openFilters(isDesktop());
  }, [filterOpen, closeFilters, openFilters]);

  // Global keyboard: arrows step the dial, Space spins, 1/2/3 switch views,
  // any letter opens the search with that letter, Esc closes the top layer.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inFormControl =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (event.key === 'Escape') {
        if (methodOpen) setMethodOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
        else if (filterOpen) {
          closeFilters();
          (document.activeElement as HTMLElement | null)?.blur?.();
        }
        return;
      }

      if (inFormControl || methodOpen || drawerOpen) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (wheelItems.length === 0) return;
        detentAudio.unlock();
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        const nextItem = wheelItems[wrapIndex(activeWheelIndex + delta, wheelItems.length)];
        if (nextItem) handleWheelSelect(nextItem.id);
        return;
      }

      if (event.key === ' ') {
        if (target && target.tagName === 'BUTTON') return;
        event.preventDefault();
        triggerSpin();
        return;
      }

      if (event.key === '1') return switchView('groups');
      if (event.key === '2') return switchView('places');
      if (event.key === '3') return switchView('pulse');

      // Type to search: the first letter unfolds the search with that letter in it
      if (event.key.length === 1 && /[a-zA-ZáéíóúñüÁÉÍÓÚÑÜ]/.test(event.key)) {
        event.preventDefault();
        const now = performance.now();
        const base = now - lastTypedAtRef.current < 600 ? searchQueryRef.current : '';
        lastTypedAtRef.current = now;
        const next = (base + event.key).slice(0, 40);
        searchQueryRef.current = next;
        handleSearchChange(next);
        if (filterOpen) {
          const el = searchInputRef.current;
          if (el) {
            el.focus();
            window.requestAnimationFrame(() => el.setSelectionRange(next.length, next.length));
          }
        } else {
          openFilters(true);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    wheelItems,
    activeWheelIndex,
    handleWheelSelect,
    handleSearchChange,
    triggerSpin,
    switchView,
    drawerOpen,
    methodOpen,
    filterOpen,
    closeFilters,
    openFilters
  ]);

  /* ---------- Quiet captions ---------- */

  const counterNoun =
    viewMode === 'places' ? (es ? 'países' : 'countries') : es ? 'grupos' : 'groups';
  const totalOfView = viewMode === 'places' ? data.places.length : data.groups.length;

  const activeFilterCount =
    viewMode === 'places'
      ? placeRegion !== 'all'
        ? 1
        : 0
      : (themeFilter !== 'all' ? 1 : 0) + (groupRegion !== 'all' ? 1 : 0);

  const sortCaption =
    viewMode === 'places'
      ? PLACE_SORT_LABELS[placeSort][locale]
      : viewMode === 'groups'
        ? GROUP_CRITERIA_LABELS[criterion][locale]
        : es
          ? `Trabajos ${recentSinceLabel(locale)}`
          : `Works ${recentSinceLabel(locale)}`;

  const searchPlaceholder =
    viewMode === 'places'
      ? es
        ? 'Busca un país'
        : 'Find a country'
      : es
        ? 'Busca un grupo o una ciudad'
        : 'Find a group or a city';

  const filterButtonLabel = es ? 'Filtrar' : 'Filter';

  return (
    <div className={`atlas-shell view-${viewMode}`}>
      {/* LEFT: THE DIAL */}
      <aside className="left-column" aria-label={t.brandTitle}>
        <header className="left-header">
          <div className="brand-lockup">
            <h1 className="brand-title">{t.brandTitle}</h1>
            <p className="brand-sub">{t.brandSubtitle}</p>
          </div>

          <div className="left-header-actions">
            <button
              type="button"
              className={`btn-spin ${isSpinning ? 'is-spinning' : ''}`}
              onClick={triggerSpin}
              title={es ? 'Elegir uno al azar (Espacio)' : 'Pick one at random (Space)'}
            >
              <span className="btn-spin-glyph" aria-hidden="true" />
              <span>{isSpinning ? t.spinning : t.spin}</span>
            </button>
            <button
              type="button"
              className={`btn-filter ${filterOpen ? 'is-open' : ''} ${activeFilterCount > 0 ? 'has-active' : ''}`}
              onClick={toggleFilters}
              aria-expanded={filterOpen}
              aria-controls="filter-panel"
              title={es ? 'Buscar, ordenar y filtrar (o empieza a escribir)' : 'Search, sort and filter (or just start typing)'}
            >
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <circle cx="6" cy="6" r="4.2" stroke="currentColor" strokeWidth="1.2" />
                <path d="M9.2 9.2L12.6 12.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
              <span className="btn-filter-label">{filterButtonLabel}</span>
              {activeFilterCount > 0 && <span className="filter-dot" aria-label={es ? 'filtro activo' : 'filter on'} />}
            </button>
            <button
              type="button"
              className={`btn-icon-plate ${soundEnabled ? 'is-on' : 'is-muted'}`}
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? t.soundOn : t.soundOff}
              title={soundEnabled ? t.soundOn : t.soundOff}
            >
              {soundEnabled ? (
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M2.5 6H5.2L8.5 3.2V12.8L5.2 10H2.5V6Z" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
                  <path d="M11 5.4C12 6.2 12.5 7 12.5 8C12.5 9 12 9.8 11 10.6" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M2.5 6H5.2L8.5 3.2V12.8L5.2 10H2.5V6Z" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
                  <path d="M11 6L14.5 10M14.5 6L11 10" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
                </svg>
              )}
            </button>
          </div>
        </header>

        {filterOpen && (
          <div className="filter-panel" id="filter-panel" role="region" aria-label={filterButtonLabel}>
            <div className="wheel-search-bar">
              <svg className="wheel-search-icon" width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <circle cx="6" cy="6" r="4.2" stroke="currentColor" strokeWidth="1.2" />
                <path d="M9.2 9.2L12.6 12.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
              <input
                ref={searchInputRef}
                type="search"
                className="wheel-search-input"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                autoComplete="off"
                spellCheck={false}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="wheel-search-clear"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label={t.close}
                >
                  ×
                </button>
              )}
            </div>

            <div className="wheel-controls-bar">
              {viewMode === 'places' && (
                <label className="control-select-wrap">
                  <span className="control-label">{t.sortBy}</span>
                  <select className="plate-select" value={placeSort} onChange={(e) => setPlaceSort(e.target.value as PlaceSortKey)}>
                    {PLACE_SORT_ORDER.map((k) => (
                      <option key={k} value={k}>
                        {PLACE_SORT_LABELS[k][locale]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {viewMode === 'groups' && (
                <label className="control-select-wrap" title={GROUP_CRITERIA_LABELS[criterion][es ? 'hintEs' : 'hintEn']}>
                  <span className="control-label">{t.sortBy}</span>
                  <select className="plate-select" value={criterion} onChange={(e) => setCriterion(e.target.value as GroupCriterionKey)}>
                    {GROUP_CRITERIA_ORDER.map((k) => (
                      <option key={k} value={k}>
                        {GROUP_CRITERIA_LABELS[k][locale]}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {viewMode !== 'places' && (
                <label className="control-select-wrap">
                  <span className="control-label">{t.filterTheme}</span>
                  <select
                    className="plate-select"
                    value={themeFilter}
                    onChange={(e) => setThemeFilter(e.target.value as ThematicPillarId | 'all')}
                  >
                    <option value="all">{t.allThemes}</option>
                    {PILLAR_KEYS.map((p) => (
                      <option key={p} value={p}>
                        {PILLAR_LABELS[p][locale]}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="control-select-wrap">
                <span className="control-label">{t.filterRegion}</span>
                <select
                  className="plate-select"
                  value={viewMode === 'places' ? placeRegion : groupRegion}
                  onChange={(e) => (viewMode === 'places' ? setPlaceRegion(e.target.value) : setGroupRegion(e.target.value))}
                >
                  <option value="all">{t.allRegions}</option>
                  {(viewMode === 'places' ? placeRegions : groupRegions).map((r) => (
                    <option key={r} value={r}>
                      {regionLabel(r, locale)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {highlights.length > 0 && (
              <p className="stage-highlights">
                <span className="stage-highlights-label">{es ? 'Prueba con' : 'Try'}</span>
                {highlights.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className="highlight-link"
                    onClick={() => (viewMode === 'places' ? focusPlace(h.id) : focusGroup(h.id))}
                    title={h.note}
                  >
                    <span className="highlight-name">{h.label}</span>
                    <span className="highlight-note">{h.note}</span>
                  </button>
                ))}
              </p>
            )}

            <div className="filter-panel-foot">
              {activeFilterCount > 0 ? (
                <button type="button" className="btn-link-subtle" onClick={handleResetFilters}>
                  {t.resetFilters}
                </button>
              ) : (
                <span />
              )}
              <button type="button" className="btn-link-subtle" onClick={closeFilters}>
                {es ? 'Cerrar' : 'Close'}
              </button>
            </div>
          </div>
        )}

        <div className="wheel-stage-wrap">
          <button
            type="button"
            className="wheel-caption"
            onClick={() => (filterOpen ? closeFilters() : openFilters(false))}
            title={es ? 'Cambiar orden o filtros' : 'Change order or filters'}
          >
            <span>
              <span className="num">{fmtNum(wheelItems.length, locale)}</span>
              {activeFilterCount > 0 && (
                <>
                  {es ? ' de ' : ' of '}
                  <span className="num">{fmtNum(totalOfView, locale)}</span>
                </>
              )}{' '}
              {counterNoun}
            </span>
            <span className="wheel-caption-sep" aria-hidden="true">·</span>
            <span>{sortCaption}</span>
            <svg className="wheel-caption-chevron" width="8" height="5" viewBox="0 0 8 5" aria-hidden="true">
              <path
                d={filterOpen ? 'M.5 4.5 4 1 7.5 4.5' : 'M.5.5 4 4 7.5.5'}
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
            </svg>
          </button>
          <RotaryWheel
            items={wheelItems}
            selectedId={activeWheelId}
            onSelect={handleWheelSelect}
            spinNonce={spinNonce}
            onSpinningChange={setIsSpinning}
            reducedMotion={reducedMotion}
            emptyMessage={t.noResultsFilter}
            resetLabel={t.resetFilters}
            onResetFilters={handleResetFilters}
          />
        </div>

        <footer className="left-footer">
          <span className="num footer-counter" aria-live="polite">
            {wheelItems.length > 0
              ? `${fmtNum(activeWheelIndex + 1, locale)} / ${fmtNum(wheelItems.length, locale)}`
              : `0 / 0`}
          </span>

          <div className="left-footer-right">
            <button type="button" className="btn-link-subtle btn-methodology" onClick={() => openMethod('top')}>
              {es ? 'Acerca de' : 'About'}
            </button>

            <div className="lang-toggle" role="group" aria-label={es ? 'Idioma' : 'Language'}>
              <button
                type="button"
                className={locale === 'es' ? 'is-active' : ''}
                onClick={() => setLocale('es')}
                aria-pressed={locale === 'es'}
              >
                ES
              </button>
              <button
                type="button"
                className={locale === 'en' ? 'is-active' : ''}
                onClick={() => setLocale('en')}
                aria-pressed={locale === 'en'}
              >
                EN
              </button>
            </div>
          </div>
        </footer>
      </aside>

      {/* RIGHT: THE MAP, FULL HEIGHT */}
      <main className="stage" aria-label={VIEW_LABELS[viewMode][locale]}>
        <header className="stage-header">
          <nav className="mode-segmented" aria-label={es ? 'Vistas' : 'Views'}>
            {(['groups', 'places', 'pulse'] as AtlasViewMode[]).map((m, idx) => (
              <button
                key={m}
                type="button"
                className={`mode-tab ${viewMode === m ? 'is-active' : ''}`}
                onClick={() => switchView(m)}
                aria-pressed={viewMode === m}
                title={`${es ? VIEW_LABELS[m].questionEs : VIEW_LABELS[m].questionEn} (${idx + 1})`}
              >
                {VIEW_LABELS[m][locale]}
              </button>
            ))}
          </nav>

          <div className="stage-controls">
            {viewMode === 'places' && (
              <div className="denom-segmented" role="group" aria-label={es ? 'Comparar la atención' : 'Compare attention'}>
                <span className="denom-label">{es ? 'Comparar' : 'Compare'}</span>
                {DENOMINATOR_ORDER.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`denom-btn ${denominator === d ? 'is-active' : ''}`}
                    onClick={() => setDenominator(d)}
                    aria-pressed={denominator === d}
                  >
                    {PLACE_DENOMINATOR_LABELS[d][locale].replace(/^(Por|By) /, '')}
                  </button>
                ))}
              </div>
            )}

            {viewMode === 'pulse' && (
              <div className="denom-segmented" role="group" aria-label={es ? 'Tipo de trabajo' : 'Work type'}>
                {(['all', 'article', 'preprint'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className={`denom-btn ${paperTypeFilter === kind ? 'is-active' : ''}`}
                    onClick={() => setPaperTypeFilter(kind)}
                    aria-pressed={paperTypeFilter === kind}
                  >
                    {kind === 'all' ? t.allTypes : kind === 'article' ? t.articlesOnly : t.preprintsOnly}
                  </button>
                ))}
              </div>
            )}
          </div>
        </header>

        <div className="stage-body">
          {viewMode === 'pulse' ? (
            <MonthlyPulse
              locale={locale}
              pulse={data.pulse}
              groups={data.groups}
              places={data.places}
              papers={data.papers}
              selectedMonth={selectedMonth}
              paperTypeFilter={paperTypeFilter}
              selectedGroupId={activeGroup?.id ?? ''}
              scope={pulseScope}
              onScopeChange={setPulseScope}
              onSelectMonth={setSelectedMonth}
              onSelectGroup={focusGroup}
              onInspectPlace={openPlace}
            />
          ) : (
            <>
              <AtlasMap
                mode={viewMode}
                locale={locale}
                groups={orderedGroups}
                allGroups={data.groups}
                places={orderedPlaces}
                allPlaces={data.places}
                odFlows={data.odFlows}
                collabEdges={data.collabEdges}
                collabCountById={collabCountById}
                selectedGroupId={activeGroup?.id ?? ''}
                selectedPlaceId={activePlace?.id ?? ''}
                highlightedPlaceId={highlightedPlaceId}
                highlightedGroupId={highlightedGroupId}
                criterion={criterion}
                denominator={denominator}
                zoomed={zoomed}
                showCollab={showCollab}
                showOdArcs={showOdArcs}
                reducedMotion={reducedMotion}
                onSelectGroup={viewMode === 'places' ? openGroup : focusGroup}
                onSelectPlace={focusPlace}
                onInspectPlace={openPlace}
                onToggleOdArcs={() => setShowOdArcs((v) => !v)}
                onToggleCollab={() => setShowCollab((v) => !v)}
                onZoomStateChange={setZoomed}
              />
              <FocalPlate
                mode={viewMode}
                locale={locale}
                group={activeGroup}
                place={activePlace}
                denominator={denominator}
                allGroups={data.groups}
                allPlaces={data.places}
                odFlows={data.odFlows}
                onOpenProfile={() => setDrawerOpen(true)}
                onSelectGroup={openGroup}
                onInspectPlace={openPlace}
                onHoverPlace={setHighlightedPlaceId}
                onHoverGroup={setHighlightedGroupId}
              />
            </>
          )}
        </div>
      </main>

      <FullDossierDrawer
        open={drawerOpen}
        mode={viewMode}
        locale={locale}
        group={activeGroup}
        place={activePlace}
        denominator={denominator}
        allGroups={data.groups}
        allPlaces={data.places}
        odFlows={data.odFlows}
        collabEdges={data.collabEdges}
        papers={data.papers}
        collabCountById={collabCountById}
        activeCriterion={criterion}
        atlasMedianFwci={atlasMedianFwci}
        onClose={() => setDrawerOpen(false)}
        onSelectGroup={openGroup}
        onInspectPlace={openPlace}
        onOpenGlossary={() => openMethod('glossary')}
        onShowPapers={openPapers}
      />

      <MethodologyModal
        open={methodOpen}
        initialSection={methodSection}
        locale={locale}
        data={data}
        atlasMedianFwci={atlasMedianFwci}
        onClose={() => setMethodOpen(false)}
      />
    </div>
  );
};

export default App;
