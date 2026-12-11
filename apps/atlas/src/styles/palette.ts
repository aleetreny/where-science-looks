/**
 * Atlas palette, shared by SVG drawing code and the stylesheet.
 *
 * The plate is grey stone and graphite. The single accent is uguisu,
 * the dull olive of a bush warbler's back, and it only ever marks
 * the selected item and places science overlooks.
 *
 * The choropleth is a two-sided print plate: uguisu ink deepens where
 * attention falls below parity, graphite ink deepens where it exceeds it,
 * and parity itself is left as bare stone.
 */

export const INK = {
  graphite: '#2B2D2A',
  slate: '#5E605A',
  ash: '#8E8F88',
  hairline: '#C8C8C0',
  stone: '#DADAD3',
  ground: '#E8E8E3',
  sheet: '#F1F1EC',
  uguisu: '#6F6B2E',
  uguisuDeep: '#4F4C1E'
} as const;

/**
 * One graphite ramp for "more attention", shared by both maps: the countries a
 * group studies (Groups) and the over-studied side of the attention plate (Places).
 */
export const GRAPHITE_RAMP = ['#D5D4CB', '#B3B3AB', '#8E8F88', '#5E605A'] as const;

/** Countries with no studied-place record in the corpus */
export const NO_DATA_FILL = '#E3E3DD';

export interface ScaleStep {
  /** upper bound (exclusive) of this step; Infinity for the last */
  max: number;
  fill: string;
  labelEs: string;
  labelEn: string;
}

/** Attention ratio vs. population / GDP / area. Parity = 1.00×. */
export const ATTENTION_SCALE: ScaleStep[] = [
  { max: 0.22, fill: '#7A7640', labelEs: '< 0.2×', labelEn: '< 0.2×' },
  { max: 0.52, fill: '#9E9A6A', labelEs: '0.2–0.5', labelEn: '0.2–0.5' },
  { max: 0.92, fill: '#C2C0A0', labelEs: '0.5–0.9', labelEn: '0.5–0.9' },
  { max: 1.65, fill: GRAPHITE_RAMP[0], labelEs: 'paridad', labelEn: 'parity' },
  { max: 3.0, fill: GRAPHITE_RAMP[1], labelEs: '1.6–3', labelEn: '1.6–3' },
  { max: 6.0, fill: GRAPHITE_RAMP[2], labelEs: '3–6', labelEn: '3–6' },
  { max: Infinity, fill: GRAPHITE_RAMP[3], labelEs: '> 6×', labelEn: '> 6×' }
];

/** Share of papers about a place written by local authors. */
export const LOCAL_SHARE_SCALE: ScaleStep[] = [
  { max: 24, fill: '#7A7640', labelEs: '< 24%', labelEn: '< 24%' },
  { max: 42, fill: '#A9A678', labelEs: '24–42', labelEn: '24–42' },
  { max: 60, fill: GRAPHITE_RAMP[0], labelEs: '42–60', labelEn: '42–60' },
  { max: 72, fill: GRAPHITE_RAMP[1], labelEs: '60–72', labelEn: '60–72' },
  { max: 85, fill: GRAPHITE_RAMP[2], labelEs: '72–85', labelEn: '72–85' },
  { max: Infinity, fill: GRAPHITE_RAMP[3], labelEs: '> 85%', labelEn: '> 85%' }
];

export function pickStep(scale: ScaleStep[], value: number): ScaleStep {
  return scale.find((s) => value < s.max) ?? scale[scale.length - 1];
}
