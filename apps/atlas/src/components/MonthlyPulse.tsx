import React, { useMemo } from 'react';
import { COPY } from '../i18n/translations';
import type {
  Locale,
  MonthlyPulseData,
  PaperRecord,
  ResearchGroup,
  StudiedPlace
} from '../types/atlas';

interface MonthlyPulseProps {
  locale: Locale;
  pulse: MonthlyPulseData;
  groups: ResearchGroup[];
  places: StudiedPlace[];
  papers: PaperRecord[];
  selectedMonth: string | 'all';
  paperTypeFilter: 'all' | 'article' | 'preprint';
  selectedGroupId: string;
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
  onSelectMonth,
  onSelectGroup,
  onInspectPlace
}) => {
  const t = COPY[locale];
  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const placeMap = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const risingGroups = useMemo(
    () =>
      pulse.risingGroupIds
        .map((id) => groupMap.get(id))
        .filter((g): g is ResearchGroup => Boolean(g)),
    [pulse.risingGroupIds, groupMap]
  );

  const newlyStudied = useMemo(
    () =>
      pulse.newlyStudiedPlaceIds
        .map((id) => placeMap.get(id))
        .filter((p): p is StudiedPlace => Boolean(p)),
    [pulse.newlyStudiedPlaceIds, placeMap]
  );

  const filteredPapers = useMemo(() => {
    return papers.filter((p) => {
      if (selectedMonth !== 'all' && p.month !== selectedMonth) return false;
      if (paperTypeFilter !== 'all' && p.kind !== paperTypeFilter) return false;
      return true;
    });
  }, [papers, selectedMonth, paperTypeFilter]);

  const maxBucketTotal = useMemo(
    () => Math.max(1, ...pulse.series.map((b) => b.articles + b.preprints)),
    [pulse.series]
  );

  const chartW = 540;
  const chartH = 128;
  const padL = 28;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const colW = plotW / Math.max(1, pulse.series.length);

  return (
    <div className="pulse-stage">
      {/* Left half of pulse stage: volume curve + rising groups + newly studied places */}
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
            {/* Horizontal grid lines */}
            {[0, 0.5, 1].map((frac) => {
              const y = padT + plotH * (1 - frac);
              const val = Math.round(maxBucketTotal * frac);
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
                  <text
                    x={padL - 5}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="9.5"
                    fill="var(--ash)"
                    fontFamily="var(--font-sans)"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Stacked monthly bars */}
            {pulse.series.map((bucket, idx) => {
              const barW = Math.max(10, colW * 0.34);
              const x = padL + idx * colW + (colW - barW) * 0.5;
              const artH = (bucket.articles / maxBucketTotal) * plotH;
              const preH = (bucket.preprints / maxBucketTotal) * plotH;
              const yArt = padT + plotH - artH;
              const yPre = yArt - preH;
              const isSelected = selectedMonth === bucket.month;

              return (
                <g
                  key={bucket.month}
                  className="pulse-bar-group"
                  onClick={() =>
                    onSelectMonth(selectedMonth === bucket.month ? 'all' : bucket.month)
                  }
                >
                    <title>
                      {`${locale === 'es' ? bucket.labelEs : bucket.labelEn}: ${bucket.articles} ${t.articles.toLowerCase()} + ${bucket.preprints} ${t.preprints.toLowerCase()}`}
                    </title>
                  <rect
                    x={padL + idx * colW}
                    y={padT}
                    width={colW}
                    height={plotH + padB}
                    fill="transparent"
                  />
                  {isSelected && (
                    <line
                      x1={x}
                      x2={x + barW}
                      y1={padT + plotH + 3.5}
                      y2={padT + plotH + 3.5}
                      stroke="var(--uguisu)"
                      strokeWidth="1"
                    />
                  )}
                  <rect
                    x={x}
                    y={yArt}
                    width={barW}
                    height={artH}
                    fill="var(--graphite)"
                    fillOpacity={selectedMonth === 'all' || isSelected ? 0.78 : 0.22}
                  />
                  <rect
                    x={x}
                    y={yPre}
                    width={barW}
                    height={preH}
                    fill="var(--ash)"
                    fillOpacity={selectedMonth === 'all' || isSelected ? 0.55 : 0.2}
                  />
                  <text
                    x={x + barW * 0.5}
                    y={chartH - 6}
                    textAnchor="middle"
                    fontSize="9.5"
                    fill={isSelected ? 'var(--graphite)' : 'var(--ash)'}
                    fontWeight={isSelected ? 500 : 400}
                    fontFamily="var(--font-sans)"
                  >
                    {locale === 'es' ? bucket.labelEs : bucket.labelEn}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="pulse-chart-note">
            {locale === 'es'
              ? 'Nota: enero agrupa registros de OpenAlex indexados solo con año (01-01).'
              : 'Note: January includes OpenAlex records indexed with year-only dates (01-01).'}
          </p>
        </div>

        <div className="pulse-split-lists">
          {/* Rising groups */}
          <div className="pulse-block">
            <h3 className="pulse-heading">{t.risingThisMonth}</h3>
            <ul className="pulse-compact-list">
              {risingGroups.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    className={`pulse-row-btn ${selectedGroupId === g.id ? 'is-selected' : ''}`}
                    onClick={() => onSelectGroup(g.id)}
                  >
                    <span className="pulse-row-name">{g.shortName}</span>
                    <span className="pulse-row-meta num">
                      {g.monthlyPapers}/m
                    </span>
                    <span className="pulse-delta num">
                      {g.metrics.momentum3yPct >= 0 ? '+' : ''}
                      {Math.round(g.metrics.momentum3yPct)}%
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Newly studied places */}
          <div className="pulse-block">
            <h3 className="pulse-heading">{t.newPlacesThisMonth}</h3>
            <ul className="pulse-compact-list">
              {newlyStudied.map((place) => (
                <li key={place.id}>
                  <button
                    type="button"
                    className="pulse-row-btn"
                    onClick={() => onInspectPlace(place.id)}
                  >
                    <span className="pulse-row-name">
                      {locale === 'es' ? place.nameEs : place.name}
                    </span>
                    <span className="pulse-row-meta num">
                      {place.attentionPerPop.toFixed(2)}×
                    </span>
                    <span className="pulse-delta num">
                      {place.localSharePct.toFixed(0)}% {locale === 'es' ? 'local' : 'local'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Right half of pulse stage: filterable recent papers stream */}
      <div className="pulse-papers-col">
        <div className="pulse-block-head">
          <h3 className="pulse-heading">
            {t.recentPapers}
            <span className="pulse-count num">{filteredPapers.length}</span>
          </h3>
          {selectedMonth !== 'all' && (
            <button
              type="button"
              className="btn-link-subtle"
              onClick={() => onSelectMonth('all')}
            >
              {t.allTypes}
            </button>
          )}
        </div>

        <div className="pulse-papers-scroll">
          {filteredPapers.map((paper) => (
            <article key={paper.id} className="paper-row">
              <div className="paper-row-top">
                <span className={`kind-badge is-${paper.kind}`}>
                  {paper.kind === 'preprint' ? 'Preprint' : locale === 'es' ? 'Artículo' : 'Journal'}
                </span>
                <button
                  type="button"
                  className="paper-group-link"
                  onClick={() => onSelectGroup(paper.groupId)}
                >
                  {paper.groupShortName}
                </button>
                <span className="paper-date num">{paper.date}</span>
              </div>

              <h4 className="paper-title">{paper.title}</h4>

              <div className="paper-row-foot">
                <span className="paper-venue">{paper.venue}</span>
                <div className="paper-badges">
                  {paper.kind === 'article' && paper.fwci > 0 && (
                    <span className="metric-chip num">FWCI {paper.fwci.toFixed(2)}</span>
                  )}
                  {paper.isOpenAccess && <span className="metric-chip is-oa">OA</span>}
                  {paper.hasCode && <span className="metric-chip is-code">{t.openCode}</span>}
                  {paper.doi && (
                    <a
                      href={`https://doi.org/${paper.doi}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="doi-link num"
                    >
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
