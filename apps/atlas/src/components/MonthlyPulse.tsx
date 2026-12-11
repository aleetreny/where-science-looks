import React, { useMemo } from 'react';
import { COPY } from '../i18n/translations';
import type {
  Locale,
  MonthlyPulseData,
  PaperRecord,
  ResearchGroup,
  StudiedPlace
} from '../types/atlas';
import { fmtNum, fmtRatio, fmtSigned, placeName } from '../utils/narrative';

/** Which works the list shows: all, the group on the dial, or one country. */
export type PulseScope =
  | { kind: 'all' }
  | { kind: 'group'; groupId?: string }
  | { kind: 'place'; placeId: string };

interface MonthlyPulseProps {
  locale: Locale;
  pulse: MonthlyPulseData;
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
  onInspectPlace: (placeId: string) => void;
}

export const MonthlyPulse: React.FC<MonthlyPulseProps> = ({
  locale,
  pulse,
  groups,
  places,
  papers,
  selectedMonth,
  paperTypeFilter,
  selectedGroupId,
  scope,
  onScopeChange,
  onSelectMonth,
  onSelectGroup,
  onInspectPlace
}) => {
  const t = COPY[locale];
  const es = locale === 'es';
  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const placeMap = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const risingGroups = useMemo(
    () =>
      pulse.risingGroupIds
        .map((id) => groupMap.get(id))
        .filter((g): g is ResearchGroup => Boolean(g)),
    [pulse.risingGroupIds, groupMap]
  );

  const overlooked = useMemo(
    () =>
      pulse.newlyStudiedPlaceIds
        .map((id) => placeMap.get(id))
        .filter((p): p is StudiedPlace => Boolean(p)),
    [pulse.newlyStudiedPlaceIds, placeMap]
  );

  const scopedGroup = scope.kind === 'group' ? groupMap.get(selectedGroupId) : undefined;
  const scopedPlace = scope.kind === 'place' ? placeMap.get(scope.placeId) : undefined;

  const filteredPapers = useMemo(() => {
    return papers.filter((p) => {
      if (selectedMonth !== 'all' && p.month !== selectedMonth) return false;
      if (paperTypeFilter !== 'all' && p.kind !== paperTypeFilter) return false;
      if (scope.kind === 'group' && p.groupId !== selectedGroupId) return false;
      if (scope.kind === 'place' && !p.studiedPlaceIds.includes(scope.placeId)) return false;
      return true;
    });
  }, [papers, selectedMonth, paperTypeFilter, scope, selectedGroupId]);

  const maxBucketTotal = useMemo(
    () => Math.max(1, ...pulse.series.map((b) => b.articles + b.preprints)),
    [pulse.series]
  );

  const selectedBucket = pulse.series.find((b) => b.month === selectedMonth);

  const chartW = 540;
  const chartH = 128;
  const padL = 34;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const colW = plotW / Math.max(1, pulse.series.length);

  const kindLabel = (kind: PaperRecord['kind']) =>
    kind === 'preprint' ? 'Preprint' : es ? 'Artículo' : 'Article';

  return (
    <div className="pulse-stage">
      <div className="pulse-overview-col">
        <div className="pulse-block">
          <div className="pulse-block-head">
            <h3 className="pulse-heading">{t.monthlyVolume}</h3>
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
            aria-label={t.monthlyVolume}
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
                  <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9.5" fill="var(--ash)" fontFamily="var(--font-sans)">
                    {fmtNum(Math.round(maxBucketTotal * frac), locale)}
                  </text>
                </g>
              );
            })}

            {pulse.series.map((bucket, idx) => {
              const barW = Math.max(10, colW * 0.34);
              const x = padL + idx * colW + (colW - barW) * 0.5;
              const artH = (bucket.articles / maxBucketTotal) * plotH;
              const preH = (bucket.preprints / maxBucketTotal) * plotH;
              const yArt = padT + plotH - artH;
              const yPre = yArt - preH;
              const isSelected = selectedMonth === bucket.month;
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
                  <rect x={x} y={yArt} width={barW} height={artH} fill="var(--graphite)" fillOpacity={selectedMonth === 'all' || isSelected ? 0.78 : 0.22} />
                  <rect x={x} y={yPre} width={barW} height={preH} fill="var(--ash)" fillOpacity={selectedMonth === 'all' || isSelected ? 0.55 : 0.2} />
                  <text
                    x={x + barW * 0.5}
                    y={chartH - 6}
                    textAnchor="middle"
                    fontSize="9.5"
                    fill={isSelected ? 'var(--graphite)' : 'var(--ash)'}
                    fontWeight={isSelected ? 500 : 400}
                    fontFamily="var(--font-sans)"
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="pulse-chart-note">
            {es
              ? 'Todo el corpus. El pico de enero incluye trabajos fechados solo con el año; el último mes aún está en curso.'
              : 'Whole corpus. The January peak includes works dated by year only; the last month is still in progress.'}
          </p>
        </div>

        <div className="pulse-split-lists">
          <div className="pulse-block">
            <h3 className="pulse-heading">{t.risingThisMonth}</h3>
            <p className="pulse-subheading">
              {es ? 'Cambio anual de producción, 2024–26 frente a 2021–23' : 'Yearly change in output, 2024–26 vs. 2021–23'}
            </p>
            <ul className="pulse-compact-list">
              {risingGroups.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    className={`pulse-row-btn ${selectedGroupId === g.id ? 'is-selected' : ''}`}
                    onClick={() => onSelectGroup(g.id)}
                    title={es ? 'Clic para seleccionar el grupo' : 'Click to select the group'}
                  >
                    <span className="pulse-row-name">{g.shortName}</span>
                    <span className="pulse-delta num">
                      {fmtSigned(g.metrics.momentum3yPct, locale)}%{es ? '/año' : '/yr'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="pulse-block">
            <h3 className="pulse-heading">{t.newPlacesThisMonth}</h3>
            <p className="pulse-subheading">
              {es ? 'Población ≥ 10 M; atención frente a la que les correspondería' : 'Population ≥ 10 M; attention vs. their fair share'}
            </p>
            <ul className="pulse-compact-list">
              {overlooked.map((place) => (
                <li key={place.id}>
                  <button
                    type="button"
                    className="pulse-row-btn"
                    onClick={() => onInspectPlace(place.id)}
                    title={es ? 'Clic para ver el país en Lugares' : 'Click to open the country in Places'}
                  >
                    <span className="pulse-row-name">{placeName(place, locale)}</span>
                    <span className="pulse-row-meta num">
                      {fmtNum(place.papersStudied, locale)} {es ? 'trab.' : 'works'}
                    </span>
                    <span className="pulse-delta num is-flagged">{fmtRatio(place.attentionPerPop, locale)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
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
          {selectedBucket && (
            <button type="button" className="btn-link-subtle" onClick={() => onSelectMonth('all')}>
              {es ? `${selectedBucket.labelEs} · ver todos los meses` : `${selectedBucket.labelEn} · show all months`}
            </button>
          )}
        </div>
        <p className="pulse-subheading pulse-list-note">
          {es
            ? 'Selección: los trabajos más recientes y los más citados de cada grupo, no todo lo publicado.'
            : 'A selection: each group’s most recent and most-cited works, not everything published.'}
        </p>

        <div className="pulse-papers-scroll">
          {filteredPapers.length === 0 && (
            <p className="drawer-muted">
              {es
                ? `No hay trabajos en esta selección${scopedGroup ? ` de ${scopedGroup.shortName}` : ''}${selectedBucket ? ` en ${selectedBucket.labelEs}` : ''}.`
                : `No works in this selection${scopedGroup ? ` from ${scopedGroup.shortName}` : ''}${selectedBucket ? ` in ${selectedBucket.labelEn}` : ''}.`}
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

              <h4 className="paper-title">{paper.title}</h4>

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
                  {paper.doi && (
                    <a href={`https://doi.org/${paper.doi}`} target="_blank" rel="noopener noreferrer" className="doi-link num">
                      {t.openDoi}
                    </a>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
