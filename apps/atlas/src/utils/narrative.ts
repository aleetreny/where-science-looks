/**
 * Plain-language layer of the atlas.
 *
 * Every sentence here is derived deterministically from the real numbers
 * in the dataset; nothing is hand-written per group or per country.
 */
import type {
  GroupCriterionKey,
  Locale,
  OdFlow,
  PlaceDenominator,
  ResearchGroup,
  StudiedPlace
} from '../types/atlas';

const NUM_LOCALE: Record<Locale, string> = { es: 'es-ES', en: 'en-GB' };

/** Locale-aware number: 1,9 in Spanish, 1.9 in English. */
export function fmtNum(value: number, locale: Locale, digits = 0): string {
  return value.toLocaleString(NUM_LOCALE[locale], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

/** A ratio such as 1.88 -> "1,9×" (two decimals under 0.1 so tiny ratios never read as 0). */
export function fmtRatio(value: number, locale: Locale): string {
  const digits = value > 0 && value < 0.1 ? 2 : value < 10 ? 1 : 0;
  return `${fmtNum(value, locale, digits)}×`;
}

export function fmtPct(value: number, locale: Locale, digits = 0): string {
  return `${fmtNum(value, locale, digits)}%`;
}

export function fmtSigned(value: number, locale: Locale, digits = 0): string {
  const rounded = Number(value.toFixed(digits));
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${fmtNum(Math.abs(rounded), locale, digits)}`;
}

/** Ordinal rank where 1 = the highest value. Ties share the better rank. */
export function rankAmong<T>(items: T[], item: T, value: (x: T) => number): number {
  const v = value(item);
  let higher = 0;
  for (const other of items) {
    if (value(other) > v + 1e-9) higher += 1;
  }
  return higher + 1;
}

export function placeName(place: StudiedPlace, locale: Locale): string {
  return locale === 'es' ? place.nameEs : place.name;
}

const REGION_ES: Record<string, string> = {
  Africa: 'África',
  'Asia-Pacific': 'Asia-Pacífico',
  'Continental Europe': 'Europa continental',
  'Latin America': 'América Latina',
  'North America': 'Norteamérica',
  'UK & Ireland': 'Reino Unido e Irlanda',
  'East Asia & Pacific': 'Asia oriental y Pacífico',
  'Europe & Central Asia': 'Europa y Asia central',
  'Latin America & Caribbean': 'América Latina y Caribe',
  'Middle East & North Africa': 'Oriente Medio y Norte de África',
  'Middle East, North Africa, Afghanistan & Pakistan':
    'Oriente Medio, Norte de África, Afganistán y Pakistán',
  'South Asia': 'Asia meridional',
  'Sub-Saharan Africa': 'África subsahariana',
  Global: 'Global'
};

export function regionLabel(region: string, locale: Locale): string {
  return locale === 'es' ? REGION_ES[region] ?? region : region;
}

const THEME_ES_TO_EN: Record<string, string> = {
  'Economía urbana y vivienda': 'Urban economics & housing',
  'Movilidad y transporte': 'Mobility & transport',
  'Demografía y migración': 'Demography & migration',
  'Complejidad y redes espaciales': 'Spatial complexity & networks',
  'SIG, GeoIA y teledetección': 'GIS, GeoAI & remote sensing',
  'Planificación y sostenibilidad': 'Planning & sustainability',
  'Clima urbano y riesgos': 'Urban climate & hazards',
  'Desigualdad espacial y salud': 'Spatial inequality & health'
};

/** Place themes arrive as Spanish labels from the pipeline; translate the known ones. */
export function themeLabel(label: string, locale: Locale): string {
  return locale === 'en' ? THEME_ES_TO_EN[label] ?? label : label;
}

/** Joins names as "A y B" / "A, B y C" (or "and"). */
export function joinNames(names: string[], locale: Locale): string {
  const and = locale === 'es' ? ' y ' : ' and ';
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')}${and}${names[names.length - 1]}`;
}

export interface GroupGeography {
  flows: OdFlow[];
  totalGeoPapers: number;
  domesticPapers: number;
  domesticSharePct: number;
  countriesCount: number;
}

export function fmtOrdinal(rank: number, locale: Locale): string {
  if (locale === 'es') return `${rank}.º`;
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1:
      return `${rank}st`;
    case 2:
      return `${rank}nd`;
    case 3:
      return `${rank}rd`;
    default:
      return `${rank}th`;
  }
}

export function groupGeography(
  groupId: string,
  odFlows: OdFlow[],
  backendDomesticSharePct?: number
): GroupGeography {
  const flows = odFlows
    .filter((f) => f.groupId === groupId)
    .sort((a, b) => b.papers - a.papers);
  const totalGeoPapers = flows.reduce((acc, f) => acc + f.papers, 0);
  const domesticPapers = flows.filter((f) => f.isLocal).reduce((acc, f) => acc + f.papers, 0);
  const domesticSharePct =
    backendDomesticSharePct !== undefined && Number.isFinite(backendDomesticSharePct)
      ? backendDomesticSharePct
      : totalGeoPapers > 0
        ? (domesticPapers / totalGeoPapers) * 100
        : 0;
  return {
    flows,
    totalGeoPapers,
    domesticPapers,
    domesticSharePct,
    countriesCount: flows.length
  };
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Below this many articles a citation median is still noisy, and we say so. */
export const SMALL_SAMPLE_ARTICLES = 100;

/**
 * One or two sentences that tell a first-time reader what this group studies
 * and how its citation impact compares, e.g.
 * "Estudia sobre todo Reino Unido y Estados Unidos, entre 12 países. Sus artículos
 *  se citan 1,9× la media mundial de su campo (mediana del atlas: 2,5×)."
 */
export function groupSynthesis(
  group: ResearchGroup,
  geo: GroupGeography,
  placeById: Map<string, StudiedPlace>,
  atlasMedianFwci: number,
  locale: Locale
): string {
  const es = locale === 'es';
  const names = geo.flows
    .slice(0, 2)
    .map((f) => placeById.get(f.placeId))
    .filter((p): p is StudiedPlace => Boolean(p))
    .map((p) => placeName(p, locale));

  let where: string;
  if (geo.flows.length === 0 || names.length === 0) {
    where = es
      ? 'Ninguno de sus trabajos tiene un lugar de estudio detectado.'
      : 'None of its works has a detected study location.';
  } else {
    const topShare = geo.totalGeoPapers > 0 ? (geo.flows[0].papers / geo.totalGeoPapers) * 100 : 0;
    const n = geo.countriesCount;
    if (topShare >= 60 || names.length === 1) {
      where = es
        ? `Estudia sobre todo ${names[0]} (${fmtPct(topShare, locale)} de sus trabajos con lugar)${n > 1 ? `, entre ${n} países` : ''}.`
        : `It mostly studies ${names[0]} (${fmtPct(topShare, locale)} of its geolocated works)${n > 1 ? `, across ${n} countries` : ''}.`;
    } else {
      where = es
        ? `Estudia sobre todo ${joinNames(names, locale)}, entre ${n} países.`
        : `It mostly studies ${joinNames(names, locale)}, across ${n} countries.`;
    }
  }

  const fwci = group.metrics.fwci;
  const cmp =
    fwci > atlasMedianFwci * 1.05
      ? es
        ? 'por encima de'
        : 'above'
      : fwci < atlasMedianFwci * 0.95
        ? es
          ? 'por debajo de'
          : 'below'
        : es
          ? 'en línea con'
          : 'in line with';
  let impact = es
    ? `Sus artículos se citan ${fmtRatio(fwci, locale)} la media mundial de su campo, ${cmp} la mediana del atlas (${fmtRatio(atlasMedianFwci, locale)}).`
    : `Its articles are cited ${fmtRatio(fwci, locale)} the world average for their field, ${cmp} the atlas median (${fmtRatio(atlasMedianFwci, locale)}).`;
  if (group.articlesCount < SMALL_SAMPLE_ARTICLES) {
    impact += es
      ? ` Muestra pequeña: ${group.articlesCount} artículos.`
      : ` Small sample: ${group.articlesCount} articles.`;
  }
  return `${where} ${impact}`;
}

const DENOM_PHRASE: Record<Exclude<PlaceDenominator, 'localShare'>, { es: string; en: string }> = {
  population: { es: 'por su población', en: 'for its population' },
  gdp: { es: 'por su peso económico (PIB)', en: 'for its economic weight (GDP)' },
  area: { es: 'por su superficie', en: 'for its land area' }
};

function attentionFor(place: StudiedPlace, d: Exclude<PlaceDenominator, 'localShare'>) {
  if (d === 'gdp') return { ratio: place.attentionPerGdp, expected: place.expectedGdp };
  if (d === 'area') return { ratio: place.attentionPerArea, expected: place.expectedArea };
  return { ratio: place.attentionPerPop, expected: place.expectedPop };
}

/** "le corresponderían ~112; tiene 2" style counterfactual clause (uses fractional weighted papers aligned with expected). */
function expectedClause(
  observedWeighted: number,
  expected: number | undefined,
  locale: Locale,
  isWeighted: boolean
): string {
  if (expected === undefined || expected <= 0) return '';
  const exp = expected < 10 ? fmtNum(expected, locale, 1) : fmtNum(expected, locale);
  const obs = observedWeighted < 10 && isWeighted ? fmtNum(observedWeighted, locale, 1) : fmtNum(Math.round(observedWeighted), locale);
  if (isWeighted) {
    return locale === 'es'
      ? `: ${obs} trabajos equivalentes frente a ~${exp} esperados`
      : `: ${obs} weighted works against ~${exp} expected`;
  }
  return locale === 'es'
    ? `: ${obs} trabajos frente a ~${exp} esperados`
    : `: ${obs} works against ~${exp} expected`;
}

/**
 * One sentence on attention, one on who writes about the place, e.g.
 * "Yemen recibe el 1% de la atención científica que le correspondería por su población:
 *  2 trabajos frente a ~112 esperados. 1 de los 2 lo firman grupos del propio país."
 */
export function placeSynthesis(
  place: StudiedPlace,
  denominator: PlaceDenominator,
  locale: Locale
): string {
  const es = locale === 'es';
  const name = placeName(place, locale);
  if (place.papersStudied <= 0) {
    return es
      ? `Ningún trabajo geolocalizado del corpus estudia ${name}.`
      : `No geolocated work in the corpus studies ${name}.`;
  }

  const d = denominator === 'localShare' ? 'population' : denominator;
  const { ratio, expected } = attentionFor(place, d);
  const phrase = DENOM_PHRASE[d][locale];
  const hasWeighted = place.weightedPapers !== undefined && Math.abs(place.weightedPapers - place.papersStudied) >= 0.5;
  const obsForExpected = place.weightedPapers ?? place.papersStudied;
  const counter = expectedClause(obsForExpected, expected, locale, hasWeighted);

  let attention: string;
  if (ratio < 0.95) {
    const pct = ratio * 100;
    const pctText = pct < 1 ? (es ? 'menos del 1%' : 'under 1%') : fmtPct(pct, locale);
    attention = es
      ? `${name} recibe ${pct < 1 ? pctText : `el ${pctText}`} de la atención científica que le correspondería ${phrase}${counter}.`
      : `${name} gets ${pctText} of the scientific attention it would get ${phrase}${counter}.`;
  } else if (ratio > 1.05) {
    attention = es
      ? `${name} recibe ${fmtRatio(ratio, locale)} la atención científica que le correspondería ${phrase}${counter}.`
      : `${name} gets ${fmtRatio(ratio, locale)} the scientific attention it would get ${phrase}${counter}.`;
  } else {
    attention = es
      ? `${name} recibe aproximadamente la atención científica que le corresponde ${phrase}.`
      : `${name} gets roughly the scientific attention it would get ${phrase}.`;
  }

  let authorship: string;
  if (place.papersStudied < 5) {
    authorship = es
      ? `${fmtNum(place.localPapers, locale)} de ${fmtNum(place.papersStudied, locale)} los firman grupos del propio país.`
      : `${fmtNum(place.localPapers, locale)} of ${fmtNum(place.papersStudied, locale)} are written by local groups.`;
  } else {
    const ext = Math.max(0, 100 - place.localSharePct);
    authorship =
      ext >= 50
        ? es
          ? `El ${fmtPct(ext, locale)} de esos trabajos los firman grupos de fuera del país.`
          : `${fmtPct(ext, locale)} of them are written by groups from abroad.`
        : es
          ? `El ${fmtPct(place.localSharePct, locale)} de esos trabajos los firman grupos del propio país.`
          : `${fmtPct(place.localSharePct, locale)} of them are written by local groups.`;
  }
  return `${attention} ${authorship}`;
}

/** Short tooltip / list form of attention: "1% de lo esperado" or "4,2× lo esperado". */
export function attentionShort(ratio: number, locale: Locale): string {
  if (ratio < 0.95) {
    const pct = ratio * 100;
    const pctText = pct < 1 ? '<1%' : fmtPct(pct, locale);
    return locale === 'es' ? `${pctText} de lo esperado` : `${pctText} of expected`;
  }
  if (ratio > 1.05) {
    return locale === 'es'
      ? `${fmtRatio(ratio, locale)} lo esperado`
      : `${fmtRatio(ratio, locale)} expected`;
  }
  return locale === 'es' ? 'en paridad' : 'at parity';
}

/** The pipeline counts a group's "recent" works from this rolling 90-day cutoff (atlas_pipeline/04). */
export const RECENT_SINCE_ISO = '2026-09-01';

const SHORT_MONTHS_ES = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.'];
const SHORT_MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function recentSinceLabel(locale: Locale, cutoffIso: string = RECENT_SINCE_ISO): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(cutoffIso || RECENT_SINCE_ISO);
  if (!m) {
    return locale === 'es' ? 'desde el 1 sep. 2026' : 'since 1 Sep 2026';
  }
  const yr = m[1];
  const mo = Math.max(0, Math.min(11, Number(m[2]) - 1));
  const day = Number(m[3]);
  return locale === 'es'
    ? `desde el ${day} ${SHORT_MONTHS_ES[mo]} ${yr}`
    : `since ${day} ${SHORT_MONTHS_EN[mo]} ${yr}`;
}

/** Spanish country name from ISO3 when the place record is absent; English fallback. */
export function countryNameFromIso3(
  iso3: string,
  fallback: string,
  locale: Locale,
  esNames: Record<string, string>
): string {
  return locale === 'es' ? esNames[iso3] ?? fallback : fallback;
}

/** Locale-aware value of one group criterion, as shown on the dial and the map. */
export function criterionValueText(
  group: ResearchGroup,
  criterion: GroupCriterionKey,
  locale: Locale,
  collabPartners?: number
): string {
  const m = group.metrics;
  switch (criterion) {
    case 'fwci':
      return fmtRatio(m.fwci, locale);
    case 'top10':
      return fmtPct(m.top10Pct, locale);
    case 'momentum3y':
      return `${fmtSigned(m.momentum3yPct, locale)}%`;
    case 'openScience':
      return fmtPct(m.openSciencePct, locale);
    case 'geoBreadth':
      return fmtNum(m.geoBreadth, locale, 1);
    case 'perAuthor':
      return fmtNum(m.perAuthor, locale, 1);
    case 'collabRate':
      return collabPartners !== undefined
        ? `${collabPartners}`
        : fmtPct(m.collabRatePct, locale);
    case 'alpha':
      return '';
  }
}

/** One plain sentence explaining a criterion value, for tooltips. */
export function criterionValueTitle(
  group: ResearchGroup,
  criterion: GroupCriterionKey,
  locale: Locale,
  collabPartners?: number
): string {
  const es = locale === 'es';
  const m = group.metrics;
  switch (criterion) {
    case 'fwci':
      return es
        ? `Sus artículos se citan ${fmtRatio(m.fwci, locale)} la media mundial de su campo`
        : `Its articles are cited ${fmtRatio(m.fwci, locale)} the world average for their field`;
    case 'top10':
      return es
        ? `${fmtPct(m.top10Pct, locale)} de sus artículos están en el 10% más citado`
        : `${fmtPct(m.top10Pct, locale)} of its articles are in the top 10% most cited`;
    case 'momentum3y':
      return es
        ? `Su producción cambia ${fmtSigned(m.momentum3yPct, locale)}% al año (2024–26 frente a 2021–23)`
        : `Its output changes ${fmtSigned(m.momentum3yPct, locale)}% a year (2024–26 vs. 2021–23)`;
    case 'openScience':
      return es
        ? `${fmtPct(m.openSciencePct, locale)} de sus trabajos se leen gratis`
        : `${fmtPct(m.openSciencePct, locale)} of its works are free to read`;
    case 'geoBreadth':
      return es
        ? `Tan diverso como estudiar ${fmtNum(m.geoBreadth, locale, 1)} países a partes iguales`
        : `As diverse as studying ${fmtNum(m.geoBreadth, locale, 1)} countries equally`;
    case 'perAuthor':
      return '';
    case 'collabRate':
      return es
        ? `Ha firmado trabajos con ${collabPartners ?? '?'} de los otros grupos del atlas`
        : `Has co-authored with ${collabPartners ?? '?'} of the other atlas groups`;
    case 'alpha':
      return '';
  }
}

/* ------------------------------------------------------------------
 * First-glance layer: one short, everyday sentence per selection.
 * Used on the floating card over the map; the long synthesis above
 * stays for the full profile.
 * ------------------------------------------------------------------ */

/**
 * "Estudia sobre todo Estados Unidos y Reino Unido (15 países en total).
 *  Se cita 5,2× la media mundial."
 */
export function groupOneLiner(
  group: ResearchGroup,
  geo: GroupGeography,
  placeById: Map<string, StudiedPlace>,
  locale: Locale
): string {
  const es = locale === 'es';
  const names = geo.flows
    .slice(0, 2)
    .map((f) => placeById.get(f.placeId))
    .filter((p): p is StudiedPlace => Boolean(p))
    .map((p) => placeName(p, locale));
  const n = geo.countriesCount;

  let where: string;
  if (names.length === 0) {
    where = es ? 'Sus trabajos no indican un país de estudio.' : 'Its works name no country of study.';
  } else if (n === 1) {
    where = es ? `Estudia solo ${names[0]}.` : `It studies only ${names[0]}.`;
  } else {
    const top = geo.totalGeoPapers > 0 ? geo.flows[0].papers / geo.totalGeoPapers : 0;
    const lead = top >= 0.6 || names.length === 1 ? names[0] : joinNames(names, locale);
    where = es
      ? `Estudia sobre todo ${lead} (${n} países en total).`
      : `It mostly studies ${lead} (${n} countries in all).`;
  }

  const fwci = group.metrics.fwci;
  let cited = es
    ? `Se cita ${fmtRatio(fwci, locale)} la media mundial`
    : `It is cited ${fmtRatio(fwci, locale)} the world average`;
  if (group.articlesCount < SMALL_SAMPLE_ARTICLES) {
    cited += es
      ? ` (con solo ${fmtNum(group.articlesCount, locale)} artículos)`
      : ` (from only ${fmtNum(group.articlesCount, locale)} articles)`;
  }
  return `${where} ${cited}.`;
}

export type PlaceStatusTone = 'low' | 'fair' | 'high' | 'none';

/** A two- or three-word verdict next to a country's name. */
export function placeStatus(
  place: StudiedPlace,
  denominator: PlaceDenominator,
  locale: Locale
): { label: string; tone: PlaceStatusTone } {
  const es = locale === 'es';
  if (place.papersStudied <= 0) {
    return { label: es ? 'Sin estudiar' : 'Not studied', tone: 'none' };
  }
  if (denominator === 'localShare') {
    if (place.localSharePct < 25) return { label: es ? 'Estudiado desde fuera' : 'Studied from abroad', tone: 'low' };
    if (place.localSharePct > 60) return { label: es ? 'Estudiado desde dentro' : 'Studied from within', tone: 'high' };
    return { label: es ? 'Dentro y fuera' : 'Within and abroad', tone: 'fair' };
  }
  const ratio = attentionFor(place, denominator).ratio;
  if (ratio < 0.5) return { label: es ? 'Muy poco estudiado' : 'Barely studied', tone: 'low' };
  if (ratio < 0.92) return { label: es ? 'Poco estudiado' : 'Under-studied', tone: 'low' };
  if (ratio <= 1.65) return { label: es ? 'Lo esperado' : 'As expected', tone: 'fair' };
  return { label: es ? 'Muy estudiado' : 'Heavily studied', tone: 'high' };
}

/**
 * "Recibe el 1% de la atención que le tocaría por su población
 *  (2 trabajos frente a ~112)."
 */
export function placeOneLiner(
  place: StudiedPlace,
  denominator: PlaceDenominator,
  locale: Locale
): string {
  const es = locale === 'es';
  const name = placeName(place, locale);
  if (place.papersStudied <= 0) {
    return es
      ? `Ningún trabajo del atlas estudia ${name}.`
      : `No work in the atlas studies ${name}.`;
  }
  const papers = fmtNum(place.papersStudied, locale);

  if (denominator === 'localShare') {
    const ext = Math.max(0, 100 - place.localSharePct);
    return ext >= 50
      ? es
        ? `El ${fmtPct(ext, locale)} de lo que se publica sobre ${name} lo firman grupos de fuera (${papers} trabajos).`
        : `${fmtPct(ext, locale)} of what is published on ${name} is written from abroad (${papers} works).`
      : es
        ? `El ${fmtPct(place.localSharePct, locale)} de lo que se publica sobre ${name} lo firman grupos del propio país (${papers} trabajos).`
        : `${fmtPct(place.localSharePct, locale)} of what is published on ${name} is written by local groups (${papers} works).`;
  }

  const { ratio, expected } = attentionFor(place, denominator);
  const by = {
    population: { es: 'por su población', en: 'for its population' },
    gdp: { es: 'por su economía', en: 'for its economy' },
    area: { es: 'por su tamaño', en: 'for its size' }
  }[denominator][locale];
  const obsForExpected = place.weightedPapers ?? place.papersStudied;
  const hasWeighted = place.weightedPapers !== undefined && Math.abs(place.weightedPapers - place.papersStudied) >= 0.5;
  const obsLabel = hasWeighted
    ? obsForExpected < 10
      ? fmtNum(obsForExpected, locale, 1)
      : fmtNum(Math.round(obsForExpected), locale)
    : papers;
  const exp =
    expected !== undefined && expected > 0
      ? expected < 10
        ? fmtNum(expected, locale, 1)
        : fmtNum(expected, locale)
      : null;
  const vs = exp
    ? es
      ? ` (${obsLabel}${hasWeighted ? ' eq.' : ''} trabajos frente a ~${exp})`
      : ` (${obsLabel}${hasWeighted ? ' weighted' : ''} works against ~${exp})`
    : '';

  if (ratio < 0.95) {
    const pct = ratio * 100;
    const share = pct < 1 ? (es ? 'menos del 1%' : 'under 1%') : es ? `el ${fmtPct(pct, locale)}` : fmtPct(pct, locale);
    return es
      ? `Recibe ${share} de la atención que le tocaría ${by}${vs}.`
      : `It gets ${share} of the attention it would get ${by}${vs}.`;
  }
  if (ratio > 1.05) {
    return es
      ? `Recibe ${fmtRatio(ratio, locale)} la atención que le tocaría ${by}${vs}.`
      : `It gets ${fmtRatio(ratio, locale)} the attention it would get ${by}${vs}.`;
  }
  return es
    ? `Recibe más o menos la atención que le toca ${by} (${papers} trabajos).`
    : `It gets about the attention it should ${by} (${papers} works).`;
}

/** Where a paper can be read: its DOI, or its OpenAlex record. */
export function paperUrl(paper: { doi: string; id: string }): string | undefined {
  if (paper.doi) return `https://doi.org/${paper.doi}`;
  if (/^https?:\/\//.test(paper.id)) return paper.id;
  return undefined;
}
