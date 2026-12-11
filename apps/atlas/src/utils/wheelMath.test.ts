import { describe, expect, it } from 'vitest';
import { SAMPLE_ATLAS_DATA } from '../data/sample-atlas';
import {
  computeArcGeometry,
  computeArcSlot,
  computePercentileRank,
  findTypeaheadMatch,
  shortestCircularDelta,
  sortGroupsByCriterion,
  sortPlacesByKey,
  stepSpring,
  wrapIndex
} from './wheelMath';

describe('wheelMath wrap-around and spring physics', () => {
  it('wraps positive and negative indices cleanly', () => {
    expect(wrapIndex(0, 10)).toBe(0);
    expect(wrapIndex(11, 10)).toBe(1);
    expect(wrapIndex(-1, 10)).toBe(9);
    expect(wrapIndex(-23, 10)).toBe(7);
    expect(wrapIndex(4, 0)).toBe(0);
  });

  it('computes shortest circular delta across wrap boundary', () => {
    expect(shortestCircularDelta(0, 9, 10)).toBe(-1);
    expect(shortestCircularDelta(9, 1, 10)).toBe(2);
    expect(shortestCircularDelta(2, 5, 10)).toBe(3);
    expect(shortestCircularDelta(5, 5, 10)).toBe(0);
  });

  it('converges critically damped spring to target without diverging', () => {
    let state = { position: 0, velocity: 12 };
    const target = 5;
    for (let i = 0; i < 240; i++) {
      state = stepSpring(state, target, 165, 25.8, 1 / 60);
    }
    expect(Math.abs(state.position - target)).toBeLessThan(0.01);
    expect(Math.abs(state.velocity)).toBeLessThan(0.05);
  });

  it('places centered wheel slot at arc apex with constant typography scale and smooth cosine fade', () => {
    const geom = computeArcGeometry(420, 720);
    const center = computeArcSlot(0, geom);
    const off = computeArcSlot(3, geom);
    const edge = computeArcSlot(11, geom);
    expect(center.angleDeg).toBe(0);
    expect(center.scale).toBe(1);
    expect(off.scale).toBe(1);
    expect(center.opacity).toBe(1);
    expect(center.visible).toBe(true);
    expect(off.opacity).toBeLessThan(center.opacity);
    expect(edge.opacity).toBeLessThan(0.05);
  });
});

describe('criterion sorting and typeahead', () => {
  it('sorts groups descending by numeric criteria and A-Z for alpha', () => {
    const byFwci = sortGroupsByCriterion(SAMPLE_ATLAS_DATA.groups, 'fwci');
    for (let i = 1; i < byFwci.length; i++) {
      expect(byFwci[i - 1].metrics.fwci).toBeGreaterThanOrEqual(byFwci[i].metrics.fwci);
    }

    const byMomentum = sortGroupsByCriterion(SAMPLE_ATLAS_DATA.groups, 'momentum3y');
    expect(byMomentum[0].metrics.momentum3yPct).toBeGreaterThanOrEqual(
      byMomentum[byMomentum.length - 1].metrics.momentum3yPct
    );

    const byAlpha = sortGroupsByCriterion(SAMPLE_ATLAS_DATA.groups, 'alpha');
    expect(byAlpha[0].shortName.localeCompare(byAlpha[byAlpha.length - 1].shortName)).toBeLessThan(0);
  });

  it('surfaces epistemic deserts first when sorting places by attentionGap', () => {
    const byGap = sortPlacesByKey(SAMPLE_ATLAS_DATA.places, 'attentionGap', 'population');
    expect(byGap[0].attentionPerPop).toBeLessThan(0.2);
    expect(byGap[0].attentionPerPop).toBeLessThanOrEqual(byGap[byGap.length - 1].attentionPerPop);
  });

  it('computes field percentile ranks in [0, 100]', () => {
    const vals = [1, 2, 3, 4, 5];
    expect(computePercentileRank(vals, 1)).toBe(0);
    expect(computePercentileRank(vals, 3)).toBe(50);
    expect(computePercentileRank(vals, 5)).toBe(100);
  });

  it('matches typeahead prefixes before substrings and tolerates spaces', () => {
    const labels = ['UCL CASA', 'MIT Senseable', 'ETH IVT', 'Mansueto / UChicago'];
    expect(findTypeaheadMatch(labels, 'mi', 0)).toBe(1);
    expect(findTypeaheadMatch(labels, 'ucl casa', 1)).toBe(0);
    expect(findTypeaheadMatch(labels, 'uclcasa', 1)).toBe(0);
    expect(findTypeaheadMatch(labels, 'uchicago', 0)).toBe(3);
    expect(findTypeaheadMatch(labels, 'zzz', 0)).toBe(-1);
  });
});
