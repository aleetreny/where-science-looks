import React, { useEffect, useMemo, useState } from 'react';
import { COPY, PILLAR_LABELS } from '../i18n/translations';
import type {
  AtlasViewMode,
  CollabEdge,
  Locale,
  OdFlow,
  PaperRecord,
  PlaceDenominator,
  ResearchGroup,
  StudiedPlace,
  YearlyPoint
} from '../types/atlas';
import {
  fmtNum,
  fmtPct,
  fmtRatio,
  groupGeography,
  groupSynthesis,
  placeName,
  placeSynthesis,
  regionLabel,
  themeLabel
} from '../utils/narrative';

interface FullDossierDrawerProps {
  open: boolean;
  mode: AtlasViewMode;
  locale: Locale;
  group: ResearchGroup | undefined;
  place: StudiedPlace | undefined;
  denominator: PlaceDenominator;
  atlasMedianFwci: number;
  allGroups: ResearchGroup[];
  allPlaces: StudiedPlace[];
  odFlows: OdFlow[];
  collabEdges: CollabEdge[];
  papers: PaperRecord[];
  onClose: () => void;
  onSelectGroup: (id: string) => void;
  onInspectPlace: (id: string) => void;
}

const YearlySparkline: React.FC<{ data: YearlyPoint[]; locale: Locale }> = ({ data, locale }) => {
  if (data.length === 0) return null;
  const width = 460;
  const height = 112;
  const padL = 26;
  const padR = 10;
  const padT = 10;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const hasPreprints = data.some((d) => d.preprints > 0);
  const maxTotal = Math.max(1, ...data.map((d) => d.articles + d.preprints));
  const stepX = plotW / Math.max(1, data.length - 1);

  const artPoints = data
    .map((d, i) => {
      const x = padL + i * stepX;
      const y = padT + plotH - (d.articles / maxTotal) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const totalPoints = data
    .map((d, i) => {
      const x = padL + i * stepX;
      const y = padT + plotH - ((d.articles + d.preprints) / maxTotal) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const areaPath = `M${padL},${padT + plotH} ${data
    .map((d, i) => {
      const x = padL + i * stepX;
      const y = padT + plotH - ((d.articles + d.preprints) / maxTotal) * plotH;
      return `L${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ')} L${padL + (data.length - 1) * stepX},${padT + plotH} Z`;

  return (
    <svg
      className="sparkline-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={locale === 'es' ? 'Serie anual 2018-2026' : 'Yearly series 2018-2026'}
    >
      {[0, 0.5, 1].map((frac) => {
        const y = padT + plotH * (1 - frac);
        return (
          <g key={frac}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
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
              {Math.round(maxTotal * frac)}
            </text>
          </g>
        );
      })}

      <path d={areaPath} fill="var(--graphite)" fillOpacity="0.05" />
      {hasPreprints && (
        <polyline
          fill="none"
          stroke="var(--ash)"
          strokeWidth="0.9"
          strokeDasharray="3 2.5"
          points={totalPoints}
        />
      )}
      <polyline fill="none" stroke="var(--graphite)" strokeWidth="1.1" points={artPoints} />

      {data.map((d, i) => {
        const x = padL + i * stepX;
        const yArt = padT + plotH - (d.articles / maxTotal) * plotH;
        return (
          <g key={d.year}>
            <circle cx={x} cy={yArt} r="1.9" fill="var(--ground)" stroke="var(--graphite)" strokeWidth="0.9" />
            <text
              x={x}
              y={height - 6}
              textAnchor="middle"
              fontSize="9.5"
              fill="var(--ash)"
              fontFamily="var(--font-sans)"
            >
              {d.year}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const FullDossierDrawer: React.FC<FullDossierDrawerProps> = ({
  open,
  mode,
  locale,
  group,
  place,
  denominator,
  atlasMedianFwci,
  allGroups,
  allPlaces,
  odFlows,
  collabEdges,
  papers,
  onClose,
  onSelectGroup,
  onInspectPlace
}) => {
  const t = COPY[locale];
  const showingPlace = mode === 'places';
  const [showAllPlaces, setShowAllPlaces] = useState(false);
  const [showAllPartners, setShowAllPartners] = useState(false);

  useEffect(() => {
    setShowAllPlaces(false);
    setShowAllPartners(false);
  }, [group?.id, place?.id, open]);

  const groupMap = useMemo(() => new Map(allGroups.map((g) => [g.id, g])), [allGroups]);
  const placeMap = useMemo(() => new Map(allPlaces.map((p) => [p.id, p])), [allPlaces]);

  const groupFlows = useMemo(() => {
    if (!group) return [];
    return odFlows
      .filter((f) => f.groupId === group.id)
      .sort((a, b) => b.papers - a.papers);
  }, [group, odFlows]);

  const groupPartners = useMemo(() => {
    if (!group) return [];
    return collabEdges
      .filter((e) => e.sourceGroupId === group.id || e.targetGroupId === group.id)
      .map((e) => ({
        partner: groupMap.get(e.sourceGroupId === group.id ? e.targetGroupId : e.sourceGroupId),
        sharedPapers: e.sharedPapers
      }))
      .filter((x): x is { partner: ResearchGroup; sharedPapers: number } => Boolean(x.partner))
      .sort((a, b) => b.sharedPapers - a.sharedPapers);
  }, [group, collabEdges, groupMap]);

  const placeFlows = useMemo(() => {
    if (!place) return [];
    return odFlows
      .filter((f) => f.placeId === place.id || f.placeIso3 === place.countryIso3)
      .sort((a, b) => b.papers - a.papers);
  }, [place, odFlows]);

  const relevantPapers = useMemo(() => {
    if (!showingPlace && group) {
      return papers.filter((p) => p.groupId === group.id);
    }
    if (showingPlace && place) {
      return papers.filter((p) => p.studiedPlaceIds.includes(place.id));
    }
    return [];
  }, [showingPlace, group, place, papers]);

  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="dossier-drawer"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t.fullDossier}
      >
        <div className="drawer-head">
          <div>
            <h2 className="drawer-title">
              {showingPlace && place ? placeName(place, locale) : group?.name}
            </h2>
            <p className="drawer-subtitle">
              {showingPlace && place
                ? regionLabel(place.region, locale)
                : group
                  ? [
                      group.institution !== group.name ? group.institution : '',
                      group.city,
                      group.attribution === 'ROR'
                        ? locale === 'es'
                          ? 'institución verificada en ROR'
                          : 'ROR-verified institution'
                        : locale === 'es'
                          ? 'atribuido por afiliación e investigadores principales'
                          : 'attributed by affiliation and lead researchers'
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : ''}
            </p>
          </div>
          <button type="button" className="btn-text drawer-close" onClick={onClose}>
            {t.close}
          </button>
        </div>

        <div className="drawer-scroll">
          {!showingPlace && group && (
            <>
              <p className="drawer-summary">
                {groupSynthesis(group, groupGeography(group.id, odFlows), placeMap, atlasMedianFwci, locale)}
              </p>
              <dl className="audit-grid drawer-place-kpis">
                <div className="audit-cell">
                  <dt>{t.articles}</dt>
                  <dd className="num">{fmtNum(group.articlesCount, locale)}</dd>
                </div>
                <div className="audit-cell">
                  <dt>{t.preprints}</dt>
                  <dd className="num">{fmtNum(group.preprintsCount, locale)}</dd>
                </div>
                <div className="audit-cell">
                  <dt>{locale === 'es' ? 'Estudian su propio país' : 'Study their own country'}</dt>
                  <dd className="num">{fmtPct(groupGeography(group.id, odFlows).domesticSharePct, locale)}</dd>
                </div>
              </dl>

              {group.yearly.length > 0 && (
                <div className="drawer-section">
                  <div className="drawer-section-head">
                    <h3>{t.yearlyTrajectory}</h3>
                    <div className="pulse-chart-legend">
                      <span className="legend-item">
                        <span className="legend-swatch" style={{ background: 'var(--graphite)' }} />
                        {t.articles}
                      </span>
                      {group.yearly.some((y) => y.preprints > 0) && (
                        <span className="legend-item">
                          <span className="legend-swatch" style={{ background: 'var(--ash)' }} />
                          {t.articles} + {t.preprints}
                        </span>
                      )}
                    </div>
                  </div>
                  <YearlySparkline data={group.yearly} locale={locale} />
                </div>
              )}

              <div className="drawer-section">
                <h3>
                  {t.studiedPlaces} <span className="drawer-h-count num">{groupFlows.length}</span>
                </h3>
                <div className="drawer-chip-list">
                  {(showAllPlaces ? groupFlows : groupFlows.slice(0, 12)).map((flow) => {
                    const target = placeMap.get(flow.placeId);
                    if (!target) return null;
                    return (
                      <button
                        key={flow.id}
                        type="button"
                        className={`flow-link ${flow.isLocal ? 'is-local' : 'is-external'}`}
                        title={flow.isLocal ? t.localStudy : t.externalStudy}
                        onClick={() => {
                          onInspectPlace(target.id);
                          onClose();
                        }}
                      >
                        <span className="flow-link-name">{placeName(target, locale)}</span>
                        <span className="num flow-link-count">{fmtNum(flow.papers, locale)}</span>
                      </button>
                    );
                  })}
                  {groupFlows.length > 12 && (
                    <button
                      type="button"
                      className="btn-chip-expand num"
                      onClick={() => setShowAllPlaces((v) => !v)}
                    >
                      {showAllPlaces
                        ? locale === 'es'
                          ? 'Ver menos'
                          : 'Show less'
                        : `+${groupFlows.length - 12} ${locale === 'es' ? 'más' : 'more'}`}
                    </button>
                  )}
                </div>
              </div>

              <div className="drawer-section">
                <h3>
                  {t.partnerLabs} <span className="drawer-h-count num">{groupPartners.length}</span>
                </h3>
                <div className="drawer-chip-list">
                  {(showAllPartners ? groupPartners : groupPartners.slice(0, 12)).map(
                    ({ partner, sharedPapers }) => (
                      <button
                        key={partner.id}
                        type="button"
                        className="flow-link is-partner"
                        onClick={() => {
                          onSelectGroup(partner.id);
                          onClose();
                        }}
                      >
                        <span className="flow-link-name">{partner.shortName}</span>
                        <span className="num flow-link-count">{sharedPapers}</span>
                      </button>
                    )
                  )}
                  {groupPartners.length > 12 && (
                    <button
                      type="button"
                      className="btn-chip-expand num"
                      onClick={() => setShowAllPartners((v) => !v)}
                    >
                      {showAllPartners
                        ? locale === 'es'
                          ? 'Ver menos'
                          : 'Show less'
                        : `+${groupPartners.length - 12} ${locale === 'es' ? 'más' : 'more'}`}
                    </button>
                  )}
                </div>
              </div>

              <div className="drawer-section">
                <h3>
                  {t.specializations}
                  <em className="drawer-h-aside">{PILLAR_LABELS[group.dominantPillar][locale]}</em>
                </h3>
                <table className="theme-table">
                  <thead>
                    <tr>
                      <th scope="col" />
                      <td className="theme-col-head">{locale === 'es' ? 'de sus trabajos' : 'of its works'}</td>
                      <td className="theme-col-head">{locale === 'es' ? 'frente a la media' : 'vs. atlas average'}</td>
                    </tr>
                  </thead>
                  <tbody>
                    {group.themes.map((th) => (
                      <tr key={th.id}>
                        <th scope="row">{locale === 'es' ? th.labelEs : th.labelEn}</th>
                        <td className="num">{fmtPct(th.sharePct, locale)}</td>
                        <td className={`num theme-rca ${th.rca >= 1.5 ? 'is-specialty' : ''}`}>
                          {fmtRatio(th.rca, locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {showingPlace && place && (
            <>
              <p className="drawer-summary">{placeSynthesis(place, denominator, locale)}</p>
              <dl className="audit-grid drawer-place-kpis">
                <div className="audit-cell">
                  <dt>{t.attentionVsPop}</dt>
                  <dd className="num">{place.papersStudied > 0 ? fmtRatio(place.attentionPerPop, locale) : '—'}</dd>
                </div>
                <div className="audit-cell">
                  <dt>{t.attentionVsGdp}</dt>
                  <dd className="num">{place.papersStudied > 0 ? fmtRatio(place.attentionPerGdp, locale) : '—'}</dd>
                </div>
                <div className="audit-cell">
                  <dt>{t.localAuthorship}</dt>
                  <dd className="num">{place.papersStudied > 0 ? fmtPct(place.localSharePct, locale) : '—'}</dd>
                </div>
              </dl>

              {place.yearly.length > 0 && (
                <div className="drawer-section">
                  <h3>{t.yearlyTrajectory}</h3>
                  <YearlySparkline data={place.yearly} locale={locale} />
                </div>
              )}

              {place.topThemes.length > 0 && (
                <div className="drawer-section">
                  <h3>{t.specializations}</h3>
                  <p className="plain-list">{place.topThemes.map((th) => themeLabel(th, locale)).join(', ')}</p>
                </div>
              )}

              <div className="drawer-section">
                <h3>
                  {t.studyingGroups} <span className="drawer-h-count num">{placeFlows.length}</span>
                </h3>
                <div className="drawer-chip-list">
                  {(showAllPartners ? placeFlows : placeFlows.slice(0, 14)).map((flow) => {
                    const lab = groupMap.get(flow.groupId);
                    if (!lab) return null;
                    return (
                      <button
                        key={flow.id}
                        type="button"
                        className={`flow-link ${flow.isLocal ? 'is-local' : 'is-external'}`}
                        title={flow.isLocal ? t.localStudy : t.externalStudy}
                        onClick={() => {
                          onSelectGroup(lab.id);
                          onClose();
                        }}
                      >
                        <span className="flow-link-name">{lab.shortName}</span>
                        <span className="num flow-link-count">{fmtNum(flow.papers, locale)}</span>
                      </button>
                    );
                  })}
                  {placeFlows.length > 14 && (
                    <button
                      type="button"
                      className="btn-chip-expand num"
                      onClick={() => setShowAllPartners((v) => !v)}
                    >
                      {showAllPartners
                        ? locale === 'es'
                          ? 'Ver menos'
                          : 'Show less'
                        : `+${placeFlows.length - 14} ${locale === 'es' ? 'más' : 'more'}`}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Recent papers section */}
          <div className="drawer-section">
            <h3>
              {t.recentPapers} <span className="drawer-h-count num">{relevantPapers.length}</span>
            </h3>
            {relevantPapers.length === 0 ? (
              <p className="drawer-muted">
                {locale === 'es'
                  ? 'Ninguno de los trabajos seleccionados (los más recientes y más citados de cada grupo) trata este lugar.'
                  : 'None of the selected works (each group’s most recent and most cited) covers this place.'}
              </p>
            ) : (
              <div className="drawer-papers-list">
                {relevantPapers.map((paper) => (
                  <article key={paper.id} className="paper-row">
                    <div className="paper-row-top">
                      <span className="paper-date num">{paper.date}</span>
                      <span className={`kind-badge is-${paper.kind}`}>
                        {paper.kind === 'preprint' ? 'Preprint' : locale === 'es' ? 'Artículo' : 'Article'}
                      </span>
                      <span className="paper-authors">{paper.authorsLabel}</span>
                    </div>
                    <h4 className="paper-title">{paper.title}</h4>
                    <div className="paper-row-foot">
                      <span className="paper-venue">{paper.venue}</span>
                      <div className="paper-badges">
                        {paper.kind === 'article' && paper.fwci > 0 && (
                          <span
                            className="metric-chip num"
                            title={locale === 'es' ? 'Citas frente a la media mundial de su campo' : 'Citations versus the world average for its field'}
                          >
                            {locale === 'es' ? 'citas ' : 'cited '}
                            {fmtRatio(paper.fwci, locale)}
                          </span>
                        )}
                        {paper.isOpenAccess && (
                          <span className="metric-chip is-oa" title={t.openAccess}>
                            {locale === 'es' ? 'abierto' : 'open'}
                          </span>
                        )}
                        {paper.hasCode && (
                          <span className="metric-chip is-code">{t.openCode}</span>
                        )}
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
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
