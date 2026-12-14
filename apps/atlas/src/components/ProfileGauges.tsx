import React, { useMemo } from 'react';
import { COPY, GROUP_CRITERIA_LABELS } from '../i18n/translations';
import type {
  GroupCriterionKey,
  Locale,
  PlaceDenominator,
  ResearchGroup,
  StudiedPlace
} from '../types/atlas';
import { fmtNum, fmtOrdinal, fmtPct, fmtRatio, fmtSigned, rankAmong } from '../utils/narrative';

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

const GaugeRow: React.FC<{ bar: GaugeSpec; showRank: boolean; locale: Locale }> = ({ bar, showRank, locale }) => {
  const pos = Math.min(100, Math.max(1.5, bar.barPct));
  return (
    <li
      className={`gauge-row ${bar.highlight ? 'is-focused' : ''} ${bar.flag ? 'is-flagged' : ''}`}
      title={bar.hint}
    >
      <span className="gauge-label">{bar.label}</span>
      <span className="gauge-track" aria-hidden="true">
        <span className="gauge-fill" style={{ transform: `scaleX(${pos / 100})` }} />
        {bar.markPct !== undefined && <span className="gauge-mark" style={{ left: `${bar.markPct}%` }} />}
        <span className="gauge-tick" style={{ transform: `translateX(${pos}%)` }} />
      </span>
      <span className="gauge-value num">{bar.valueText}</span>
      {showRank && <span className="gauge-pct num">{bar.rank !== undefined ? fmtOrdinal(bar.rank, locale) : ''}</span>}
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

interface GroupGaugesProps {
  group: ResearchGroup;
  allGroups: ResearchGroup[];
  collabCountById: Map<string, number>;
  atlasMedianFwci: number;
  activeCriterion: GroupCriterionKey;
  locale: Locale;
  onOpenGlossary: () => void;
}

/** Six plain-language measures, each ranked among all groups. No overall score. */
export const GroupGauges: React.FC<GroupGaugesProps> = ({
  group,
  allGroups,
  collabCountById,
  atlasMedianFwci,
  activeCriterion,
  locale,
  onOpenGlossary
}) => {
  const es = locale === 'es';
  const max = useMemo(() => {
    const maxOf = (fn: (g: ResearchGroup) => number, floor: number) => Math.max(floor, ...allGroups.map(fn));
    return {
      fwci: maxOf((g) => g.metrics.fwci, 3.0),
      top10: maxOf((g) => g.metrics.top10Pct, 30),
      minMom: Math.min(-10, ...allGroups.map((g) => g.metrics.momentum3yPct)),
      maxMom: Math.max(40, ...allGroups.map((g) => g.metrics.momentum3yPct)),
      geoBreadth: maxOf((g) => g.metrics.geoBreadth, 20),
      collab: Math.max(10, ...allGroups.map((g) => collabCountById.get(g.id) ?? 0))
    };
  }, [allGroups, collabCountById]);

  const partners = collabCountById.get(group.id) ?? 0;
  const momSpan = Math.max(1, max.maxMom - max.minMom);
  const hint = (k: GroupCriterionKey) => GROUP_CRITERIA_LABELS[k][es ? 'hintEs' : 'hintEn'];
  const rank = (fn: (g: ResearchGroup) => number) => rankAmong(allGroups, group, fn);

  const bars: GaugeSpec[] = [
    {
      key: 'fwci',
      label: GROUP_CRITERIA_LABELS.fwci[locale],
      hint: hint('fwci'),
      valueText: fmtRatio(group.metrics.fwci, locale),
      barPct: (group.metrics.fwci / max.fwci) * 100,
      markPct: Math.min(100, (atlasMedianFwci / max.fwci) * 100),
      rank: rank((g) => g.metrics.fwci),
      highlight: activeCriterion === 'fwci'
    },
    {
      key: 'top10',
      label: GROUP_CRITERIA_LABELS.top10[locale],
      hint: hint('top10'),
      valueText: fmtPct(group.metrics.top10Pct, locale),
      barPct: (group.metrics.top10Pct / max.top10) * 100,
      rank: rank((g) => g.metrics.top10Pct),
      highlight: activeCriterion === 'top10'
    },
    {
      key: 'momentum3y',
      label: GROUP_CRITERIA_LABELS.momentum3y[locale],
      hint: hint('momentum3y'),
      valueText: `${fmtSigned(group.metrics.momentum3yPct, locale)}%${es ? '/año' : '/yr'}`,
      barPct: ((group.metrics.momentum3yPct - max.minMom) / momSpan) * 100,
      markPct: ((0 - max.minMom) / momSpan) * 100,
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
      valueText: `≈${fmtNum(group.metrics.geoBreadth, locale, 0)}`,
      barPct: (group.metrics.geoBreadth / max.geoBreadth) * 100,
      rank: rank((g) => g.metrics.geoBreadth),
      highlight: activeCriterion === 'geoBreadth'
    },
    {
      key: 'collabRate',
      label: GROUP_CRITERIA_LABELS.collabRate[locale],
      hint: hint('collabRate'),
      valueText: `${fmtNum(partners, locale)} ${es ? 'grupos' : 'groups'}`,
      barPct: (partners / max.collab) * 100,
      rank: rank((g) => collabCountById.get(g.id) ?? 0),
      highlight: activeCriterion === 'collabRate'
    }
  ];

  return (
    <>
      <div className="gauge-head" aria-hidden="true">
        <span />
        <span />
        <span />
        <span className="gauge-pct">{es ? 'puesto' : 'rank'}</span>
      </div>
      <ol className="gauge-list">
        {bars.map((bar) => (
          <GaugeRow key={bar.key} bar={bar} showRank locale={locale} />
        ))}
      </ol>
      <p className="gauge-footnote">
        {es
          ? `Puesto entre ${allGroups.length} grupos; no hay nota global. La marca fina es la mediana del atlas o el cero.`
          : `Rank among ${allGroups.length} groups; there is no overall score. The fine mark is the atlas median or zero.`}{' '}
        <button type="button" className="btn-link-subtle" onClick={onOpenGlossary}>
          {es ? '¿Qué significa cada cifra?' : 'What does each figure mean?'}
        </button>
      </p>
    </>
  );
};

interface PlaceGaugesProps {
  place: StudiedPlace;
  denominator: PlaceDenominator;
  locale: Locale;
  onOpenGlossary: () => void;
}

/** Attention against population, GDP and area (log scale, parity marked) and local authorship. */
export const PlaceGauges: React.FC<PlaceGaugesProps> = ({ place, denominator, locale, onOpenGlossary }) => {
  const t = COPY[locale];
  const es = locale === 'es';
  const hasPapers = place.papersStudied > 0;

  const obsWeighted = place.weightedPapers ?? place.papersStudied;
  const hasWeighted = place.weightedPapers !== undefined && Math.abs(place.weightedPapers - place.papersStudied) >= 0.5;
  const obsFmt = obsWeighted < 10 && hasWeighted ? fmtNum(obsWeighted, locale, 1) : fmtNum(Math.round(obsWeighted), locale);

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
          ? `Le corresponderían ~${fmtNum(expected, locale, expected < 10 ? 1 : 0)} trabajos; suma ${obsFmt}${hasWeighted ? ' trabajos equivalentes' : ''} (${fmtNum(place.papersStudied, locale)} menciones).`
          : `It would get ~${fmtNum(expected, locale, expected < 10 ? 1 : 0)} works; it has ${obsFmt}${hasWeighted ? ' weighted works' : ''} (${fmtNum(place.papersStudied, locale)} total mentions).`
        : undefined,
    valueText: hasPapers ? fmtRatio(ratio, locale) : '—',
    barPct: hasPapers ? logPos(ratio) : 0,
    markPct: PARITY_POS,
    highlight: denominator === key,
    flag: hasPapers && ratio < 0.5
  });

  const bars: GaugeSpec[] = [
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
    <>
      <ol className="gauge-list">
        {bars.map((bar) => (
          <GaugeRow key={bar.key} bar={bar} showRank={false} locale={locale} />
        ))}
      </ol>
      <p className="gauge-footnote">
        {es
          ? '1× (marca fina) es la atención que le toca por su peso en el mundo. Escala logarítmica.'
          : '1× (fine mark) is the attention its weight in the world predicts. Log scale.'}{' '}
        <button type="button" className="btn-link-subtle" onClick={onOpenGlossary}>
          {es ? '¿Cómo se calcula?' : 'How is it computed?'}
        </button>
      </p>
    </>
  );
};
