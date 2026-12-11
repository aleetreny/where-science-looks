import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AtlasMap } from './components/AtlasMap';
import { DossierPanel } from './components/DossierPanel';
import { FullDossierDrawer } from './components/FullDossierDrawer';
import { MethodologyModal } from './components/MethodologyModal';
import { MonthlyPulse } from './components/MonthlyPulse';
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
  ThematicPillarId
} from './types/atlas';
import { detentAudio } from './utils/detentAudio';
import {
  findTypeaheadMatch,
  formatGroupCriterionBadge,
  formatPlaceBadge,
  getPlaceDenominatorMetric,
  sortGroupsByCriterion,
  sortPlacesByKey,
  wrapIndex
} from './utils/wheelMath';

const GROUP_CRITERIA_ORDER: GroupCriterionKey[] = [
  'fwci',
  'top10',
  'momentum3y',
  'openScience',
  'geoBreadth',
  'perAuthor',
  'collabRate',
  'alpha'
];

const PLACE_SORT_ORDER: PlaceSortKey[] = [
  'attentionGap',
  'papers',
  'localShare',
  'externalShare',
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

export const App: React.FC = () => {
  const [data, setData] = useState<AtlasData>(SAMPLE_ATLAS_DATA);
  const [locale, setLocale] = useState<Locale>('es');
  const [viewMode, setViewMode] = useState<AtlasViewMode>('groups');

  // Wheel & filter state
  const [criterion, setCriterion] = useState<GroupCriterionKey>('fwci');
  const [placeSort, setPlaceSort] = useState<PlaceSortKey>('attentionGap');
  const [denominator, setDenominator] = useState<PlaceDenominator>('population');
  const [themeFilter, setThemeFilter] = useState<ThematicPillarId | 'all'>('all');
  const [regionFilter, setRegionFilter] = useState<string>('all');

  // Selection state
  const [selectedGroupId, setSelectedGroupId] = useState<string>(SAMPLE_ATLAS_DATA.groups[0].id);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(SAMPLE_ATLAS_DATA.places[0].id);

  // Map & stage controls
  const [zoomed, setZoomed] = useState<boolean>(false);
  const [showCollab, setShowCollab] = useState<boolean>(true);
  const [showOdArcs, setShowOdArcs] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [spinNonce, setSpinNonce] = useState<number>(0);

  // Pulse filters
  const [selectedMonth, setSelectedMonth] = useState<string | 'all'>('all');
  const [paperTypeFilter, setPaperTypeFilter] = useState<'all' | 'article' | 'preprint'>('all');

  // Overlays & typeahead
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [methodOpen, setMethodOpen] = useState<boolean>(false);
  const [typeahead, setTypeahead] = useState<string>('');
  const typeaheadTimerRef = useRef<number | null>(null);

  // Reduced motion media preference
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

  // Load live pipeline atlas-data.json if deployed alongside static bundle
  useEffect(() => {
    let active = true;
    void loadAtlasData('./data/atlas-data.json').then((loaded) => {
      if (!active) return;
      setData(loaded);
      if (loaded.groups.length > 0) {
        const defaultOrderedGroups = sortGroupsByCriterion(loaded.groups, 'fwci');
        setSelectedGroupId(defaultOrderedGroups[0].id);
      }
      if (loaded.places.length > 0) {
        const defaultOrderedPlaces = sortPlacesByKey(loaded.places, 'attentionGap', 'population');
        setSelectedPlaceId(defaultOrderedPlaces[0].id);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Sync HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const t = COPY[locale];

  const availableRegions = useMemo(() => {
    const pool = viewMode === 'places' ? data.places : data.groups;
    return Array.from(new Set(pool.map((x) => x.region))).sort();
  }, [data.groups, data.places, viewMode]);

  // Filtered & sorted research groups
  const orderedGroups = useMemo(() => {
    const filtered = data.groups.filter((g) => {
      if (themeFilter !== 'all' && g.dominantPillar !== themeFilter) return false;
      if (regionFilter !== 'all' && g.region !== regionFilter) return false;
      return true;
    });
    if (viewMode === 'pulse') {
      return [...filtered].sort((a, b) => b.monthlyPapers - a.monthlyPapers || b.monthlyDeltaPct - a.monthlyDeltaPct);
    }
    return sortGroupsByCriterion(filtered, criterion);
  }, [data.groups, themeFilter, regionFilter, criterion, viewMode]);

  // Filtered & sorted studied places
  const orderedPlaces = useMemo(() => {
    const filtered = data.places.filter((p) => {
      if (regionFilter !== 'all' && p.region !== regionFilter) return false;
      return true;
    });
    return sortPlacesByKey(filtered, placeSort, denominator);
  }, [data.places, regionFilter, placeSort, denominator]);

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

  // Build unified WheelItem array based on active viewMode
  const wheelItems: WheelItem[] = useMemo(() => {
    if (viewMode === 'places') {
      return orderedPlaces.map((p) => {
        const ratio = getPlaceDenominatorMetric(p, denominator);
        const isDesert = denominator !== 'localShare' ? ratio < 0.35 : p.localSharePct < 25;
        return {
          id: p.id,
          label: locale === 'es' ? p.nameEs : p.name,
          sublabel: `${p.region} / ${p.papersStudied} docs`,
          badge: formatPlaceBadge(p, placeSort, denominator),
          accentColor: isDesert ? 'var(--vermilion)' : 'var(--verdigris)',
          alertFlag: isDesert
        };
      });
    }

    return orderedGroups.map((g) => ({
      id: g.id,
      label: g.shortName,
      sublabel: `${g.city}, ${g.countryIso3}`,
      badge:
        viewMode === 'pulse'
          ? `${g.monthlyPapers}/m`
          : formatGroupCriterionBadge(g, criterion),
      accentColor: PILLAR_COLORS[g.dominantPillar]
    }));
  }, [viewMode, orderedPlaces, orderedGroups, locale, denominator, placeSort, criterion]);

  const activeWheelId = viewMode === 'places' ? activePlace?.id ?? '' : activeGroup?.id ?? '';
  const activeWheelIndex = useMemo(() => {
    const idx = wheelItems.findIndex((item) => item.id === activeWheelId);
    return idx >= 0 ? idx : 0;
  }, [wheelItems, activeWheelId]);

  const handleWheelSelect = useCallback(
    (id: string) => {
      if (viewMode === 'places') {
        setSelectedPlaceId(id);
      } else {
        setSelectedGroupId(id);
      }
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
    setRegionFilter('all');
  }, []);

  const handleInspectPlaceFromGroup = useCallback((placeId: string) => {
    setRegionFilter('all');
    setSelectedPlaceId(placeId);
    setViewMode('places');
  }, []);

  const handleInspectGroupFromPlace = useCallback((groupId: string) => {
    setThemeFilter('all');
    setRegionFilter('all');
    setSelectedGroupId(groupId);
    setViewMode('groups');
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

      if (inFormControl || methodOpen) return;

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

      if (event.key === '1') {
        setViewMode('groups');
        return;
      }
      if (event.key === '2') {
        setViewMode('places');
        return;
      }
      if (event.key === '3') {
        setViewMode('pulse');
        return;
      }
      if ((event.key === 'z' || event.key === 'Z') && !event.metaKey && !event.ctrlKey) {
        if (viewMode !== 'pulse') setZoomed((z) => !z);
        return;
      }
      if ((event.key === 'm' || event.key === 'M') && !event.metaKey && !event.ctrlKey) {
        toggleSound();
        return;
      }

      // Type-to-jump across wheel items
      if (
        event.key.length === 1 &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        /[a-zA-Z0-9áéíóúñüÁÉÍÓÚÑÜ]/.test(event.key)
      ) {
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
    viewMode,
    drawerOpen,
    methodOpen,
    typeahead
  ]);

  return (
    <div className="atlas-shell">
      {/* LEFT COLUMN: TACTILE RADIAL ROTARY WHEEL */}
      <aside className="left-column" aria-label={t.brandTitle}>
        <header className="left-header">
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <span className="brand-mark-dot" />
            </span>
            <div>
              <h1 className="brand-title">{t.brandTitle}</h1>
              <p className="brand-sub">{t.brandSubtitle}</p>
            </div>
          </div>

          <div className="left-header-actions">
            <button
              type="button"
              className={`btn-spin ${isSpinning ? 'is-spinning' : ''}`}
              onClick={triggerSpin}
              title="Space"
            >
              <span>{isSpinning ? t.spinning : t.spin}</span>
              <kbd className="btn-kbd">␣</kbd>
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
                  <path
                    d="M2.5 6H5.2L8.5 3.2V12.8L5.2 10H2.5V6Z"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M11 5.4C12 6.2 12.5 7 12.5 8C12.5 9 12 9.8 11 10.6"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                  />
                  <path
                    d="M12.8 3.6C14.2 4.8 14.9 6.3 14.9 8C14.9 9.7 14.2 11.2 12.8 12.4"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M2.5 6H5.2L8.5 3.2V12.8L5.2 10H2.5V6Z"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M11 6L14.5 10M14.5 6L11 10"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </button>
          </div>
        </header>

        {/* Quick Criterion Sorter & Filters */}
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
            <label className="control-select-wrap">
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
            <div className="pulse-wheel-tag">
              <span>{t.monthActivity}</span>
              <span className="mono-tabular">{data.pulse.latestMonth}</span>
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
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
            >
              <option value="all">{t.allRegions}</option>
              {availableRegions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Radial Rotary Wheel Stage */}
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
            <div className="typeahead-pill mono-tabular" aria-live="polite">
              {typeahead}
            </div>
          )}
        </div>

        {/* Compact Bottom Utility Strip */}
        <footer className="left-footer">
          <span className="mono-tabular footer-counter">
            {wheelItems.length > 0 ? `${activeWheelIndex + 1} / ${wheelItems.length}` : '0 / 0'}
          </span>

          <div className="left-footer-right">
            <button
              type="button"
              className="btn-link-subtle"
              onClick={() => setMethodOpen(true)}
            >
              {t.methodology}
            </button>

            <div className="lang-toggle" role="group" aria-label="Language">
              <button
                type="button"
                className={locale === 'es' ? 'is-active' : ''}
                onClick={() => setLocale('es')}
              >
                ES
              </button>
              <button
                type="button"
                className={locale === 'en' ? 'is-active' : ''}
                onClick={() => setLocale('en')}
              >
                EN
              </button>
            </div>
          </div>
        </footer>
      </aside>

      {/* RIGHT COLUMN: CARTOGRAPHIC / PULSE STAGE (62%) + ARCHITECTURAL DOSSIER (38%) */}
      <main className="right-column">
        <section className="stage-panel" aria-label={VIEW_LABELS[viewMode][locale]}>
          {/* Top-Right Header with 3-mode segmented bar + contextual map/pulse controls */}
          <header className="stage-header">
            <nav className="mode-segmented" aria-label="Atlas views">
              {(['groups', 'places', 'pulse'] as AtlasViewMode[]).map((m, idx) => (
                <button
                  key={m}
                  type="button"
                  className={`mode-tab ${viewMode === m ? 'is-active' : ''}`}
                  onClick={() => setViewMode(m)}
                  aria-pressed={viewMode === m}
                >
                  <span>{VIEW_LABELS[m][locale]}</span>
                  <kbd className="mode-kbd">{idx + 1}</kbd>
                </button>
              ))}
            </nav>

            <div className="stage-controls">
              {viewMode === 'groups' && (
                <>
                  <button
                    type="button"
                    className={`stage-toggle ${showOdArcs ? 'is-on' : ''}`}
                    onClick={() => setShowOdArcs((v) => !v)}
                    aria-pressed={showOdArcs}
                  >
                    {t.odArcs}
                  </button>
                  <button
                    type="button"
                    className={`stage-toggle ${showCollab ? 'is-on' : ''}`}
                    onClick={() => setShowCollab((v) => !v)}
                    aria-pressed={showCollab}
                  >
                    {t.collabLinks}
                  </button>
                  <button
                    type="button"
                    className={`stage-zoom-btn ${zoomed ? 'is-on' : ''}`}
                    onClick={() => setZoomed((z) => !z)}
                    aria-pressed={zoomed}
                    title="Z"
                  >
                    {zoomed ? t.zoomGlobal : t.zoomIn}
                  </button>
                </>
              )}

              {viewMode === 'places' && (
                <>
                  <div className="denom-segmented" role="group" aria-label="Denominator">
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
                  <button
                    type="button"
                    className={`stage-zoom-btn ${zoomed ? 'is-on' : ''}`}
                    onClick={() => setZoomed((z) => !z)}
                    aria-pressed={zoomed}
                    title="Z"
                  >
                    {zoomed ? t.zoomGlobal : t.zoomIn}
                  </button>
                </>
              )}

              {viewMode === 'pulse' && (
                <div className="denom-segmented" role="group" aria-label="Publication type">
                  {(['all', 'article', 'preprint'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      className={`denom-btn ${paperTypeFilter === kind ? 'is-active' : ''}`}
                      onClick={() => setPaperTypeFilter(kind)}
                      aria-pressed={paperTypeFilter === kind}
                    >
                      {kind === 'all'
                        ? t.allTypes
                        : kind === 'article'
                          ? t.articlesOnly
                          : t.preprintsOnly}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </header>

          {/* Main Stage Body */}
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
                onSelectMonth={setSelectedMonth}
                onSelectGroup={(id) => setSelectedGroupId(id)}
                onInspectPlace={handleInspectPlaceFromGroup}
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
                selectedGroupId={activeGroup?.id ?? ''}
                selectedPlaceId={activePlace?.id ?? ''}
                criterion={criterion}
                denominator={denominator}
                zoomed={zoomed}
                showCollab={showCollab}
                showOdArcs={showOdArcs}
                reducedMotion={reducedMotion}
                onSelectGroup={(id) => setSelectedGroupId(id)}
                onSelectPlace={(id) => setSelectedPlaceId(id)}
              />
            )}
          </div>
        </section>

        {/* BOTTOM-RIGHT PANEL: ARCHITECTURAL DOSSIER */}
        <DossierPanel
          mode={viewMode}
          locale={locale}
          group={activeGroup}
          place={activePlace}
          activeCriterion={criterion}
          allGroups={data.groups}
          allPlaces={data.places}
          odFlows={data.odFlows}
          onOpenDrawer={() => setDrawerOpen(true)}
          onSelectGroup={handleInspectGroupFromPlace}
          onInspectPlace={handleInspectPlaceFromGroup}
        />
      </main>

      {/* SLIDE-OVER FULL DOSSIER DRAWER */}
      <FullDossierDrawer
        open={drawerOpen}
        mode={viewMode}
        locale={locale}
        group={activeGroup}
        place={activePlace}
        allGroups={data.groups}
        allPlaces={data.places}
        odFlows={data.odFlows}
        collabEdges={data.collabEdges}
        papers={data.papers}
        onClose={() => setDrawerOpen(false)}
        onSelectGroup={handleInspectGroupFromPlace}
        onInspectPlace={handleInspectPlaceFromGroup}
      />

      {/* METHODOLOGY, AUDIT & CSV DOWNLOADS MODAL */}
      <MethodologyModal
        open={methodOpen}
        locale={locale}
        data={data}
        onClose={() => setMethodOpen(false)}
      />
    </div>
  );
};

export default App;
