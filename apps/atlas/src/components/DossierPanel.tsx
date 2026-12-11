import React, { useMemo } from 'react';
import { COPY, GROUP_CRITERIA_LABELS, PILLAR_LABELS } from '../i18n/translations';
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
  onHoverPlace?: (id: string | null) => void;
  onHoverGroup?: (id: string | null) => void;
}

interface CriterionBarRow {
  key: string;
  label: string;
  hint?: string;
  valueText: string;
  percentile: number;
  barPct: number;
  highlight?: boolean;
  /** value sits on the deficit side (below parity, mostly external authorship) */
  flag?: boolean;
}

/**
 * One criterion as an engraved gauge: a hairline track, a fine filled rule
 * up to the value, and a short tick standing on it.
 */
const GaugeRow: React.FC<{ bar: CriterionBarRow; showPercentile: boolean }> = ({
  bar,
  showPercentile
}) => {
  const pos = Math.min(100, Math.max(1.5, bar.barPct));
  return (
    <li
      className={`gauge-row ${bar.highlight ? 'is-focused' : ''} ${bar.flag ? 'is-flagged' : ''}`}
      title={bar.hint}
    >
      <span className="gauge-label">{bar.label}</span>
      <span className="gauge-track" aria-hidden="true">
        <span className="gauge-fill" style={{ width: `${pos}%` }} />
        <span className="gauge-tick" style={{ left: `${pos}%` }} />
      </span>
      <span className="gauge-value num">{bar.valueText}</span>
      {showPercentile && (
        <span className="gauge-pct num" title={`P${bar.percentile}`}>
          {bar.percentile}
        </span>
      )}
    </li>
  );
};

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
  onInspectPlace,
  onHoverPlace,
  onHoverGroup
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
        hint:
          locale === 'es'
            ? 'Impacto de citas normalizado por campo y año (1.0× = media mundial; solo artículos maduros 2018–2025).'
            : 'Field- and year-normalized citation impact (1.0× = world average; matured 2018–2025 articles only).',
        valueText: `${group.metrics.fwci.toFixed(2)}×`,
        percentile: group.percentiles.fwci,
        barPct: Math.min(100, (group.metrics.fwci / groupMax.fwci) * 100),
        highlight: activeCriterion === 'fwci'
      },
      {
        key: 'top10',
        label: GROUP_CRITERIA_LABELS.top10[locale],
        hint:
          locale === 'es'
            ? 'Porcentaje de artículos del grupo en el 10% más citado del corpus (indicador PP top 10% estilo Leiden).'
            : 'Share of articles in the corpus top 10% by citation impact (Leiden PP top 10%).',
        valueText: `${group.metrics.top10Pct.toFixed(1)}%`,
        percentile: group.percentiles.top10Pct,
        barPct: Math.min(100, (group.metrics.top10Pct / groupMax.top10) * 100),
        highlight: activeCriterion === 'top10'
      },
      {
        key: 'momentum3y',
        label: GROUP_CRITERIA_LABELS.momentum3y[locale],
        hint:
          locale === 'es'
            ? 'Crecimiento anualizado 2024–2026 frente a 2021–2023 (estabilizado por Bayes empírico).'
            : 'Annualized growth in 2024–2026 vs. 2021–2023 (Empirical Bayes shrunk).',
        valueText: `${group.metrics.momentum3yPct >= 0 ? '+' : ''}${group.metrics.momentum3yPct.toFixed(1)}%`,
        percentile: group.percentiles.momentum3yPct,
        barPct: momNormPct,
        highlight: activeCriterion === 'momentum3y'
      },
      {
        key: 'openScience',
        label: GROUP_CRITERIA_LABELS.openScience[locale],
        hint:
          locale === 'es'
            ? 'Proporción de trabajos publicados en acceso abierto (Open Access).'
            : 'Share of works published in Open Access.',
        valueText: `${group.metrics.openSciencePct.toFixed(1)}%`,
        percentile: group.percentiles.openSciencePct,
        barPct: Math.min(100, group.metrics.openSciencePct),
        highlight: activeCriterion === 'openScience'
      },
      {
        key: 'geoBreadth',
        label: GROUP_CRITERIA_LABELS.geoBreadth[locale],
        hint:
          locale === 'es'
            ? 'Número efectivo de países distintos estudiados por el grupo (diversidad de Hill q=1).'
            : 'Effective number of distinct countries studied by the group (Hill q=1 diversity).',
        valueText: `${group.metrics.geoBreadth.toFixed(1)}`,
        percentile: group.percentiles.geoBreadth,
        barPct: Math.min(100, (group.metrics.geoBreadth / groupMax.geoBreadth) * 100),
        highlight: activeCriterion === 'geoBreadth'
      },
      {
        key: 'perAuthor',
        label: GROUP_CRITERIA_LABELS.perAuthor[locale],
        hint:
          locale === 'es'
            ? 'Producción ponderada por impacto y conteo fraccional dividida entre autores núcleo activos.'
            : 'Impact-weighted fractional output divided by active core authors.',
        valueText: `${group.metrics.perAuthor.toFixed(2)}`,
        percentile: group.percentiles.perAuthor,
        barPct: Math.min(100, (group.metrics.perAuthor / groupMax.perAuthor) * 100),
        highlight: activeCriterion === 'perAuthor'
      },
      {
        key: 'collabRate',
        label: GROUP_CRITERIA_LABELS.collabRate[locale],
        hint:
          locale === 'es'
            ? 'Porcentaje de otros grupos del atlas con los que coautoriza trabajos.'
            : 'Share of other atlas groups with which this lab co-authors papers.',
        valueText: `${group.metrics.collabRatePct.toFixed(1)}%`,
        percentile: group.percentiles.collabRatePct,
        barPct: Math.min(100, (group.metrics.collabRatePct / groupMax.collabRate) * 100),
        highlight: activeCriterion === 'collabRate'
      }
    ];

    return (
      <section className="dossier-panel" aria-label={group.name}>
        <header className="dossier-header">
          <div className="dossier-identity">
            <p className="dossier-kicker">{group.institution}</p>
            <h2 className="dossier-title">{group.name}</h2>
            <p className="dossier-sub">
              <span>
                {group.city}, {group.country}
              </span>
              <em className="dossier-pillar-name">{pillarLabel}</em>
              <span
                className="dossier-attr"
                title={group.attribution === 'ROR' ? 'ROR' : group.attribution}
              >
                {group.attribution}
              </span>
            </p>
          </div>

          <dl className="dossier-kpis">
            <div className="kpi-cell">
              <dd className="num">{group.articlesCount}</dd>
              <dt>{t.articles}</dt>
            </div>
            <div className="kpi-cell">
              <dd className="num">{group.preprintsCount}</dd>
              <dt>{t.preprints}</dt>
            </div>
            <div className="kpi-cell">
              <dd className="num">{group.activePis}</dd>
              <dt>{t.activePis}</dt>
            </div>
          </dl>

          <button type="button" className="dossier-open" onClick={onOpenDrawer}>
            {t.fullDossier}
          </button>
        </header>

        <div className="dossier-body">
          <div className="dossier-metrics-col">
            <div className="gauge-head" aria-hidden="true">
              <span />
              <span />
              <span />
              <span className="gauge-pct">{locale === 'es' ? 'pct.' : 'pctl.'}</span>
            </div>
            <ol className="gauge-list">
              {bars.map((bar) => (
                <GaugeRow key={bar.key} bar={bar} showPercentile />
              ))}
            </ol>
            <p className="dossier-footnote">{t.noCompositeNote}</p>
          </div>

          <div className="dossier-context-col">
            <div className="context-section">
              <h3
                className="context-heading"
                title={
                  locale === 'es'
                    ? 'RCA (Ventaja Comparativa Revelada): >1.5 indica que el grupo publica proporcionalmente más en ese tema que la media de la disciplina.'
                    : 'RCA (Revealed Comparative Advantage): >1.5 means the group specializes disproportionately in that topic relative to the field.'
                }
              >
                {t.specializations}
                <span className="context-heading-hint">
                  {locale === 'es' ? ' · RCA >1.5 = especialista' : ' · RCA >1.5 = specialist'}
                </span>
              </h3>
              <table className="theme-table">
                <tbody>
                  {group.themes.slice(0, 4).map((th) => (
                    <tr key={th.id}>
                      <th scope="row">{locale === 'es' ? th.labelEs : th.labelEn}</th>
                      <td className="num">{th.sharePct}%</td>
                      <td className="num theme-rca" title={`RCA ${th.rca.toFixed(1)}`}>
                        {th.rca >= 1.5 ? `RCA ${th.rca.toFixed(1)}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="context-section">
              <h3 className="context-heading">{t.studiedPlaces}</h3>
              <p className="inline-links">
                {topGroupFlows.map((flow) => {
                  const targetPlace = placeMap.get(flow.placeId);
                  if (!targetPlace) return null;
                  return (
                    <button
                      key={flow.id}
                      type="button"
                      className={`flow-link ${flow.isLocal ? 'is-local' : 'is-external'}`}
                      onClick={() => onInspectPlace(targetPlace.id)}
                      onMouseEnter={() => onHoverPlace?.(targetPlace.id)}
                      onMouseLeave={() => onHoverPlace?.(null)}
                      title={
                        flow.isLocal
                          ? locale === 'es'
                            ? 'Estudio local · clic para ver este país en el mapa'
                            : 'Local study · click to inspect this country'
                          : locale === 'es'
                            ? 'Estudio externo · clic para ver este país en el mapa'
                            : 'External study · click to inspect this country'
                      }
                    >
                      <span className="flow-link-name">
                        {locale === 'es' ? targetPlace.nameEs : targetPlace.name}
                      </span>
                      <span className="num flow-link-count">{flow.papers}</span>
                    </button>
                  );
                })}
              </p>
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
    const numLocale = locale === 'es' ? 'es-ES' : 'en-GB';

    const placeBars: CriterionBarRow[] = [
      {
        key: 'pop',
        label: t.attentionVsPop,
        valueText: `${place.attentionPerPop.toFixed(2)}×`,
        percentile: Math.min(99, Math.round((place.attentionPerPop / 6.5) * 100)),
        barPct: Math.min(100, (place.attentionPerPop / 5.5) * 100),
        flag: place.attentionPerPop < 0.45
      },
      {
        key: 'gdp',
        label: t.attentionVsGdp,
        valueText: `${place.attentionPerGdp.toFixed(2)}×`,
        percentile: Math.min(99, Math.round((place.attentionPerGdp / 3.5) * 100)),
        barPct: Math.min(100, (place.attentionPerGdp / 3.4) * 100),
        flag: place.attentionPerGdp < 0.7
      },
      {
        key: 'area',
        label: t.attentionVsArea,
        valueText: `${place.attentionPerArea.toFixed(2)}×`,
        percentile: Math.min(99, Math.round((place.attentionPerArea / 10) * 100)),
        barPct: Math.min(100, (place.attentionPerArea / 8) * 100),
        flag: place.attentionPerArea < 0.45
      },
      {
        key: 'local',
        label: t.localAuthorship,
        valueText: `${place.localSharePct.toFixed(1)}%`,
        percentile: Math.round(place.localSharePct),
        barPct: place.localSharePct
      },
      {
        key: 'external',
        label: t.externalAuthorship,
        valueText: `${externalPct.toFixed(1)}%`,
        percentile: Math.round(externalPct),
        barPct: externalPct,
        flag: externalPct > 65
      },
      {
        key: 'groups',
        label: t.groupsStudying,
        valueText: `${place.activeGroupsCount}`,
        percentile: Math.min(99, Math.round((place.activeGroupsCount / placeMaxGroups) * 100)),
        barPct: Math.min(100, (place.activeGroupsCount / placeMaxGroups) * 100)
      }
    ];

    return (
      <section className="dossier-panel" aria-label={place.name}>
        <header className="dossier-header">
          <div className="dossier-identity">
            <p className="dossier-kicker">{place.region}</p>
            <h2 className="dossier-title">
              {locale === 'es' ? place.nameEs : place.name}
              {isDesert && <span className="dossier-flag">{t.epistemicDesert}</span>}
            </h2>
            <p className="dossier-sub">
              <span className="num">
                {place.populationM.toLocaleString(numLocale, { maximumFractionDigits: 1 })}{' '}
                {locale === 'es' ? 'M hab.' : 'M people'}
              </span>
              <span className="num">
                {locale === 'es'
                  ? `PIB ${place.gdpB.toLocaleString(numLocale, { maximumFractionDigits: 1 })} mil M US$`
                  : `GDP US$ ${place.gdpB.toLocaleString(numLocale, { maximumFractionDigits: 1 })} bn`}
              </span>
              <span className="dossier-attr">{place.countryIso3}</span>
            </p>
          </div>

          <dl className="dossier-kpis">
            <div className="kpi-cell">
              <dd className="num">{place.papersStudied}</dd>
              <dt>{t.papersStudied}</dt>
            </div>
            <div className="kpi-cell">
              <dd className="num">{place.localPapers}</dd>
              <dt>{t.localStudy}</dt>
            </div>
            <div className="kpi-cell">
              <dd className="num">{place.externalPapers}</dd>
              <dt>{t.externalStudy}</dt>
            </div>
          </dl>

          <button type="button" className="dossier-open" onClick={onOpenDrawer}>
            {t.fullDossier}
          </button>
        </header>

        <div className="dossier-body">
          <div className="dossier-metrics-col">
            <ol className="gauge-list">
              {placeBars.map((bar) => (
                <GaugeRow key={bar.key} bar={bar} showPercentile={false} />
              ))}
            </ol>
            <p className="dossier-footnote">
              {locale === 'es'
                ? 'Paridad = 1.00×: la cuota de atención científica iguala la cuota mundial del denominador.'
                : 'Parity = 1.00×: the share of scientific attention equals the global share of the denominator.'}
            </p>
          </div>

          <div className="dossier-context-col">
            <div className="context-section">
              <h3 className="context-heading">{t.studyingGroups}</h3>
              <p className="inline-links">
                {topPlaceFlows.map((flow) => {
                  const lab = groupMap.get(flow.groupId);
                  if (!lab) return null;
                  return (
                    <button
                      key={flow.id}
                      type="button"
                      className={`flow-link ${flow.isLocal ? 'is-local' : 'is-external'}`}
                      onClick={() => onSelectGroup(lab.id)}
                      onMouseEnter={() => onHoverGroup?.(lab.id)}
                      onMouseLeave={() => onHoverGroup?.(null)}
                      title={
                        flow.isLocal
                          ? locale === 'es'
                            ? 'Grupo local · clic para abrir su expediente'
                            : 'Local group · click to open group dossier'
                          : locale === 'es'
                            ? 'Grupo extranjero · clic para abrir su expediente'
                            : 'External group · click to open group dossier'
                      }
                    >
                      <span className="flow-link-name">{lab.shortName}</span>
                      <span className="num flow-link-count">{flow.papers}</span>
                    </button>
                  );
                })}
              </p>
            </div>

            {place.topThemes.length > 0 && (
              <div className="context-section">
                <h3 className="context-heading">{t.specializations}</h3>
                <p className="plain-list">{place.topThemes.join(', ')}</p>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  return null;
};
