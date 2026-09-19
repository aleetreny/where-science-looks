import { FUSION_MODEL } from "./fusion-model.generated.ts";
import { rankEvidence, percentileRank, validCount } from "./fusion.ts";
export { percentileRank } from "./fusion.ts";

import { RANKING_MODEL } from "./model.generated.ts";
import {
  type CorpusMemory,
  type Signals,
  SIGNAL_NAMES,
  burstScores,
  extractSignals,
} from "./signals.ts";
import type { Paper, Pulse, PulseLane, PulseReason, PulseTier } from "@/lib/types";

/**
 * Turning signals into the number the reader sees.
 *
 * The shape of this file follows what the study found, in order:
 *
 *  1. Compare inside a cohort, never across one. A paper's percentile among the
 *     papers filed beside it is meaningful; its raw score is not.
 *  2. Weigh the signals with coefficients that cannot cancel each other, so the
 *     score decomposes into contributions a person can read.
 *  3. Fuse the independent lanes by rank, not by score, so a missing lane
 *     degrades the ranking instead of breaking it.
 *  4. Rank papers with no author history separately and reserve room for them,
 *     because otherwise the board becomes a list of famous laboratories.
 *  5. Publish bands, not positions, because the order inside the head of the list is
 *     not stable enough to assert.
 */

/** What an external index adds once it has caught up with the preprint. */
export type Enrichment = {
  /** Citations already recorded. Zero and "not indexed yet" are different. */
  citations?: number;
  /** Length of the reference list. */
  references?: number;
};

export type { Pulse, PulseLane, PulseReason, PulseTier };

const WEIGHTS: Partial<Record<keyof Signals, number>> = RANKING_MODEL.weights;
const CALIBRATION = RANKING_MODEL.calibration;

export const RANKING_VERSION = "pulse-v2";
/** Share reserved inside each band, retained from the original model. */
export const NEWCOMER_QUOTA = 0.3;
const TIER_HEADLINE = 0.95;
const TIER_NOTABLE = 0.8;
export const MIN_ENRICHED = 8;

/** Historical metadata-study calibration; not a live fused-score probability. */
export function calibrate(percentile: number): number {
  const clamped = Math.min(Math.max(percentile, 0), 1);
  for (let i = 1; i < CALIBRATION.length; i += 1) {
    const [x0, y0] = CALIBRATION[i - 1];
    const [x1, y1] = CALIBRATION[i];
    if (clamped <= x1) {
      const span = x1 - x0;
      const t = span > 0 ? (clamped - x0) / span : 0;
      return y0 + t * (y1 - y0);
    }
  }
  return CALIBRATION[CALIBRATION.length - 1][1];
}

function tierFor(percentile: number): PulseTier {
  if (percentile >= TIER_HEADLINE) {
    return "headline";
  }
  return percentile >= TIER_NOTABLE ? "notable" : "rest";
}

function laneScores(
  signals: Signals[],
): { total: number[]; contributions: PulseReason[][] } {
  const percentiles = new Map<keyof Signals, number[]>();
  for (const name of SIGNAL_NAMES) {
    percentiles.set(name, percentileRank(signals.map((signal) => signal[name])));
  }
  const total = signals.map(() => 0);
  const contributions: PulseReason[][] = signals.map(() => []);
  for (const name of SIGNAL_NAMES) {
    const weight = WEIGHTS[name];
    if (weight === undefined) {
      continue;
    }
    const column = percentiles.get(name)!;
    for (let i = 0; i < signals.length; i += 1) {
      total[i] += weight * column[i];
      // Centred on the cohort median, so a contribution is positive exactly
      // when the paper is on the helpful side of its peers, which is what
      // makes it readable as a reason rather than an arbitrary quantity.
      contributions[i].push({ signal: name, contribution: weight * (column[i] - 0.5) });
    }
  }
  return { total, contributions };
}

/** Compare citation counts only within the same publication-age window.
 * Quiet disciplines can span years in a single feed; raw citations otherwise
 * reward time on the shelf. Fixed 28-day windows do not estimate a citation
 * growth curve or divide day-old counts by nearly zero exposure.
 */
function receptionEvidence(papers: Paper[], enrichment: Map<string, Enrichment>, asOf: number) {
  const buckets = new Map<number, number[]>();
  papers.forEach((paper, i) => {
    const age = (asOf - Date.parse(paper.published)) / 864e5;
    if (!Number.isFinite(age) || age < 0) return;
    const key = Math.floor(age / 28);
    buckets.set(key, [...(buckets.get(key) ?? []), i]);
  });
  const contributions = papers.map(() => 0);
  const coverage = papers.map(() => 0);
  for (const indices of buckets.values()) {
    const lane = rankEvidence(indices.map((i) => enrichment.get(papers[i].id)?.citations), MIN_ENRICHED);
    if (!lane) continue;
    indices.forEach((position, i) => {
      const ageDays = (asOf - Date.parse(papers[position].published)) / 864e5;
      const weight = ageDays >= FUSION_MODEL.minimumAgeDays ? FUSION_MODEL.receptionWeight : 1;
      contributions[position] = weight * lane.contributions[i];
      coverage[position] = lane.coverage;
    });
  }
  return { contributions, coverage };
}

/**
 * Score one cohort: papers that belong together, in practice one field's
 * snapshot. Returns pulses in the same order as the input.
 */
export function scoreCohort(
  papers: Paper[],
  memory: CorpusMemory,
  now: number,
  enrichment: Map<string, Enrichment> = new Map(),
  context: { category?: string; asOf?: string; bursts?: Map<string, number> } = {},
): Pulse[] {
  if (papers.length === 0) {
    return [];
  }
  const bursts = context.bursts ?? burstScores(memory, now);
  const signals = papers.map((paper) => extractSignals(paper, memory, bursts, now));
  const { total, contributions } = laneScores(signals);

  // Shift the arbitrary metadata scale above zero before ranking; only its
  // order is used. A constant metadata lane contributes nothing.
  const minimum = Math.min(...total);
  const metadata = rankEvidence(total.map((value) => value - minimum), 1);
  const references = rankEvidence(
    papers.map((paper) => {
      const value = enrichment.get(paper.id)?.references;
      return validCount(value) && value > 0 ? value : undefined;
    }), MIN_ENRICHED,
  );
  const asOf = context.asOf ? Date.parse(context.asOf) : Math.max(...papers.map((paper) => Date.parse(paper.published)));
  const reception = receptionEvidence(papers, enrichment, asOf);
  const fused = papers.map((_, i) =>
    (metadata?.contributions[i] ?? 0) +
    (references?.contributions[i] ?? 0) + reception.contributions[i],
  );

  // Papers whose authors are all unknown to the site are scored against each
  // other, not against papers with a track record: on author signals they are
  // all identical, so a shared pool would rank them by nothing at all and bury
  // them wholesale. The study measured that burial: hits from unknown authors
  // landed at the 49th percentile against the 88th for established ones.
  const newcomer = signals.map((signal) => signal.author_new_frac >= 1);
  const established = fused.map((value, i) => (newcomer[i] ? null : value));
  const outsiders = fused.map((value, i) => (newcomer[i] ? value : null));

  const percentileWithin = (pool: (number | null)[]): (number | null)[] => {
    const present = pool.filter((value): value is number => value !== null);
    if (present.length === 0) {
      return pool.map(() => null);
    }
    const ranked = percentileRank(present);
    let cursor = 0;
    return pool.map((value) => (value === null ? null : ranked[cursor++]));
  };

  const establishedPercentiles = percentileWithin(established);
  const outsiderPercentiles = percentileWithin(outsiders);

  return papers.map((_, i) => {
    const percentile =
      (newcomer[i] ? outsiderPercentiles[i] : establishedPercentiles[i]) ?? 0.5;
    const positive = contributions[i].filter((reason) => reason.contribution > 0);
    const positiveTotal = positive.reduce((sum, reason) => sum + reason.contribution, 0);
    const metadataContribution = Math.max(0, metadata?.contributions[i] ?? 0);
    const reasons: PulseReason[] = [
      ...positive.map((reason) => ({ ...reason, contribution: metadataContribution * reason.contribution / positiveTotal })),
      { signal: "references", contribution: references?.contributions[i] ?? 0 },
      { signal: "reception", contribution: reception.contributions[i] },
    ].filter((reason) => reason.contribution > 0)
      .sort((a, b) => b.contribution - a.contribution).slice(0, 3);
    const laneNames: PulseLane[] = ["signals"];
    if (references && validCount(enrichment.get(papers[i].id)?.references) && enrichment.get(papers[i].id)!.references! > 0) laneNames.push("references");
    if (reception.coverage[i] > 0 && validCount(enrichment.get(papers[i].id)?.citations)) laneNames.push("reception");
    return {
      score: Math.round(percentile * 100),
      percentile,
      tier: tierFor(percentile),
      modelVersion: RANKING_VERSION,
      cohort: context.category ?? papers[i].primaryCategory,
      cohortSize: papers.length,
      tieBreaker: papers[i].id,
      coverage: { references: references?.coverage ?? 0, reception: reception.coverage[i] },
      lanes: laneNames,
      newcomer: newcomer[i],
      reasons,
    };
  });
}

/**
 * Order a scored list for display, reserving `quota` of the positions for
 * papers with no author history.
 *
 * Nothing is scored more generously inside either lane; the reservation only
 * stops one lane from taking every slot. Measured cost: 0.03 AUC and 6% of
 * lift@10, against outsider hits moving from the 49th percentile to the 73rd,
 * and recall@25 went slightly *up*, because the reserved slots displaced
 * mediocre papers from well-known groups.
 */
export function interleave<T>(
  items: T[],
  isNewcomer: (item: T) => boolean,
  rank: (item: T) => number,
  quota = NEWCOMER_QUOTA,
): T[] {
  const byRank = (a: T, b: T) => rank(b) - rank(a);
  const established = items.filter((item) => !isNewcomer(item)).sort(byRank);
  const fresh = items.filter(isNewcomer).sort(byRank);
  const out: T[] = [];
  let i = 0;
  let j = 0;
  while (i < established.length || j < fresh.length) {
    const takeFresh =
      j < fresh.length &&
      (i >= established.length || (out.length + 1) * quota > j + 0.5);
    out.push(takeFresh ? fresh[j++] : established[i++]);
  }
  return out;
}

const BAND_ORDER: PulseTier[] = ["headline", "notable", "rest"];

/**
 * Final display order: band first, newcomer reservation inside each band.
 *
 * The two mechanisms have to compose in this order. Interleaving across the
 * whole list instead lets a newcomer that is top-of-its-own-lane land between
 * two established papers from a lower band, and the reader sees the section
 * headings oscillate ("Front page", "Notable", "Front page" again), which
 * looks like a bug and is indistinguishable from one. Banding first keeps each
 * heading appearing exactly once while the reservation still holds inside it.
 */
export function orderByPulse<T>(items: T[], pulseOf: (item: T) => Pulse | undefined): T[] {
  const unscored = items.filter((item) => !pulseOf(item));
  const ordered = BAND_ORDER.flatMap((band) =>
    interleave(
      items.filter((item) => pulseOf(item)?.tier === band)
        .sort((a, b) => (pulseOf(a)?.tieBreaker ?? "").localeCompare(pulseOf(b)?.tieBreaker ?? "")),
      (item) => pulseOf(item)?.newcomer ?? false,
      (item) => pulseOf(item)?.percentile ?? (pulseOf(item)?.score ?? 0) / 100,
    ),
  );
  return [...ordered, ...unscored];
}

/** Historical metadata fit only. Not validation of the live fused ranker. */
export const MODEL_INFO = {
  auc: RANKING_MODEL.validation.auc,
  aucLow: RANKING_MODEL.validation.aucLow,
  aucHigh: RANKING_MODEL.validation.aucHigh,
  liftAt10: RANKING_MODEL.validation.liftAt10,
  papers: RANKING_MODEL.trainedOn.papers,
  positives: RANKING_MODEL.trainedOn.positives,
};
