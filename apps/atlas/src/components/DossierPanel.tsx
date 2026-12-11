import React, { useMemo } from 'react';
import { COPY, GROUP_CRITERIA_LABELS, PILLAR_COLORS, PILLAR_LABELS } from '../i18n/translations';
import type {
  AtlasViewMode,
  GroupCriterionKey,
  Locale,
  OdFlow,
  ResearchGroup,
  StudiedPlace
} from '../types/atlas';

interface DossierPanelProps {
  mode: AtlasViewMode;
  locale: Locale;
  group: ResearchGroup | undefined;
  place: StudiedPlace | undefined;
  activeCriterion: GroupCriterionKey;
  allGroups: ResearchGroup[];
  allPlaces: StudiedPlace[];
  odFlows: OdFlow[];
  onOpenDrawer: () => void;
  onSelectGroup: (id: string) => void;
  onInspectPlace: (id: string) => void;
}

interface CriterionBarRow {
  key: string;
  label: string;
  valueText: string;
  percentile: number;
  barPct: number;
  highlight?: boolean;
  tone?: 'cobalt' | 'verdigris' | 'vermilion' | 'ochre';
}

export const DossierPanel: React.FC<DossierPanelProps> = ({
  mode,
  locale,
  group,
  place,
  activeCriterion,
  allGroups,
  allPlaces,
  odFlows,
  onOpenDrawer,
  onSelectGroup,
  onInspectPlace
}) => {
  const t = COPY[locale];
  const showingPlace = mode === 'places';

  const groupMap = useMemo(() => new Map(allGroups.map((g) => [g.id, g])), [allGroups]);
  const placeMap = useMemo(() => new Map(allPlaces.map((p) => [p.id, p])), [allPlaces]);

  // Corpus-calibrated maxima so every metric bar scales honestly to the real dataset
  const groupMax = useMemo(() => {
    const maxOf = (fn: (g: ResearchGroup) => number, floor: number) =>
      Math.max(floor, ...allGroups.map(fn));
    const minMom = Math.min(-10, ...allGroups.map((g) => g.metrics.momentum3yPct));
    const maxMom = Math.max(40, ...allGroups.map((g) => g.metrics.momentum3yPct));
    return {
      fwci: maxOf((g) => g.metrics.fwci, 3.0),
      top10: maxOf((g) => g.metrics.top10Pct, 30),
      minMom,
      maxMom,
      geoBreadth: maxOf((g) => g.metrics.geoBreadth, 20),
      perAuthor: maxOf((g) => g.metrics.perAuthor, 5),
      collabRate: maxOf((g) => g.metrics.collabRatePct, 50)
    };
  }, [allGroups]);

  const placeMaxGroups = useMemo(
    () => Math.max(10, ...allPlaces.map((p) => p.activeGroupsCount)),
    [allPlaces]
  );

  const topGroupFlows = useMemo(() => {
    if (!group) return [];
    return odFlows
      .filter((f) => f.groupId === group.id)
      .sort((a, b) => b.papers - a.papers)
      .slice(0, 4);
  }, [group, odFlows]);

  const topPlaceFlows = useMemo(() => {
    if (!place) return [];
    return odFlows
      .filter((f) => f.placeId === place.id || f.placeIso3 === place.countryIso3)
      .sort((a, b) => b.papers - a.papers)
      .slice(0, 5);
  }, [place, odFlows]);

  if (!showingPlace && group) {
    const pillarColor = PILLAR_COLORS[group.dominantPillar];
    const pillarLabel = PILLAR_LABELS[group.dominantPillar][locale];

    const momSpan = Math.max(1, groupMax.maxMom - groupMax.minMom);
    const momNormPct = Math.min(
      100,
      Math.max(5, ((group.metrics.momentum3yPct - groupMax.minMom) / momSpan) * 100)
    );

    const bars: CriterionBarRow[] = [
      {
        key: 'fwci',
        label: GROUP_CRITERIA_LABELS.fwci[locale],
        valueText: `${group.metrics.fwci.toFixed(2)}×`,
        percentile: group.percentiles.fwci,
        barPct: Math.min(100, (group.metrics.fwci / groupMax.fwci) * 100),
        highlight: activeCriterion === 'fwci',
        tone: 'cobalt'
      },
      {
        key: 'top10',
        label: GROUP_CRITERIA_LABELS.top10[locale],
        valueText: `${group.metrics.top10Pct.toFixed(1)}%`,
        percentile: group.percentiles.top10Pct,
        barPct: Math.min(100, (group.metrics.top10Pct / groupMax.top10) * 100),
        highlight: activeCriterion === 'top10',
        tone: 'cobalt'
      },
      {
        key: 'momentum3y',
        label: GROUP_CRITERIA_LABELS.momentum3y[locale],
        valueText: `${group.metrics.momentum3yPct >= 0 ? '+' : ''}${group.metrics.momentum3yPct.toFixed(1)}%`,
        percentile: group.percentiles.momentum3yPct,
        barPct: momNormPct,
        highlight: activeCriterion === 'momentum3y',
        tone: group.metrics.momentum3yPct < 0 ? 'vermilion' : 'verdigris'
      },
      {
        key: 'openScience',
        label: GROUP_CRITERIA_LABELS.openScience[locale],
        valueText: `${group.metrics.openSciencePct.toFixed(1)}%`,
        percentile: group.percentiles.openSciencePct,
        barPct: Math.min(100, group.metrics.openSciencePct),
        highlight: activeCriterion === 'openScience',
        tone: 'verdigris'
      },
      {
        key: 'geoBreadth',
        label: GROUP_CRITERIA_LABELS.geoBreadth[locale],
        valueText: `${group.metrics.geoBreadth.toFixed(1)}`,
        percentile: group.percentiles.geoBreadth,
        barPct: Math.min(100, (group.metrics.geoBreadth / groupMax.geoBreadth) * 100),
        highlight: activeCriterion === 'geoBreadth',
        tone: 'cobalt'
      },
      {
        key: 'perAuthor',
        label: GROUP_CRITERIA_LABELS.perAuthor[locale],
        valueText: `${group.metrics.perAuthor.toFixed(2)}`,
        percentile: group.percentiles.perAuthor,
        barPct: Math.min(100, (group.metrics.perAuthor / groupMax.perAuthor) * 100),
        highlight: activeCriterion === 'perAuthor',
        tone: 'ochre'
      },
      {
        key: 'collabRate',
        label: GROUP_CRITERIA_LABELS.collabRate[locale],
        valueText: `${group.metrics.collabRatePct.toFixed(1)}%`,
        percentile: group.percentiles.collabRatePct,
        barPct: Math.min(100, (group.metrics.collabRatePct / groupMax.collabRate) * 100),
        highlight: activeCriterion === 'collabRate',
        tone: 'cobalt'
      }
    ];

    return (
      <section className="dossier-panel" aria-label={group.name}>
        {/* Top identity strip */}
        <header className="dossier-header">
          <div className="dossier-identity">
            <div className="dossier-title-row">
              <span
                className="dossier-pillar-dot"
                style={{ backgroundColor: pillarColor }}
                title={pillarLabel}
              />
              <h2 className="dossier-title">{group.name}</h2>
              <span className={`attr-pill ${group.attribution === 'ROR' ? 'is-ror' : 'is-pi'}`}>
                {group.attribution}
              </span>
            </div>
            <div className="dossier-sub-row">
              <span>{group.institution}</span>
              <span className="dossier-sep" aria-hidden="true">/</span>
              <span>
                {group.city}, {group.country}
              </span>
              <span className="dossier-sep" aria-hidden="true">/</span>
              <span className="dossier-pillar-name" style={{ color: pillarColor }}>
                {pillarLabel}
              </span>
            </div>
          </div>

          <div className="dossier-counts-actions">
            <dl className="dossier-kpis">
              <div className="kpi-cell">
                <dt>{t.articles}</dt>
                <dd className="mono-tabular">{group.articlesCount}</dd>
              </div>
              <div className="kpi-cell">
                <dt>{t.preprints}</dt>
                <dd className="mono-tabular">{group.preprintsCount}</dd>
              </div>
              <div className="kpi-cell">
                <dt>{t.activePis}</dt>
                <dd className="mono-tabular">{group.activePis}</dd>
              </div>
            </dl>
            <button type="button" className="btn-primary-plate" onClick={onOpenDrawer}>
              {t.fullDossier}
            </button>
          </div>
        </header>

        {/* Two-column body: 6-criterion horizontal bars + thematic chips & studied places */}
        <div className="dossier-body">
          <div className="dossier-metrics-col">
            <div className="metric-bars-grid">
              {bars.map((bar) => (
                <div key={bar.key} className={`metric-bar-row ${bar.highlight ? 'is-focused' : ''}`}>
                  <div className="metric-bar-head">
                    <span className="metric-bar-label">{bar.label}</span>
                    <span className="metric-bar-nums mono-tabular">
                      <strong>{bar.valueText}</strong>
                      <span className="pct-tag">P{bar.percentile}</span>
                    </span>
                  </div>
                  <div className="metric-track">
                    <div
                      className={`metric-fill tone-${bar.tone ?? 'cobalt'}`}
                      style={{ width: `${Math.max(4, bar.barPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="dossier-footnote">{t.noCompositeNote}</p>
          </div>

          <div className="dossier-context-col">
            <div className="context-section">
              <div className="context-heading">{t.specializations}</div>
              <div className="theme-chips">
                {group.themes.slice(0, 4).map((th) => (
                  <span key={th.id} className="theme-chip">
                    <span
                      className="theme-chip-dot"
                      style={{ backgroundColor: PILLAR_COLORS[th.pillar] }}
                    />
                    <span>{locale === 'es' ? th.labelEs : th.labelEn}</span>
                    <span className="mono-tabular theme-chip-share">{th.sharePct}%</span>
                    {th.rca >= 1.5 && (
                      <span className="rca-tag mono-tabular" title={`RCA ${th.rca.toFixed(1)}`}>
                        RCA {th.rca.toFixed(1)}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>

            <div className="context-section">
              <div className="context-heading">{t.studiedPlaces}</div>
              <div className="studied-strip">
                {topGroupFlows.map((flow) => {
                  const targetPlace = placeMap.get(flow.placeId);
                  if (!targetPlace) return null;
                  return (
                    <button
                      key={flow.id}
                      type="button"
                      className={`flow-chip ${flow.isLocal ? 'is-local' : 'is-external'}`}
                      onClick={() => onInspectPlace(targetPlace.id)}
                    >
                      <span>{locale === 'es' ? targetPlace.nameEs : targetPlace.name}</span>
                      <span className="mono-tabular">{flow.papers}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // PLACE DOSSIER (Where Science Looks mode)
  if (place) {
    const externalPct = Math.max(0, 100 - place.localSharePct);
    const isDesert = place.attentionPerPop < 0.35;

    const placeBars: CriterionBarRow[] = [
      {
        key: 'pop',
        label: t.attentionVsPop,
        valueText: `${place.attentionPerPop.toFixed(2)}×`,
        percentile: Math.min(99, Math.round((place.attentionPerPop / 6.5) * 100)),
        barPct: Math.min(100, (place.attentionPerPop / 5.5) * 100),
        tone: place.attentionPerPop < 0.45 ? 'vermilion' : 'verdigris'
      },
      {
        key: 'gdp',
        label: t.attentionVsGdp,
        valueText: `${place.attentionPerGdp.toFixed(2)}×`,
        percentile: Math.min(99, Math.round((place.attentionPerGdp / 3.5) * 100)),
        barPct: Math.min(100, (place.attentionPerGdp / 3.4) * 100),
        tone: place.attentionPerGdp < 0.7 ? 'vermilion' : 'cobalt'
      },
      {
        key: 'area',
        label: t.attentionVsArea,
        valueText: `${place.attentionPerArea.toFixed(2)}×`,
        percentile: Math.min(99, Math.round((place.attentionPerArea / 10) * 100)),
        barPct: Math.min(100, (place.attentionPerArea / 8) * 100),
        tone: place.attentionPerArea < 0.45 ? 'vermilion' : 'cobalt'
      },
      {
        key: 'local',
        label: t.localAuthorship,
        valueText: `${place.localSharePct.toFixed(1)}%`,
        percentile: Math.round(place.localSharePct),
        barPct: place.localSharePct,
        tone: 'verdigris'
      },
      {
        key: 'external',
        label: t.externalAuthorship,
        valueText: `${externalPct.toFixed(1)}%`,
        percentile: Math.round(externalPct),
        barPct: externalPct,
        tone: externalPct > 65 ? 'vermilion' : 'ochre'
      },
      {
        key: 'groups',
        label: t.groupsStudying,
        valueText: `${place.activeGroupsCount}`,
        percentile: Math.min(99, Math.round((place.activeGroupsCount / placeMaxGroups) * 100)),
        barPct: Math.min(100, (place.activeGroupsCount / placeMaxGroups) * 100),
        tone: 'cobalt'
      }
    ];

    return (
      <section className="dossier-panel" aria-label={place.name}>
        <header className="dossier-header">
          <div className="dossier-identity">
            <div className="dossier-title-row">
              <span
                className="dossier-pillar-dot"
                style={{ backgroundColor: isDesert ? 'var(--vermilion)' : 'var(--verdigris)' }}
              />
              <h2 className="dossier-title">{locale === 'es' ? place.nameEs : place.name}</h2>
              <span className={`attr-pill ${isDesert ? 'is-alert' : 'is-ror'}`}>
                {isDesert ? t.epistemicDesert : place.countryIso3}
              </span>
            </div>
            <div className="dossier-sub-row">
              <span>{place.region}</span>
              <span className="dossier-sep" aria-hidden="true">/</span>
              <span className="mono-tabular">
                {place.populationM.toFixed(1)}M {locale === 'es' ? 'hab.' : 'pop.'}
              </span>
              <span className="dossier-sep" aria-hidden="true">/</span>
              <span className="mono-tabular">
                ${place.gdpB.toLocaleString()}B {locale === 'es' ? 'PIB' : 'GDP'}
              </span>
            </div>
          </div>

          <div className="dossier-counts-actions">
            <dl className="dossier-kpis">
              <div className="kpi-cell">
                <dt>{t.papersStudied}</dt>
                <dd className="mono-tabular">{place.papersStudied}</dd>
              </div>
              <div className="kpi-cell">
                <dt>{t.localStudy}</dt>
                <dd className="mono-tabular text-verdigris">{place.localPapers}</dd>
              </div>
              <div className="kpi-cell">
                <dt>{t.externalStudy}</dt>
                <dd className="mono-tabular text-cobalt">{place.externalPapers}</dd>
              </div>
            </dl>
            <button type="button" className="btn-primary-plate" onClick={onOpenDrawer}>
              {t.fullDossier}
            </button>
          </div>
        </header>

        <div className="dossier-body">
          <div className="dossier-metrics-col">
            <div className="metric-bars-grid">
              {placeBars.map((bar) => (
                <div key={bar.key} className="metric-bar-row">
                  <div className="metric-bar-head">
                    <span className="metric-bar-label">{bar.label}</span>
                    <span className="metric-bar-nums mono-tabular">
                      <strong>{bar.valueText}</strong>
                    </span>
                  </div>
                  <div className="metric-track">
                    <div
                      className={`metric-fill tone-${bar.tone ?? 'cobalt'}`}
                      style={{ width: `${Math.max(4, bar.barPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="dossier-footnote">
              {locale === 'es'
                ? 'Paridad = 1.00× (cuota de atención científica igual a cuota global del denominador).'
                : 'Parity = 1.00× (share of scientific attention equals global share of the denominator).'}
            </p>
          </div>

          <div className="dossier-context-col">
            <div className="context-section">
              <div className="context-heading">{t.studyingGroups}</div>
              <div className="studied-strip">
                {topPlaceFlows.map((flow) => {
                  const lab = groupMap.get(flow.groupId);
                  if (!lab) return null;
                  return (
                    <button
                      key={flow.id}
                      type="button"
                      className={`flow-chip ${flow.isLocal ? 'is-local' : 'is-external'}`}
                      onClick={() => onSelectGroup(lab.id)}
                    >
                      <span>{lab.shortName}</span>
                      <span className="mono-tabular">{flow.papers}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="context-section">
              <div className="context-heading">{t.specializations}</div>
              <div className="theme-chips">
                {place.topThemes.map((label) => (
                  <span key={label} className="theme-chip">
                    <span>{label}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return null;
};
