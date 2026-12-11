import React, { useMemo } from 'react';
import { COPY, GROUP_CRITERIA_LABELS, PILLAR_LABELS } from '../i18n/translations';
import type {
  AtlasViewMode,
  GroupCriterionKey,
  Locale,
  OdFlow,
  PaperRecord,
  PlaceDenominator,
  ResearchGroup,
  StudiedPlace
} from '../types/atlas';
import {
  fmtNum,
  fmtPct,
  fmtRatio,
  fmtSigned,
  groupGeography,
  groupSynthesis,
  placeName,
  placeSynthesis,
  rankAmong,
  recentSinceLabel,
  regionLabel,
  themeLabel
} from '../utils/narrative';
import type { PulseScope } from './MonthlyPulse';

interface DossierPanelProps {
  mode: AtlasViewMode;
  locale: Locale;
  group: ResearchGroup | undefined;
  place: StudiedPlace | undefined;
  activeCriterion: GroupCriterionKey;
  denominator: PlaceDenominator;
  allGroups: ResearchGroup[];
  allPlaces: StudiedPlace[];
  odFlows: OdFlow[];
  papers: PaperRecord[];
  collabCountById: Map<string, number>;
  atlasMedianFwci: number;
  onOpenDrawer: () => void;
  onOpenGlossary: () => void;
  onSelectGroup: (id: string) => void;
  onInspectPlace: (id: string) => void;
  onShowPapers: (scope: PulseScope) => void;
  onHoverPlace?: (id: string | null) => void;
  onHoverGroup?: (id: string | null) => void;
}

interface GaugeSpec {
  key: string;
  label: string;
  hint?: string;
  valueText: string;
  /** 0–100 position of the tick on the track */
  barPct: number;
  /** optional reference mark (e.g. parity) on the track, 0–100 */
  markPct?: number;
  rank?: number;
  highlight?: boolean;
  /** deficit side: under-studied, mostly written from abroad */
  flag?: boolean;
}

const GaugeRow: React.FC<{ bar: GaugeSpec; showRank: boolean }> = ({ bar, showRank }) => {
  const pos = Math.min(100, Math.max(1.5, bar.barPct));
  return (
    <li
      className={`gauge-row ${bar.highlight ? 'is-focused' : ''} ${bar.flag ? 'is-flagged' : ''}`}
      title={bar.hint}
    >
      <span className="gauge-label">{bar.label}</span>
      <span className="gauge-track" aria-hidden="true">
        <span className="gauge-fill" style={{ width: `${pos}%` }} />
        {bar.markPct !== undefined && (
          <span className="gauge-mark" style={{ left: `${bar.markPct}%` }} />
        )}
        <span className="gauge-tick" style={{ left: `${pos}%` }} />
      </span>
      <span className="gauge-value num">{bar.valueText}</span>
      {showRank && <span className="gauge-pct num">{bar.rank !== undefined ? `${bar.rank}.º` : ''}</span>}
    </li>
  );
};

/* Attention ratios span 0.01× to ~20×, so they sit on a log track with parity marked. */
const LOG_MIN = Math.log10(0.01);
const LOG_MAX = Math.log10(20);
function logPos(ratio: number): number {
  if (ratio <= 0) return 0;
  return Math.min(100, Math.max(0, ((Math.log10(ratio) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 100));
}
const PARITY_POS = logPos(1);

export const DossierPanel: React.FC<DossierPanelProps> = ({
  mode,
  locale,
  group,
  place,
  activeCriterion,
  denominator,
  allGroups,
  allPlaces,
  odFlows,
  papers,
  collabCountById,
  atlasMedianFwci,
  onOpenDrawer,
  onOpenGlossary,
  onSelectGroup,
  onInspectPlace,
  onShowPapers,
  onHoverPlace,
  onHoverGroup
}) => {
  const t = COPY[locale];
  const es = locale === 'es';
  const showingPlace = mode === 'places';

  const groupMap = useMemo(() => new Map(allGroups.map((g) => [g.id, g])), [allGroups]);
  const placeMap = useMemo(() => new Map(allPlaces.map((p) => [p.id, p])), [allPlaces]);

  const groupMax = useMemo(() => {
    const maxOf = (fn: (g: ResearchGroup) => number, floor: number) =>
      Math.max(floor, ...allGroups.map(fn));
    return {
      fwci: maxOf((g) => g.metrics.fwci, 3.0),
      top10: maxOf((g) => g.metrics.top10Pct, 30),
      minMom: Math.min(-10, ...allGroups.map((g) => g.metrics.momentum3yPct)),
      maxMom: Math.max(40, ...allGroups.map((g) => g.metrics.momentum3yPct)),
      geoBreadth: maxOf((g) => g.metrics.geoBreadth, 20),
      collab: Math.max(10, ...allGroups.map((g) => collabCountById.get(g.id) ?? 0))
    };
  }, [allGroups, collabCountById]);

  const geo = useMemo(
    () => (group ? groupGeography(group.id, odFlows) : null),
    [group, odFlows]
  );

  const topPlaceFlows = useMemo(() => {
    if (!place) return [];
    return odFlows
      .filter((f) => f.placeId === place.id || f.placeIso3 === place.countryIso3)
      .sort((a, b) => b.papers - a.papers)
      .slice(0, 5);
  }, [place, odFlows]);

  const placePaperCount = useMemo(
    () => (place ? papers.filter((p) => p.studiedPlaceIds.includes(place.id)).length : 0),
    [place, papers]
  );

  const groupPaperCount = useMemo(
    () => (group ? papers.filter((p) => p.groupId === group.id).length : 0),
    [group, papers]
  );

  /* ================= GROUP ================= */
  if (!showingPlace && group && geo) {
    const partners = collabCountById.get(group.id) ?? 0;
    const momSpan = Math.max(1, groupMax.maxMom - groupMax.minMom);
    const hint = (k: GroupCriterionKey) => GROUP_CRITERIA_LABELS[k][es ? 'hintEs' : 'hintEn'];
    const rank = (fn: (g: ResearchGroup) => number) => rankAmong(allGroups, group, fn);

    const bars: GaugeSpec[] = [
      {
        key: 'fwci',
        label: GROUP_CRITERIA_LABELS.fwci[locale],
        hint: hint('fwci'),
        valueText: fmtRatio(group.metrics.fwci, locale),
        barPct: (group.metrics.fwci / groupMax.fwci) * 100,
        markPct: Math.min(100, (atlasMedianFwci / groupMax.fwci) * 100),
        rank: rank((g) => g.metrics.fwci),
        highlight: activeCriterion === 'fwci'
      },
      {
        key: 'top10',
        label: GROUP_CRITERIA_LABELS.top10[locale],
        hint: hint('top10'),
        valueText: fmtPct(group.metrics.top10Pct, locale),
        barPct: (group.metrics.top10Pct / groupMax.top10) * 100,
        rank: rank((g) => g.metrics.top10Pct),
        highlight: activeCriterion === 'top10'
      },
      {
        key: 'momentum3y',
        label: GROUP_CRITERIA_LABELS.momentum3y[locale],
        hint: hint('momentum3y'),
        valueText: `${fmtSigned(group.metrics.momentum3yPct, locale)}%${es ? '/año' : '/yr'}`,
        barPct: ((group.metrics.momentum3yPct - groupMax.minMom) / momSpan) * 100,
        markPct: ((0 - groupMax.minMom) / momSpan) * 100,
        rank: rank((g) => g.metrics.momentum3yPct),
        highlight: activeCriterion === 'momentum3y',
        flag: group.metrics.momentum3yPct < 0
      },
      {
        key: 'openScience',
        label: GROUP_CRITERIA_LABELS.openScience[locale],
        hint: hint('openScience'),
        valueText: fmtPct(group.metrics.openSciencePct, locale),
        barPct: group.metrics.openSciencePct,
        rank: rank((g) => g.metrics.openSciencePct),
        highlight: activeCriterion === 'openScience'
      },
      {
        key: 'geoBreadth',
        label: GROUP_CRITERIA_LABELS.geoBreadth[locale],
        hint: hint('geoBreadth'),
        valueText: `≈${fmtNum(group.metrics.geoBreadth, locale, 0)} ${es ? 'equiv.' : 'equiv.'}`,
        barPct: (group.metrics.geoBreadth / groupMax.geoBreadth) * 100,
        rank: rank((g) => g.metrics.geoBreadth),
        highlight: activeCriterion === 'geoBreadth'
      },
      {
        key: 'collabRate',
        label: GROUP_CRITERIA_LABELS.collabRate[locale],
        hint: hint('collabRate'),
        valueText: `${fmtNum(partners, locale)} ${es ? 'grupos' : 'groups'}`,
        barPct: (partners / groupMax.collab) * 100,
        rank: rank((g) => collabCountById.get(g.id) ?? 0),
        highlight: activeCriterion === 'collabRate'
      }
    ];

    const totalWorks = group.articlesCount + group.preprintsCount;

    return (
      <section className="dossier-panel" aria-label={group.name}>
        <header className="dossier-header">
          <div className="dossier-identity">
            <p className="dossier-kicker">
              {group.institution && group.institution !== group.name ? `${group.institution} · ` : ''}
              {group.city} · {PILLAR_LABELS[group.dominantPillar][locale]}
            </p>
            <h2 className="dossier-title">{group.name}</h2>
            <p className="dossier-synthesis">
              {groupSynthesis(group, geo, placeMap, atlasMedianFwci, locale)}
            </p>
          </div>

          <dl className="dossier-kpis">
            <div className="kpi-cell" title={`${fmtNum(group.articlesCount, locale)} ${t.articles.toLowerCase()} + ${fmtNum(group.preprintsCount, locale)} ${t.preprints.toLowerCase()}`}>
              <dd className="num">{fmtNum(totalWorks, locale)}</dd>
              <dt>{es ? 'trabajos 2018–26' : 'works 2018–26'}</dt>
            </div>
            <div className="kpi-cell">
              <dd className="num">{fmtNum(geo.countriesCount, locale)}</dd>
              <dt>{es ? 'países estudiados' : 'countries studied'}</dt>
            </div>
            <div className="kpi-cell">
              <dd className="num">{fmtNum(group.monthlyPapers, locale)}</dd>
              <dt>{recentSinceLabel(locale)}</dt>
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
              <span className="gauge-pct">{es ? 'puesto' : 'rank'}</span>
            </div>
            <ol className="gauge-list">
              {bars.map((bar) => (
                <GaugeRow key={bar.key} bar={bar} showRank />
              ))}
            </ol>
            <p className="dossier-footnote">
              {es
                ? `Puesto entre ${allGroups.length} grupos; no hay nota global. Marca fina: mediana del atlas o cero.`
                : `Rank among ${allGroups.length} groups; no overall score. Fine mark: atlas median or zero.`}{' '}
              <button type="button" className="btn-link-subtle" onClick={onOpenGlossary}>
                {es ? '¿Qué significa cada cifra?' : 'What does each figure mean?'}
              </button>
            </p>
          </div>

          <div className="dossier-context-col">
            <div className="context-section">
              <h3 className="context-heading">
                {t.studiedPlaces}
                <span className="context-heading-hint">
                  {es ? ' · trabajos · clic para abrir el país' : ' · works · click to open the country'}
                </span>
              </h3>
              <p className="inline-links">
                {geo.flows.slice(0, 5).map((flow) => {
                  const target = placeMap.get(flow.placeId);
                  if (!target) return null;
                  return (
                    <button
                      key={flow.id}
                      type="button"
                      className={`flow-link ${flow.isLocal ? 'is-local' : 'is-external'}`}
                      onClick={() => onInspectPlace(target.id)}
                      onMouseEnter={() => onHoverPlace?.(target.id)}
                      onMouseLeave={() => onHoverPlace?.(null)}
                      onFocus={() => onHoverPlace?.(target.id)}
                      onBlur={() => onHoverPlace?.(null)}
                      title={flow.isLocal ? (es ? 'Su propio país' : 'Its own country') : es ? 'País extranjero' : 'Foreign country'}
                    >
                      <span className="flow-link-name">{placeName(target, locale)}</span>
                      <span className="num flow-link-count">{fmtNum(flow.papers, locale)}</span>
                    </button>
                  );
                })}
                {geo.flows.length === 0 && (
                  <span className="drawer-muted">{es ? 'Sin lugares detectados' : 'No places detected'}</span>
                )}
              </p>
            </div>

            <div className="context-section">
              <h3 className="context-heading">
                {t.specializations}
                <span className="context-heading-hint">
                  {es ? ' · parte de sus trabajos' : ' · share of its works'}
                </span>
              </h3>
              <table className="theme-table">
                <tbody>
                  {group.themes.slice(0, 3).map((th) => (
                    <tr key={th.id}>
                      <th scope="row">{es ? th.labelEs : th.labelEn}</th>
                      <td className="num">{fmtPct(th.sharePct, locale)}</td>
                      <td
                        className="num theme-rca"
                        title={
                          es
                            ? `Dedica a este tema ${fmtRatio(th.rca, locale)} lo que la media del atlas`
                            : `It devotes ${fmtRatio(th.rca, locale)} the atlas average to this topic`
                        }
                      >
                        {th.rca >= 1.5 ? (es ? `${fmtRatio(th.rca, locale)} la media` : `${fmtRatio(th.rca, locale)} avg.`) : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {groupPaperCount > 0 && (
              <button
                type="button"
                className="cross-link"
                onClick={() => onShowPapers({ kind: 'group', groupId: group.id })}
              >
                {es ? 'Ver sus trabajos recientes' : 'See its recent works'}
                <span aria-hidden="true"> →</span>
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  /* ================= PLACE ================= */
  if (place) {
    const hasPapers = place.papersStudied > 0;
    const externalPct = Math.max(0, 100 - place.localSharePct);
    const isDesert = hasPapers && place.attentionPerPop < 0.35;
    const name = placeName(place, locale);
    const contextLine = [
      regionLabel(place.region, locale),
      es
        ? `${fmtNum(place.populationM, locale, place.populationM < 10 ? 1 : 0)} M hab.`
        : `${fmtNum(place.populationM, locale, place.populationM < 10 ? 1 : 0)} M people`,
      es
        ? `PIB ${fmtNum(place.gdpB, locale, place.gdpB < 10 ? 1 : 0)} mil M US$`
        : `GDP US$ ${fmtNum(place.gdpB, locale, place.gdpB < 10 ? 1 : 0)} bn`
    ].join(' · ');

    const ratioRow = (
      key: 'population' | 'gdp' | 'area',
      label: string,
      ratio: number,
      expected: number | undefined
    ): GaugeSpec => ({
      key,
      label,
      hint:
        expected !== undefined
          ? es
            ? `Le corresponderían ~${fmtNum(expected, locale, expected < 10 ? 1 : 0)} trabajos; tiene ${fmtNum(place.papersStudied, locale)}.`
            : `It would get ~${fmtNum(expected, locale, expected < 10 ? 1 : 0)} works; it has ${fmtNum(place.papersStudied, locale)}.`
          : undefined,
      valueText: hasPapers ? fmtRatio(ratio, locale) : '—',
      barPct: hasPapers ? logPos(ratio) : 0,
      markPct: PARITY_POS,
      highlight: denominator === key,
      flag: hasPapers && ratio < 0.5
    });

    const placeBars: GaugeSpec[] = [
      ratioRow('population', t.attentionVsPop, place.attentionPerPop, place.expectedPop),
      ratioRow('gdp', t.attentionVsGdp, place.attentionPerGdp, place.expectedGdp),
      ratioRow('area', t.attentionVsArea, place.attentionPerArea, place.expectedArea),
      {
        key: 'local',
        label: t.localAuthorship,
        hint: es
          ? `${fmtNum(place.localPapers, locale)} de ${fmtNum(place.papersStudied, locale)} trabajos los firman grupos del propio país.`
          : `${fmtNum(place.localPapers, locale)} of ${fmtNum(place.papersStudied, locale)} works are written by local groups.`,
        valueText: hasPapers ? fmtPct(place.localSharePct, locale) : '—',
        barPct: hasPapers ? place.localSharePct : 0,
        markPct: 50,
        highlight: denominator === 'localShare',
        flag: hasPapers && place.localSharePct < 25
      }
    ];

    return (
      <section className="dossier-panel" aria-label={name}>
        <header className="dossier-header">
          <div className="dossier-identity">
            <p className="dossier-kicker">{contextLine}</p>
            <h2 className="dossier-title">
              {name}
              {isDesert && <span className="dossier-flag">{t.epistemicDesert}</span>}
            </h2>
            <p className="dossier-synthesis">{placeSynthesis(place, denominator, locale)}</p>
          </div>

          <dl className="dossier-kpis">
            <div className="kpi-cell">
              <dd className="num">{fmtNum(place.papersStudied, locale)}</dd>
              <dt>{es ? 'trabajos sobre el país' : 'works on the country'}</dt>
            </div>
            <div className="kpi-cell" title={`${fmtNum(place.externalPapers, locale)} / ${fmtNum(place.papersStudied, locale)}`}>
              <dd className="num">{hasPapers ? fmtPct(externalPct, locale) : '—'}</dd>
              <dt>{es ? 'firmado desde fuera' : 'written from abroad'}</dt>
            </div>
            <div className="kpi-cell">
              <dd className="num">{fmtNum(place.activeGroupsCount, locale)}</dd>
              <dt>{es ? `de ${allGroups.length} grupos lo estudian` : `of ${allGroups.length} groups study it`}</dt>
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
                <GaugeRow key={bar.key} bar={bar} showRank={false} />
              ))}
            </ol>
            <p className="dossier-footnote">
              {es
                ? '1× (marca fina) = la atención que le corresponde por su peso en el mundo; escala logarítmica.'
                : '1× (fine mark) = the attention its weight in the world predicts; log scale.'}{' '}
              <button type="button" className="btn-link-subtle" onClick={onOpenGlossary}>
                {es ? '¿Cómo se calcula?' : 'How is it computed?'}
              </button>
            </p>
          </div>

          <div className="dossier-context-col">
            <div className="context-section">
              <h3 className="context-heading">
                {t.studyingGroups}
                <span className="context-heading-hint">
                  {es ? ' · trabajos · clic para abrir el grupo' : ' · works · click to open the group'}
                </span>
              </h3>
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
                      onFocus={() => onHoverGroup?.(lab.id)}
                      onBlur={() => onHoverGroup?.(null)}
                      title={flow.isLocal ? (es ? 'Grupo del propio país' : 'Local group') : es ? `Grupo de fuera (${lab.city})` : `Group from abroad (${lab.city})`}
                    >
                      <span className="flow-link-name">{lab.shortName}</span>
                      <span className="num flow-link-count">{fmtNum(flow.papers, locale)}</span>
                    </button>
                  );
                })}
                {topPlaceFlows.length === 0 && (
                  <span className="drawer-muted">
                    {es ? 'Ningún grupo del atlas lo estudia' : 'No atlas group studies it'}
                  </span>
                )}
              </p>
            </div>

            {place.topThemes.length > 0 && (
              <div className="context-section">
                <h3 className="context-heading">{es ? 'Temas con los que se estudia' : 'Topics it is studied through'}</h3>
                <p className="plain-list">
                  {place.topThemes.map((th) => themeLabel(th, locale)).join(', ')}
                </p>
              </div>
            )}

            {placePaperCount > 0 && (
              <button
                type="button"
                className="cross-link"
                onClick={() => onShowPapers({ kind: 'place', placeId: place.id })}
              >
                {es ? `Ver trabajos recientes sobre ${name}` : `See recent works on ${name}`}
                <span aria-hidden="true"> →</span>
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  return null;
};
