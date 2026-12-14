import React, { useEffect, useMemo, useRef, useState } from 'react';
import { COPY, PILLAR_LABELS } from '../i18n/translations';
import type {
  Locale,
  MonthlyPulseData,
  PaperRecord,
  PublicationHistory,
  PublicationHistoryEntry,
  ResearchGroup,
  StudiedPlace,
  ThematicPillarId
} from '../types/atlas';
import { fmtNum, fmtRatio, paperUrl, placeName } from '../utils/narrative';


/** A year with fewer works than this is too thin to give a share. */
const MIN_WORKS_FOR_SHARE = 8;
/** A period needs this many works before its theme mix is worth comparing. */
const MIN_WORKS_FOR_THEMES = 40;

interface ShareSeries {
  points: Array<{ year: number; pct: number | null }>;
  first?: { year: number; pct: number };
  last?: { year: number; pct: number };
}

function shareSeries(
  entry: PublicationHistoryEntry,
  pick: (y: PublicationHistoryEntry['yearly'][number]) => number
): ShareSeries {
  const points = entry.yearly.map((y) => ({
    year: y.year,
    pct: y.works >= MIN_WORKS_FOR_SHARE ? (pick(y) / y.works) * 100 : null
  }));
  const valid = points.filter((p): p is { year: number; pct: number } => p.pct !== null);
  return { points, first: valid[0], last: valid[valid.length - 1] };
}

interface ThemeShift {
  pillar: ThematicPillarId;
  before: number;
  after: number;
}

function themeShifts(entry: PublicationHistoryEntry): ThemeShift[] | null {
  const sum = (years: number[]) => {
    const totals: Partial<Record<ThematicPillarId, number>> = {};
    let all = 0;
    for (const y of entry.yearly) {
      if (!years.includes(y.year)) continue;
      for (const [k, v] of Object.entries(y.themes)) {
        totals[k as ThematicPillarId] = (totals[k as ThematicPillarId] ?? 0) + (v ?? 0);
        all += v ?? 0;
      }
    }
    return { totals, all };
  };
  const before = sum([2018, 2019, 2020]);
  const after = sum([2024, 2025, 2026]);
  if (before.all < MIN_WORKS_FOR_THEMES || after.all < MIN_WORKS_FOR_THEMES) return null;
  const pillars = new Set([...Object.keys(before.totals), ...Object.keys(after.totals)]) as Set<ThematicPillarId>;
  return Array.from(pillars)
    .map((pillar) => ({
      pillar,
      before: ((before.totals[pillar] ?? 0) / before.all) * 100,
      after: ((after.totals[pillar] ?? 0) / after.all) * 100
    }))
    .filter((t) => t.before >= 3 || t.after >= 3)
    .sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
}

/** Works per year, 2018 to today, drawn at the pixel size of its box so it can fill the column. */
const YearlyBars: React.FC<{
  entry: PublicationHistoryEntry;
  locale: Locale;
  selected: string | 'all';
  onSelect: (period: string | 'all') => void;
}> = ({ entry, locale, selected, onSelect }) => {
  const es = locale === 'es';
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const years = entry.yearly;
  const max = Math.max(1, ...years.map((y) => y.works));
  const currentYear = years[years.length - 1]?.year;
  const padL = 34;
  const padT = 16;
  const padB = 22;
  const plotW = Math.max(0, size.w - padL);
  const plotH = Math.max(0, size.h - padT - padB);
  const colW = plotW / Math.max(1, years.length);
  const barW = Math.min(34, colW * 0.5);

  return (
    <div ref={boxRef} className="yearly-box">
      {size.w > 0 && size.h > 40 && (
        <svg width={size.w} height={size.h} role="img" aria-label={es ? 'Trabajos por año' : 'Works per year'}>
          {[0, 0.5, 1].map((f) => {
            const y = padT + plotH * (1 - f);
            return (
              <g key={f}>
                <line x1={padL} x2={size.w} y1={y} y2={y} stroke="var(--hairline)" strokeWidth="0.6" strokeOpacity={f === 0 ? 1 : 0.6} />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="var(--ash)" fontFamily="var(--font-mono)">
                  {fmtNum(Math.round(max * f), locale)}
                </text>
              </g>
            );
          })}
          {years.map((y, i) => {
            const x = padL + i * colW + (colW - barW) / 2;
            const articles = y.works - y.preprints;
            const hA = (articles / max) * plotH;
            const hP = (y.preprints / max) * plotH;
            const key = String(y.year);
            const isSel = selected === key;
            const dim = selected !== 'all' && !isSel;
            const inProgress = y.year === currentYear;
            return (
              <g
                key={key}
                className="pulse-bar-group"
                role="button"
                tabIndex={0}
                aria-pressed={isSel}
                onClick={() => onSelect(isSel ? 'all' : key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(isSel ? 'all' : key);
                  }
                }}
              >
                <title>
                  {`${y.year}${inProgress ? (es ? ' (en curso)' : ' (in progress)') : ''}: ${fmtNum(articles, locale)} ${es ? 'artículos' : 'articles'} + ${fmtNum(y.preprints, locale)} preprints`}
                </title>
                <rect x={padL + i * colW} y={padT} width={colW} height={plotH + padB} fill="transparent" />
                <rect x={x} y={padT + plotH - hA} width={barW} height={hA} fill="var(--graphite)" fillOpacity={dim ? 0.22 : 0.78} />
                <rect x={x} y={padT + plotH - hA - hP} width={barW} height={hP} fill="var(--ash)" fillOpacity={dim ? 0.2 : 0.55} />
                {isSel && <line x1={x} x2={x + barW} y1={padT + plotH + 3.5} y2={padT + plotH + 3.5} stroke="var(--uguisu)" />}
                <text
                  x={x + barW / 2}
                  y={size.h - 5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                  fill={isSel ? 'var(--graphite)' : 'var(--ash)'}
                >
                  {inProgress ? `${y.year}*` : y.year}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
};

const Sparkline: React.FC<{ series: ShareSeries; label: string }> = ({ series, label }) => {
  const w = 120;
  const h = 26;
  const xs = series.points.length - 1 || 1;
  const pts = series.points
    .map((p, i) => (p.pct === null ? null : [(i / xs) * w, h - 2 - (p.pct / 100) * (h - 4)] as const))
    .filter((p): p is readonly [number, number] => p !== null);
  if (pts.length < 2) return null;
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const end = pts[pts.length - 1];
  return (
    <svg className="trend-spark" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <line x1={0} x2={w} y1={h - 2} y2={h - 2} stroke="var(--hairline)" strokeWidth="0.6" />
      <path d={d} fill="none" stroke="var(--graphite)" strokeWidth="1.1" strokeLinejoin="round" />
      <circle cx={end[0]} cy={end[1]} r="2" fill="var(--graphite)" />
    </svg>
  );
};

/** Which works the list shows: all, the group on the dial, or one country. */
export type PulseScope =
  | { kind: 'all' }
  | { kind: 'group'; groupId?: string }
  | { kind: 'place'; placeId: string };

interface MonthlyPulseProps {
  locale: Locale;
  pulse: MonthlyPulseData;
  history?: PublicationHistory;
  groups: ResearchGroup[];
  places: StudiedPlace[];
  papers: PaperRecord[];
  selectedMonth: string | 'all';
  paperTypeFilter: 'all' | 'article' | 'preprint';
  selectedGroupId: string;
  scope: PulseScope;
  onScopeChange: (scope: PulseScope) => void;
  onSelectMonth: (month: string | 'all') => void;
  onSelectGroup: (groupId: string) => void;
}

export const MonthlyPulse: React.FC<MonthlyPulseProps> = ({
  locale,
  pulse,
  history,
  groups,
  places,
  papers,
  selectedMonth,
  paperTypeFilter,
  selectedGroupId,
  scope,
  onScopeChange,
  onSelectMonth,
  onSelectGroup
}) => {
  const t = COPY[locale];
  const es = locale === 'es';
  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const placeMap = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);


  const scopedGroup = scope.kind === 'group' ? groupMap.get(selectedGroupId) : undefined;
  const scopedPlace = scope.kind === 'place' ? placeMap.get(scope.placeId) : undefined;

  const filteredPapers = useMemo(() => {
    const seenIds = scope.kind === 'group' ? null : new Set<string>();
    return papers.filter((p) => {
      if (selectedMonth !== 'all' && !p.date.startsWith(selectedMonth)) return false;
      if (paperTypeFilter !== 'all' && p.kind !== paperTypeFilter) return false;
      if (scope.kind === 'group' && p.groupId !== selectedGroupId) return false;
      if (scope.kind === 'place' && !p.studiedPlaceIds.includes(scope.placeId)) return false;
      if (seenIds) {
        if (seenIds.has(p.id)) return false;
        seenIds.add(p.id);
      }
      return true;
    });
  }, [papers, selectedMonth, paperTypeFilter, scope, selectedGroupId]);

  // The chart and the trends follow the scope: everything, the group on the dial, or one country
  const scopeEntry: PublicationHistoryEntry | undefined = useMemo(() => {
    if (!history) return undefined;
    if (scope.kind === 'group') return history.groups[selectedGroupId];
    if (scope.kind === 'place') return history.places[scope.placeId];
    return history.corpus;
  }, [history, scope, selectedGroupId]);

  const series = useMemo(() => {
    if (!scopeEntry || !history || scope.kind === 'all') return pulse.series;
    return pulse.series.map((bucket) => {
      const idx = history.months.indexOf(bucket.month);
      const row = idx >= 0 ? scopeEntry.monthly[idx] : undefined;
      return { ...bucket, articles: row?.articles ?? 0, preprints: row?.preprints ?? 0 };
    });
  }, [pulse.series, scopeEntry, history, scope.kind]);

  const maxBucketTotal = useMemo(
    () => Math.max(1, ...series.map((b) => b.articles + b.preprints)),
    [series]
  );

  const scopeName =
    scope.kind === 'group'
      ? groupMap.get(selectedGroupId)?.shortName ?? ''
      : scopedPlace
        ? placeName(scopedPlace, locale)
        : '';

  const chartTitle =
    scope.kind === 'group'
      ? es
        ? `Trabajos de ${scopeName} cada mes`
        : `${scopeName}: works per month`
      : scope.kind === 'place'
        ? es
          ? `Trabajos sobre ${scopeName} cada mes`
          : `Works on ${scopeName} per month`
        : t.monthlyVolume;

  const oaTrend = useMemo(() => (scopeEntry ? shareSeries(scopeEntry, (y) => y.openAccess) : null), [scopeEntry]);
  const preprintTrend = useMemo(() => (scopeEntry ? shareSeries(scopeEntry, (y) => y.preprints) : null), [scopeEntry]);
  const shifts = useMemo(() => (scopeEntry ? themeShifts(scopeEntry) : null), [scopeEntry]);
  const pct = (v: number) => `${fmtNum(Math.round(v), locale)} %`;
  const growing = shifts?.filter((x) => x.after - x.before >= 1).slice(0, 3) ?? [];
  const shrinking = shifts?.filter((x) => x.after - x.before <= -1).slice(0, 2) ?? [];

  const selectedBucket = series.find((b) => b.month === selectedMonth);
  const selectedLabel =
    selectedMonth === 'all' ? '' : selectedBucket ? (es ? selectedBucket.labelEs : selectedBucket.labelEn) : selectedMonth;

  const chartW = 540;
  const chartH = 128;
  const padL = 34;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const colW = plotW / Math.max(1, series.length);

  const kindLabel = (kind: PaperRecord['kind']) =>
    kind === 'preprint' ? 'Preprint' : es ? 'Artículo' : 'Article';

  return (
    <div className="pulse-stage">
      <div className="pulse-overview-col">
        <div className="pulse-block">
          <div className="pulse-block-head">
            <h3 className="pulse-heading">{chartTitle}</h3>
            <div className="pulse-chart-legend">
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--graphite)' }} />
                {t.articles}
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--ash)' }} />
                {t.preprints}
              </span>
            </div>
          </div>

          <svg
            className="pulse-chart-svg"
            viewBox={`0 0 ${chartW} ${chartH}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={chartTitle}
          >
            {[0, 0.5, 1].map((frac) => {
              const y = padT + plotH * (1 - frac);
              return (
                <g key={frac}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={chartW - padR}
                    y2={y}
                    stroke="var(--hairline)"
                    strokeWidth="0.6"
                    strokeOpacity={frac === 0 ? 1 : 0.6}
                  />
                  <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9.5" fill="var(--ash)" fontFamily="var(--font-mono)">
                    {fmtNum(Math.round(maxBucketTotal * frac), locale)}
                  </text>
                </g>
              );
            })}

            {series.map((bucket, idx) => {
              const barW = Math.max(10, colW * 0.34);
              const x = padL + idx * colW + (colW - barW) * 0.5;
              const artH = (bucket.articles / maxBucketTotal) * plotH;
              const preH = (bucket.preprints / maxBucketTotal) * plotH;
              const yArt = padT + plotH - artH;
              const yPre = yArt - preH;
              const isSelected = selectedMonth === bucket.month;
              const isLit = selectedMonth === 'all' || bucket.month.startsWith(selectedMonth);
              const label = es ? bucket.labelEs : bucket.labelEn;

              return (
                <g
                  key={bucket.month}
                  className="pulse-bar-group"
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`${label}: ${bucket.articles} ${t.articles.toLowerCase()}, ${bucket.preprints} ${t.preprints.toLowerCase()}`}
                  onClick={() => onSelectMonth(isSelected ? 'all' : bucket.month)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectMonth(isSelected ? 'all' : bucket.month);
                    }
                  }}
                >
                  <title>
                    {`${label}: ${fmtNum(bucket.articles, locale)} ${t.articles.toLowerCase()} + ${fmtNum(bucket.preprints, locale)} ${t.preprints.toLowerCase()} · ${es ? 'clic para filtrar' : 'click to filter'}`}
                  </title>
                  <rect x={padL + idx * colW} y={padT} width={colW} height={plotH + padB} fill="transparent" />
                  {isSelected && (
                    <line x1={x} x2={x + barW} y1={padT + plotH + 3.5} y2={padT + plotH + 3.5} stroke="var(--uguisu)" strokeWidth="1" />
                  )}
                  <rect x={x} y={yArt} width={barW} height={artH} fill="var(--graphite)" fillOpacity={isLit ? 0.78 : 0.22} />
                  <rect x={x} y={yPre} width={barW} height={preH} fill="var(--ash)" fillOpacity={isLit ? 0.55 : 0.2} />
                  <text
                    x={x + barW * 0.5}
                    y={chartH - 6}
                    textAnchor="middle"
                    fontSize="9.5"
                    fill={isSelected ? 'var(--graphite)' : 'var(--ash)'}
                    fontWeight={isSelected ? 500 : 400}
                    fontFamily="var(--font-mono)"
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="pulse-chart-note">
            {es
              ? 'Pulsa un mes para filtrar. Enero incluye trabajos fechados solo con el año; el último mes sigue en curso.'
              : 'Click a month to filter. January includes works dated by year only; the last month is still in progress.'}
          </p>
        </div>

        {scopeEntry && (oaTrend || shifts) && (
          <div className="pulse-block pulse-trends">
            <h3 className="pulse-heading">
              {es ? 'Cómo han cambiado sus publicaciones' : 'How the publications have changed'}
            </h3>
            <p className="pulse-subheading">
              {scope.kind === 'all'
                ? es
                  ? 'Todos los grupos, de 2018 a 2026'
                  : 'All groups, 2018 to 2026'
                : es
                  ? `${scopeName}, de 2018 a 2026`
                  : `${scopeName}, 2018 to 2026`}
            </p>

            <div className="trend-rows">
              {[
                {
                  key: 'oa',
                  trend: oaTrend,
                  label: es ? 'Se pueden leer gratis' : 'Free to read',
                  hint: es ? 'Trabajos en acceso abierto' : 'Works in open access'
                },
                {
                  key: 'pre',
                  trend: preprintTrend,
                  label: es ? 'Salen antes como preprint' : 'Released as preprints',
                  hint: es ? 'Trabajos que no han pasado aún por una revista' : 'Works not yet through a journal'
                }
              ].map(({ key, trend, label, hint }) =>
                trend?.first && trend.last && trend.first.year !== trend.last.year ? (
                  <div key={key} className="trend-row" title={hint}>
                    <span className="trend-label">{label}</span>
                    <Sparkline series={trend} label={label} />
                    <span className="trend-values num">
                      <span className="trend-from">
                        {pct(trend.first.pct)} <small>{trend.first.year}</small>
                      </span>
                      <span aria-hidden="true"> → </span>
                      <span className="trend-to">
                        {pct(trend.last.pct)} <small>{trend.last.year}</small>
                      </span>
                    </span>
                  </div>
                ) : null
              )}
            </div>

            {shifts ? (
              (growing.length > 0 || shrinking.length > 0) && (
                <div className="theme-shifts">
                  <p className="theme-shifts-head">
                    {es ? 'Temas, peso en 2018–20 → 2024–26' : 'Topics, share in 2018–20 → 2024–26'}
                  </p>
                  <ul>
                    {[...growing, ...shrinking].map((x) => {
                      const delta = Math.round(x.after - x.before);
                      return (
                        <li key={x.pillar} className="theme-shift">
                          <span className="theme-shift-name">{PILLAR_LABELS[x.pillar][locale]}</span>
                          <span className="theme-shift-values num">
                            {pct(x.before)} → {pct(x.after)}
                          </span>
                          <span className={`theme-shift-delta num ${delta > 0 ? 'is-up' : 'is-down'}`}>
                            {delta > 0 ? '+' : '−'}
                            {Math.abs(delta)} {es ? 'pts' : 'pts'}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )
            ) : (
              <p className="pulse-subheading">
                {es
                  ? 'Hay pocos trabajos para comparar sus temas entre periodos.'
                  : 'Too few works to compare its topics across periods.'}
              </p>
            )}
          </div>
        )}

        {scopeEntry && (
          <div className="pulse-block pulse-yearly">
            <div className="pulse-block-head">
              <h3 className="pulse-heading">
                {scope.kind === 'all'
                  ? es
                    ? 'Trabajos por año'
                    : 'Works per year'
                  : es
                    ? `${scopeName}: trabajos por año`
                    : `${scopeName}: works per year`}
              </h3>
              <span className="pulse-chart-note">{es ? '* año en curso' : '* year in progress'}</span>
            </div>
            <YearlyBars entry={scopeEntry} locale={locale} selected={selectedMonth} onSelect={onSelectMonth} />
          </div>
        )}
      </div>

      <div className="pulse-papers-col">
        <div className="pulse-block-head">
          <h3 className="pulse-heading">
            {t.recentPapers}
            <span className="pulse-count num">{fmtNum(filteredPapers.length, locale)}</span>
          </h3>
        </div>
        <div className="pulse-scope-row">
          <div className="pulse-scope" role="group" aria-label={es ? 'Qué trabajos mostrar' : 'Which works to show'}>
            <button
              type="button"
              className={`denom-btn ${scope.kind === 'all' ? 'is-active' : ''}`}
              aria-pressed={scope.kind === 'all'}
              onClick={() => onScopeChange({ kind: 'all' })}
            >
              {es ? 'Todos los grupos' : 'All groups'}
            </button>
            <button
              type="button"
              className={`denom-btn ${scope.kind === 'group' ? 'is-active' : ''}`}
              aria-pressed={scope.kind === 'group'}
              onClick={() => onScopeChange({ kind: 'group' })}
              title={es ? 'Sigue al grupo elegido en la rueda' : 'Follows the group chosen on the dial'}
            >
              {es ? 'Solo ' : 'Only '}
              {groupMap.get(selectedGroupId)?.shortName ?? ''}
            </button>
            {scopedPlace && (
              <button
                type="button"
                className="denom-btn is-active"
                aria-pressed
                onClick={() => onScopeChange({ kind: 'all' })}
                title={es ? 'Quitar filtro de país' : 'Remove country filter'}
              >
                {es ? 'Sobre ' : 'On '}
                {placeName(scopedPlace, locale)} ×
              </button>
            )}
          </div>
          {selectedLabel && (
            <button type="button" className="btn-link-subtle" onClick={() => onSelectMonth('all')}>
              {es ? `${selectedLabel} · ver todo` : `${selectedLabel} · show all`}
            </button>
          )}
        </div>
        <p className="pulse-subheading pulse-list-note">
          {es
            ? 'Una selección: lo más reciente y lo más citado de cada grupo.'
            : 'A selection: each group’s most recent and most-cited works.'}
        </p>

        <div className="pulse-papers-scroll">
          {filteredPapers.length === 0 && (
            <p className="drawer-muted">
              {es
                ? `No hay trabajos en esta selección${scopedGroup ? ` de ${scopedGroup.shortName}` : ''}${selectedLabel ? ` en ${selectedLabel}` : ''}.`
                : `No works in this selection${scopedGroup ? ` from ${scopedGroup.shortName}` : ''}${selectedLabel ? ` in ${selectedLabel}` : ''}.`}
            </p>
          )}
          {filteredPapers.map((paper) => (
            <article key={paper.id} className="paper-row">
              <div className="paper-row-top">
                <span className="paper-date num">{paper.date}</span>
                <span className={`kind-badge is-${paper.kind}`}>{kindLabel(paper.kind)}</span>
                <button
                  type="button"
                  className="paper-group-link"
                  onClick={() => onSelectGroup(paper.groupId)}
                  title={es ? 'Seleccionar este grupo' : 'Select this group'}
                >
                  {paper.groupShortName}
                </button>
              </div>

              <h4 className="paper-title">
                {paperUrl(paper) ? (
                  <a href={paperUrl(paper)} target="_blank" rel="noopener noreferrer" className="paper-title-link">
                    {paper.title}
                    <span className="paper-title-arrow" aria-hidden="true"> ↗</span>
                  </a>
                ) : (
                  paper.title
                )}
              </h4>

              <div className="paper-row-foot">
                <span className="paper-venue">{paper.venue}</span>
                <div className="paper-badges">
                  {paper.kind === 'article' && paper.fwci > 0 && (
                    <span
                      className="metric-chip num"
                      title={es ? 'Citas frente a la media mundial de su campo' : 'Citations versus the world average for its field'}
                    >
                      {es ? 'citas ' : 'cited '}
                      {fmtRatio(paper.fwci, locale)}
                    </span>
                  )}
                  {paper.isOpenAccess && (
                    <span className="metric-chip is-oa" title={t.openAccess}>
                      {es ? 'abierto' : 'open'}
                    </span>
                  )}
                  {paper.hasCode && <span className="metric-chip is-code">{t.openCode}</span>}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
