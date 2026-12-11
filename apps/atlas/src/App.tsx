import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AtlasMap } from './components/AtlasMap';
import { DossierPanel } from './components/DossierPanel';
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
  const [typeahead, setTypeahead] = useState<string>('');
  const typeaheadTimerRef = useRef<number | null>(null);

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

  // Global keyboard shortcuts (arrows, Space spin, 1/2/3 views, Z zoom, M mute, Esc, type-to-jump)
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
        else if (typeahead) setTypeahead('');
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

      if (event.key === 'Backspace' && typeahead.length > 0) {
        event.preventDefault();
        setTypeahead((q) => q.slice(0, -1));
        return;
      }

      if (event.key === ' ') {
        if (target && target.tagName === 'BUTTON') return;
        event.preventDefault();
        if (typeahead.length > 0) {
          const nextQuery = (typeahead + ' ').slice(0, 18);
          setTypeahead(nextQuery);
          if (typeaheadTimerRef.current) window.clearTimeout(typeaheadTimerRef.current);
          typeaheadTimerRef.current = window.setTimeout(() => setTypeahead(''), 1600);
          return;
        }
        triggerSpin();
        return;
      }

      if (typeahead.length === 0) {
        if (event.key === '1') return switchView('groups');
        if (event.key === '2') return switchView('places');
        if (event.key === '3') return switchView('pulse');
        if (event.key === 'z' || event.key === 'Z') {
          if (viewMode !== 'pulse') setZoomed((z) => !z);
          return;
        }
        if (event.key === 'm' || event.key === 'M') {
          toggleSound();
          return;
        }
      }

      // Type-to-jump across wheel items
      if (event.key.length === 1 && /[a-zA-Z0-9áéíóúñüÁÉÍÓÚÑÜ]/.test(event.key)) {
        const nextQuery = (typeahead + event.key).slice(0, 18);
        setTypeahead(nextQuery);
        if (typeaheadTimerRef.current) window.clearTimeout(typeaheadTimerRef.current);
        typeaheadTimerRef.current = window.setTimeout(() => setTypeahead(''), 1400);

        const matchIdx = findTypeaheadMatch(
          wheelItems.map((i) => `${i.label} ${i.sublabel}`),
          nextQuery,
          activeWheelIndex
        );
        if (matchIdx >= 0 && wheelItems[matchIdx]) {
          detentAudio.unlock();
          handleWheelSelect(wheelItems[matchIdx].id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    wheelItems,
    activeWheelIndex,
    handleWheelSelect,
    triggerSpin,
    toggleSound,
    switchView,
    viewMode,
    drawerOpen,
    methodOpen,
    typeahead
  ]);

  /* ---------- Orientation line per view ---------- */

  const totalWorks = data.audit.corpusArticles + data.audit.corpusPreprints;
  const studiedCountries = data.places.filter((p) => p.papersStudied > 0).length;
  const contextText =
    viewMode === 'groups'
      ? es
        ? `¿Quién lidera la ciencia urbana y espacial? ${data.groups.length} grupos, ${fmtNum(totalWorks, locale)} trabajos (2018–26). Las líneas llevan a los países que estudia el grupo elegido: pulsa un país, una línea o un punto.`
        : `Who leads urban & spatial science? ${data.groups.length} groups, ${fmtNum(totalWorks, locale)} works (2018–26). Lines lead to the countries the chosen group studies: click a country, a line or a dot.`
      : viewMode === 'places'
        ? es
          ? `¿Qué partes del mundo se estudian y cuáles se ignoran? ${studiedCountries} países aparecen en los trabajos; oliva = menos atención de la que le correspondería. Pulsa cualquier país.`
          : `Which parts of the world are studied, and which ignored? ${studiedCountries} countries appear in the works; olive = less attention than its fair share. Click any country.`
        : es
          ? `¿Qué se publica ahora? Trabajos al mes de los ${data.groups.length} grupos y 25 revistas núcleo; pulsa un mes para filtrar la lista.`
          : `What is being published now? Monthly works from the ${data.groups.length} groups and 25 core journals; click a month to filter the list.`;

  const searchPlaceholder =
    viewMode === 'places'
      ? es
        ? 'Buscar país (España, Yemen, Japón…)'
        : 'Find a country (Spain, Yemen, Japan…)'
      : es
        ? 'Buscar grupo o ciudad (UCL, Madrid, MIT…)'
        : 'Find a group or city (UCL, Madrid, MIT…)';

  const counterNoun =
    viewMode === 'places' ? (es ? 'países' : 'countries') : es ? 'grupos' : 'groups';

  return (
    <div className="atlas-shell">
      {/* LEFT COLUMN: THE DIAL */}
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
              className={`btn-icon-plate ${soundEnabled ? 'is-on' : 'is-muted'}`}
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? t.soundOn : t.soundOff}
              title={`${soundEnabled ? t.soundOn : t.soundOff} (M)`}
            >
              {soundEnabled ? (
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M2.5 6H5.2L8.5 3.2V12.8L5.2 10H2.5V6Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
                  <path d="M11 5.4C12 6.2 12.5 7 12.5 8C12.5 9 12 9.8 11 10.6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
                  <path d="M12.8 3.6C14.2 4.8 14.9 6.3 14.9 8C14.9 9.7 14.2 11.2 12.8 12.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M2.5 6H5.2L8.5 3.2V12.8L5.2 10H2.5V6Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
                  <path d="M11 6L14.5 10M14.5 6L11 10" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
                </svg>
              )}
            </button>
          </div>
        </header>

        {/* Sort & filters */}
        <div className="wheel-controls-bar">
          {viewMode === 'places' ? (
            <label className="control-select-wrap">
              <span className="control-label">{t.sortBy}</span>
              <select
                className="plate-select"
                value={placeSort}
                onChange={(e) => setPlaceSort(e.target.value as PlaceSortKey)}
              >
                {PLACE_SORT_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {PLACE_SORT_LABELS[k][locale]}
                  </option>
                ))}
              </select>
            </label>
          ) : viewMode === 'groups' ? (
            <label className="control-select-wrap" title={GROUP_CRITERIA_LABELS[criterion][es ? 'hintEs' : 'hintEn']}>
              <span className="control-label">{t.sortBy}</span>
              <select
                className="plate-select"
                value={criterion}
                onChange={(e) => setCriterion(e.target.value as GroupCriterionKey)}
              >
                {GROUP_CRITERIA_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {GROUP_CRITERIA_LABELS[k][locale]}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="pulse-wheel-tag" title={es ? `Trabajos publicados ${recentSinceLabel(locale)}` : `Works published ${recentSinceLabel(locale)}`}>
              <span>{es ? 'Ordenado por trabajos' : 'Sorted by works'}</span>
              <span>{es ? 'desde 1 sep. 2026' : 'since 1 Sep 2026'}</span>
            </div>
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
              onChange={(e) =>
                viewMode === 'places' ? setPlaceRegion(e.target.value) : setGroupRegion(e.target.value)
              }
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

        <div className="wheel-search-bar">
          <input
            type="search"
            className="wheel-search-input"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
          {searchQuery && (
            <button
              type="button"
              className="wheel-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label={t.close}
            >
              ×
            </button>
          )}
        </div>

        <div className="wheel-stage-wrap">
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
          {typeahead && (
            <div className="typeahead-pill num" aria-live="polite">
              {typeahead}
            </div>
          )}
        </div>

        <footer className="left-footer">
          <span className="num footer-counter">
            {wheelItems.length > 0
              ? `${fmtNum(activeWheelIndex + 1, locale)} ${es ? 'de' : 'of'} ${fmtNum(wheelItems.length, locale)} ${counterNoun}`
              : `0 ${counterNoun}`}
          </span>

          <div className="left-footer-right">
            <button type="button" className="btn-link-subtle btn-methodology" onClick={() => openMethod('top')}>
              {t.methodology}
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

      {/* RIGHT COLUMN: PLATE + DOSSIER */}
      <main className="right-column">
        <section className="stage-panel" aria-label={VIEW_LABELS[viewMode][locale]}>
          <header className="stage-header">
            <nav className="mode-segmented" aria-label={es ? 'Vistas del atlas' : 'Atlas views'}>
              {(['groups', 'places', 'pulse'] as AtlasViewMode[]).map((m, idx) => (
                <button
                  key={m}
                  type="button"
                  className={`mode-tab ${viewMode === m ? 'is-active' : ''}`}
                  onClick={() => switchView(m)}
                  aria-pressed={viewMode === m}
                  title={`${VIEW_LABELS[m][locale]} (${idx + 1})`}
                >
                  <span>{VIEW_LABELS[m][locale]}</span>
                  <span className="mode-question">
                    {es ? VIEW_LABELS[m].questionEs : VIEW_LABELS[m].questionEn}
                  </span>
                </button>
              ))}
            </nav>

            <div className="stage-controls">
              {viewMode === 'places' && (
                <div className="denom-segmented" role="group" aria-label={es ? 'Comparar atención' : 'Compare attention'}>
                  <span className="denom-label">{es ? 'Comparar' : 'Compare'}</span>
                  {DENOMINATOR_ORDER.map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`denom-btn ${denominator === d ? 'is-active' : ''}`}
                      onClick={() => setDenominator(d)}
                      aria-pressed={denominator === d}
                    >
                      {PLACE_DENOMINATOR_LABELS[d][locale]}
                    </button>
                  ))}
                </div>
              )}

              {viewMode !== 'pulse' && (
                <button
                  type="button"
                  className={`stage-zoom-btn ${zoomed ? 'is-on' : ''}`}
                  onClick={() => setZoomed((z) => !z)}
                  aria-pressed={zoomed}
                  title="Z"
                >
                  {zoomed ? t.zoomGlobal : t.zoomIn}
                </button>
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

          <div className="stage-context-bar">
            <p className="stage-context-text">{contextText}</p>
            {highlights.length > 0 && (
              <p className="stage-highlights">
                <span className="stage-highlights-label">{es ? 'Empieza por' : 'Start with'}</span>
                {highlights.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className="highlight-link"
                    onClick={() => (viewMode === 'places' ? focusPlace(h.id) : focusGroup(h.id))}
                  >
                    <span className="highlight-name">{h.label}</span>
                    <span className="highlight-note">{h.note}</span>
                  </button>
                ))}
              </p>
            )}
          </div>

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
            )}
          </div>
        </section>

        <DossierPanel
          mode={viewMode}
          locale={locale}
          group={activeGroup}
          place={activePlace}
          activeCriterion={criterion}
          denominator={denominator}
          allGroups={data.groups}
          allPlaces={data.places}
          odFlows={data.odFlows}
          papers={data.papers}
          collabCountById={collabCountById}
          atlasMedianFwci={atlasMedianFwci}
          onOpenDrawer={() => setDrawerOpen(true)}
          onOpenGlossary={() => openMethod('glossary')}
          onSelectGroup={openGroup}
          onInspectPlace={openPlace}
          onShowPapers={openPapers}
          onHoverPlace={setHighlightedPlaceId}
          onHoverGroup={setHighlightedGroupId}
        />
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
        atlasMedianFwci={atlasMedianFwci}
        onClose={() => setDrawerOpen(false)}
        onSelectGroup={openGroup}
        onInspectPlace={openPlace}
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
