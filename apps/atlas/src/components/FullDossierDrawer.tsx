import React, { useEffect, useMemo, useState } from 'react';
import { COPY, PILLAR_COLORS, PILLAR_LABELS } from '../i18n/translations';
import type {
  AtlasViewMode,
  CollabEdge,
  Locale,
  OdFlow,
  PaperRecord,
  ResearchGroup,
  StudiedPlace,
  YearlyPoint
} from '../types/atlas';

interface FullDossierDrawerProps {
  open: boolean;
  mode: AtlasViewMode;
  locale: Locale;
  group: ResearchGroup | undefined;
  place: StudiedPlace | undefined;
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
              stroke="var(--rule)"
              strokeWidth="0.75"
              strokeDasharray={frac === 0 ? undefined : '2 3'}
            />
            <text
              x={padL - 5}
              y={y + 3}
              textAnchor="end"
              fontSize="9"
              fill="var(--ink-muted)"
              fontFamily="IBM Plex Mono, monospace"
            >
              {Math.round(maxTotal * frac)}
            </text>
          </g>
        );
      })}

      <path d={areaPath} fill="var(--cobalt)" fillOpacity="0.09" />
      {hasPreprints && (
        <polyline
          fill="none"
          stroke="var(--ochre)"
          strokeWidth="1.5"
          strokeDasharray="3 2"
          points={totalPoints}
        />
      )}
      <polyline fill="none" stroke="var(--cobalt)" strokeWidth="2" points={artPoints} />

      {data.map((d, i) => {
        const x = padL + i * stepX;
        const yArt = padT + plotH - (d.articles / maxTotal) * plotH;
        return (
          <g key={d.year}>
            <circle cx={x} cy={yArt} r="2.6" fill="var(--cobalt)" />
            <text
              x={x}
              y={height - 6}
              textAnchor="middle"
              fontSize="9"
              fill="var(--ink-muted)"
              fontFamily="IBM Plex Mono, monospace"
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
              {showingPlace && place
                ? locale === 'es'
                  ? place.nameEs
                  : place.name
                : group?.name}
            </h2>
            <p className="drawer-subtitle">
              {showingPlace && place
                ? `${place.region} / ${place.countryIso3}`
                : group
                  ? `${group.institution} / ${group.city}, ${group.country}`
                  : ''}
            </p>
          </div>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t.close}
          </button>
        </div>

        <div className="drawer-scroll">
          {!showingPlace && group && (
            <>
              <p className="drawer-summary">
                {locale === 'es' ? group.summaryEs : group.summaryEn}
              </p>

              {group.yearly.length > 0 && (
                <div className="drawer-section">
                  <div className="drawer-section-head">
                    <h3>{t.yearlyTrajectory}</h3>
                    <div className="pulse-chart-legend">
                      <span className="legend-item">
                        <span className="legend-swatch" style={{ background: 'var(--cobalt)' }} />
                        {t.articles}
                      </span>
                      {group.yearly.some((y) => y.preprints > 0) && (
                        <span className="legend-item">
                          <span className="legend-swatch" style={{ background: 'var(--ochre)' }} />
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
                  {t.studiedPlaces} ({groupFlows.length})
                </h3>
                <div className="drawer-chip-list">
                  {(showAllPlaces ? groupFlows : groupFlows.slice(0, 12)).map((flow) => {
                    const target = placeMap.get(flow.placeId);
                    if (!target) return null;
                    return (
                      <button
                        key={flow.id}
                        type="button"
                        className={`flow-chip ${flow.isLocal ? 'is-local' : 'is-external'}`}
                        onClick={() => {
                          onInspectPlace(target.id);
                          onClose();
                        }}
                      >
                        <span>{locale === 'es' ? target.nameEs : target.name}</span>
                        <span className="mono-tabular">{flow.papers}</span>
                      </button>
                    );
                  })}
                  {groupFlows.length > 12 && (
                    <button
                      type="button"
                      className="btn-chip-expand mono-tabular"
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
                  {t.partnerLabs} ({groupPartners.length})
                </h3>
                <div className="drawer-chip-list">
                  {(showAllPartners ? groupPartners : groupPartners.slice(0, 12)).map(
                    ({ partner, sharedPapers }) => (
                      <button
                        key={partner.id}
                        type="button"
                        className="partner-chip"
                        onClick={() => onSelectGroup(partner.id)}
                      >
                        <span
                          className="theme-chip-dot"
                          style={{ backgroundColor: PILLAR_COLORS[partner.dominantPillar] }}
                        />
                        <span>{partner.shortName}</span>
                        <span className="mono-tabular">{sharedPapers}</span>
                      </button>
                    )
                  )}
                  {groupPartners.length > 12 && (
                    <button
                      type="button"
                      className="btn-chip-expand mono-tabular"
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
                  {t.specializations} ({PILLAR_LABELS[group.dominantPillar][locale]})
                </h3>
                <div className="theme-chips">
                  {group.themes.map((th) => (
                    <span key={th.id} className="theme-chip">
                      <span
                        className="theme-chip-dot"
                        style={{ backgroundColor: PILLAR_COLORS[th.pillar] }}
                      />
                      <span>{locale === 'es' ? th.labelEs : th.labelEn}</span>
                      <span className="mono-tabular theme-chip-share">{th.sharePct}%</span>
                      <span className="rca-tag mono-tabular">RCA {th.rca.toFixed(1)}</span>
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}

          {showingPlace && place && (
            <>
              <dl className="audit-grid drawer-place-kpis">
                <div className="audit-cell">
                  <dt>{t.attentionVsPop}</dt>
                  <dd className="mono-tabular">{place.attentionPerPop.toFixed(2)}×</dd>
                </div>
                <div className="audit-cell">
                  <dt>{t.attentionVsGdp}</dt>
                  <dd className="mono-tabular">{place.attentionPerGdp.toFixed(2)}×</dd>
                </div>
                <div className="audit-cell">
                  <dt>{t.localAuthorship}</dt>
                  <dd className="mono-tabular">{place.localSharePct.toFixed(1)}%</dd>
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
                  <div className="theme-chips">
                    {place.topThemes.map((label) => (
                      <span key={label} className="theme-chip">
                        <span>{label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="drawer-section">
                <h3>
                  {t.studyingGroups} ({placeFlows.length})
                </h3>
                <div className="drawer-chip-list">
                  {(showAllPartners ? placeFlows : placeFlows.slice(0, 14)).map((flow) => {
                    const lab = groupMap.get(flow.groupId);
                    if (!lab) return null;
                    return (
                      <button
                        key={flow.id}
                        type="button"
                        className={`flow-chip ${flow.isLocal ? 'is-local' : 'is-external'}`}
                        onClick={() => {
                          onSelectGroup(lab.id);
                          onClose();
                        }}
                      >
                        <span>{lab.shortName}</span>
                        <span className="mono-tabular">{flow.papers}</span>
                      </button>
                    );
                  })}
                  {placeFlows.length > 14 && (
                    <button
                      type="button"
                      className="btn-chip-expand mono-tabular"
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
              {t.recentPapers} ({relevantPapers.length})
            </h3>
            {relevantPapers.length === 0 ? (
              <p className="drawer-muted">
                {locale === 'es'
                  ? 'Sin publicaciones recientes indexadas en la ventana actual.'
                  : 'No recent papers indexed in the current monthly window.'}
              </p>
            ) : (
              <div className="drawer-papers-list">
                {relevantPapers.map((paper) => (
                  <article key={paper.id} className="paper-row">
                    <div className="paper-row-top">
                      <span className={`kind-badge is-${paper.kind}`}>
                        {paper.kind === 'preprint'
                          ? 'Preprint'
                          : locale === 'es'
                            ? 'Artículo'
                            : 'Journal'}
                      </span>
                      <span className="paper-authors">{paper.authorsLabel}</span>
                      <span className="paper-date mono-tabular">{paper.date}</span>
                    </div>
                    <h4 className="paper-title">{paper.title}</h4>
                    <div className="paper-row-foot">
                      <span className="paper-venue">{paper.venue}</span>
                      <div className="paper-badges">
                        {paper.kind === 'article' && paper.fwci > 0 && (
                          <span className="metric-chip mono-tabular">
                            FWCI {paper.fwci.toFixed(2)}
                          </span>
                        )}
                        {paper.isOpenAccess && <span className="metric-chip is-oa">OA</span>}
                        {paper.hasCode && (
                          <span className="metric-chip is-code">{t.openCode}</span>
                        )}
                        {paper.doi && (
                          <a
                            href={`https://doi.org/${paper.doi}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="doi-link mono-tabular"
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
