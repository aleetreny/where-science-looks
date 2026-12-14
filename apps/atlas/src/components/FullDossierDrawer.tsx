import React, { useEffect, useMemo, useState } from 'react';
import { COPY, PILLAR_LABELS } from '../i18n/translations';
import type {
  AtlasViewMode,
  CollabEdge,
  GroupCriterionKey,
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
  paperUrl,
  placeName,
  placeStatus,
  placeSynthesis,
  recentSinceLabel,
  regionLabel,
  themeLabel
} from '../utils/narrative';
import type { PulseScope } from './MonthlyPulse';
import { GroupGauges, PlaceGauges } from './ProfileGauges';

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
  collabCountById: Map<string, number>;
  activeCriterion: GroupCriterionKey;
  recentSinceIso?: string;
  onClose: () => void;
  onSelectGroup: (id: string) => void;
  onInspectPlace: (id: string) => void;
  onOpenGlossary: () => void;
  onShowPapers: (scope: PulseScope) => void;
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
              fontFamily="var(--font-mono)"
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
              fontFamily="var(--font-mono)"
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
  collabCountById,
  activeCriterion,
  recentSinceIso,
  onClose,
  onSelectGroup,
  onInspectPlace,
  onOpenGlossary,
  onShowPapers
}) => {
  const t = COPY[locale];
  const es = locale === 'es';
  const showingPlace = mode === 'places';
  const [showAllPlaces, setShowAllPlaces] = useState(false);
  const [showAllPartners, setShowAllPartners] = useState(false);

  useEffect(() => {
    setShowAllPlaces(false);
    setShowAllPartners(false);
  }, [group?.id, place?.id, open]);

  const groupMap = useMemo(() => new Map(allGroups.map((g) => [g.id, g])), [allGroups]);
  const placeMap = useMemo(() => new Map(allPlaces.map((p) => [p.id, p])), [allPlaces]);

  const geo = useMemo(
    () => (group ? groupGeography(group.id, odFlows, group.domesticSharePct) : null),
    [group, odFlows]
  );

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
    if (!showingPlace && group) return papers.filter((p) => p.groupId === group.id);
    if (showingPlace && place) {
      const seen = new Set<string>();
      return papers.filter((p) => {
        if (!p.studiedPlaceIds.includes(place.id)) return false;
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });
    }
    return [];
  }, [showingPlace, group, place, papers]);

  if (!open) return null;

  const more = (n: number) => `+${n} ${es ? 'más' : 'more'}`;
  const less = es ? 'Ver menos' : 'Show less';

  const yearlyBlock = (data: YearlyPoint[]) =>
    data.length > 0 && (
      <section className="drawer-section">
        <div className="drawer-section-head">
          <h3>{t.yearlyTrajectory}</h3>
          <div className="pulse-chart-legend">
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--graphite)' }} />
              {t.articles}
            </span>
            {data.some((y) => y.preprints > 0) && (
              <span className="legend-item">
                <span className="legend-swatch is-dashed" />
                {t.articles} + {t.preprints}
              </span>
            )}
          </div>
        </div>
        <YearlySparkline data={data} locale={locale} />
      </section>
    );

  let kicker = '';
  let title = '';
  let subtitle = '';
  if (showingPlace && place) {
    const status = placeStatus(place, denominator, locale);
    kicker = status.label;
    title = placeName(place, locale);
    subtitle = [
      regionLabel(place.region, locale),
      es
        ? `${fmtNum(place.populationM, locale, place.populationM < 10 ? 1 : 0)} M hab.`
        : `${fmtNum(place.populationM, locale, place.populationM < 10 ? 1 : 0)} M people`,
      es
        ? `PIB ${fmtNum(place.gdpB, locale, place.gdpB < 10 ? 1 : 0)} mil M US$`
        : `GDP US$ ${fmtNum(place.gdpB, locale, place.gdpB < 10 ? 1 : 0)} bn`
    ].join(' · ');
  } else if (group) {
    kicker = PILLAR_LABELS[group.dominantPillar][locale];
    title = group.name;
    subtitle = [
      group.institution !== group.name ? group.institution : '',
      group.city,
      group.attribution === 'ROR'
        ? es
          ? 'institución verificada en ROR'
          : 'ROR-verified institution'
        : es
          ? 'atribuido por afiliación e investigadores principales'
          : 'attributed by affiliation and lead researchers'
    ]
      .filter(Boolean)
      .join(' · ');
  }

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="dossier-drawer"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title || t.fullDossier}
      >
        <header className="drawer-head">
          <div className="drawer-head-text">
            <p className="drawer-kicker">{kicker}</p>
            <h2 className="drawer-title">{title}</h2>
            <p className="drawer-subtitle">{subtitle}</p>
          </div>
          <button type="button" className="drawer-close" onClick={onClose} aria-label={t.close}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2L12 12M12 2L2 12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="drawer-scroll">
          {!showingPlace && group && geo && (
            <>
              <p className="drawer-summary">{groupSynthesis(group, geo, placeMap, atlasMedianFwci, locale)}</p>

              <dl className="figure-row">
                <div
                  className="figure-cell"
                  title={`${fmtNum(group.articlesCount, locale)} ${t.articles.toLowerCase()} + ${fmtNum(group.preprintsCount, locale)} ${t.preprints.toLowerCase()}`}
                >
                  <dd className="num">{fmtNum(group.articlesCount + group.preprintsCount, locale)}</dd>
                  <dt>{es ? 'trabajos 2018–26' : 'works 2018–26'}</dt>
                </div>
                <div className="figure-cell">
                  <dd className="num">{fmtNum(geo.countriesCount, locale)}</dd>
                  <dt>{es ? 'países estudiados' : 'countries studied'}</dt>
                </div>
                <div className="figure-cell">
                  <dd className="num">{fmtPct(geo.domesticSharePct, locale)}</dd>
                  <dt>{es ? 'sobre su propio país' : 'on its own country'}</dt>
                </div>
                <div className="figure-cell">
                  <dd className="num">{fmtNum(group.monthlyPapers, locale)}</dd>
                  <dt>{recentSinceLabel(locale, recentSinceIso)}</dt>
                </div>
              </dl>

              <section className="drawer-section">
                <h3>{es ? 'Cómo se compara' : 'How it compares'}</h3>
                <GroupGauges
                  group={group}
                  allGroups={allGroups}
                  collabCountById={collabCountById}
                  atlasMedianFwci={atlasMedianFwci}
                  activeCriterion={activeCriterion}
                  locale={locale}
                  onOpenGlossary={onOpenGlossary}
                />
              </section>

              <section className="drawer-section">
                <h3>
                  {t.studiedPlaces} <span className="drawer-h-count num">{geo.flows.length}</span>
                </h3>
                <div className="drawer-chip-list">
                  {(showAllPlaces ? geo.flows : geo.flows.slice(0, 12)).map((flow) => {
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
                  {geo.flows.length > 12 && (
                    <button type="button" className="btn-chip-expand num" onClick={() => setShowAllPlaces((v) => !v)}>
                      {showAllPlaces ? less : more(geo.flows.length - 12)}
                    </button>
                  )}
                  {geo.flows.length === 0 && (
                    <span className="drawer-muted">{es ? 'Sin lugares detectados' : 'No places detected'}</span>
                  )}
                </div>
              </section>

              {groupPartners.length > 0 && (
                <section className="drawer-section">
                  <h3>
                    {t.partnerLabs} <span className="drawer-h-count num">{groupPartners.length}</span>
                  </h3>
                  <div className="drawer-chip-list">
                    {(showAllPartners ? groupPartners : groupPartners.slice(0, 12)).map(({ partner, sharedPapers }) => (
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
                    ))}
                    {groupPartners.length > 12 && (
                      <button type="button" className="btn-chip-expand num" onClick={() => setShowAllPartners((v) => !v)}>
                        {showAllPartners ? less : more(groupPartners.length - 12)}
                      </button>
                    )}
                  </div>
                </section>
              )}

              <section className="drawer-section">
                <h3>{t.specializations}</h3>
                <table className="theme-table">
                  <thead>
                    <tr>
                      <th scope="col" />
                      <td className="theme-col-head">{es ? 'de sus trabajos' : 'of its works'}</td>
                      <td className="theme-col-head">{es ? 'frente a la media' : 'vs. average'}</td>
                    </tr>
                  </thead>
                  <tbody>
                    {group.themes.map((th) => (
                      <tr key={th.id}>
                        <th scope="row">{es ? th.labelEs : th.labelEn}</th>
                        <td className="num">{fmtPct(th.sharePct, locale)}</td>
                        <td className={`num theme-rca ${th.rca >= 1.5 ? 'is-specialty' : ''}`}>{fmtRatio(th.rca, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              {yearlyBlock(group.yearly)}
            </>
          )}

          {showingPlace && place && (
            <>
              <p className="drawer-summary">{placeSynthesis(place, denominator, locale)}</p>

              <dl className="figure-row">
                <div className="figure-cell">
                  <dd className="num">{fmtNum(place.papersStudied, locale)}</dd>
                  <dt>{es ? 'trabajos sobre el país' : 'works on the country'}</dt>
                </div>
                <div
                  className="figure-cell"
                  title={`${fmtNum(place.externalPapers, locale)} / ${fmtNum(place.papersStudied, locale)}`}
                >
                  <dd className="num">
                    {place.papersStudied > 0 ? fmtPct(Math.max(0, 100 - place.localSharePct), locale) : '—'}
                  </dd>
                  <dt>{es ? 'firmado desde fuera' : 'written from abroad'}</dt>
                </div>
                <div className="figure-cell">
                  <dd className="num">{fmtNum(place.activeGroupsCount, locale)}</dd>
                  <dt>{es ? `de ${allGroups.length} grupos lo estudian` : `of ${allGroups.length} groups study it`}</dt>
                </div>
              </dl>

              <section className="drawer-section">
                <h3>{es ? 'Atención que recibe' : 'Attention it gets'}</h3>
                <PlaceGauges place={place} denominator={denominator} locale={locale} onOpenGlossary={onOpenGlossary} />
              </section>

              <section className="drawer-section">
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
                    <button type="button" className="btn-chip-expand num" onClick={() => setShowAllPartners((v) => !v)}>
                      {showAllPartners ? less : more(placeFlows.length - 14)}
                    </button>
                  )}
                  {placeFlows.length === 0 && (
                    <span className="drawer-muted">{es ? 'Ningún grupo del atlas lo estudia' : 'No atlas group studies it'}</span>
                  )}
                </div>
              </section>

              {place.topThemes.length > 0 && (
                <section className="drawer-section">
                  <h3>{es ? 'Temas con los que se estudia' : 'Topics it is studied through'}</h3>
                  <p className="plain-list">{place.topThemes.map((th) => themeLabel(th, locale)).join(', ')}</p>
                </section>
              )}

              {yearlyBlock(place.yearly)}
            </>
          )}

          <section className="drawer-section">
            <div className="drawer-section-head">
              <h3>
                {t.recentPapers} <span className="drawer-h-count num">{relevantPapers.length}</span>
              </h3>
              {relevantPapers.length > 0 && (
                <button
                  type="button"
                  className="dossier-recent-link btn-link-subtle"
                  onClick={() => {
                    onShowPapers(
                      showingPlace && place ? { kind: 'place', placeId: place.id } : { kind: 'group', groupId: group?.id }
                    );
                    onClose();
                  }}
                >
                  {es ? 'Ver sus publicaciones →' : 'See publications →'}
                </button>
              )}
            </div>
            {relevantPapers.length === 0 ? (
              <p className="drawer-muted">
                {es
                  ? 'Ninguno de los trabajos seleccionados (los más recientes y más citados de cada grupo) trata este lugar.'
                  : 'None of the selected works (each group’s most recent and most cited) covers this place.'}
              </p>
            ) : (
              <div className="drawer-papers-list">
                {relevantPapers.slice(0, 12).map((paper) => (
                  <article key={paper.id} className="paper-row">
                    <div className="paper-row-top">
                      <span className="paper-date num">{paper.date}</span>
                      <span className={`kind-badge is-${paper.kind}`}>
                        {paper.kind === 'preprint' ? 'Preprint' : es ? 'Artículo' : 'Article'}
                      </span>
                      <span className="paper-authors">{paper.authorsLabel}</span>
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
            )}
          </section>
        </div>
      </aside>
    </div>
  );
};
