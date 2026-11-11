// «Вход» = house lights: where the light, the wordmark and its reflection stand on a screen of a given size (pure: the
// tests run it in node). Points from the top left of the screen, the status bar included (`top` is its height).

/** The wordmark's proportions: height over width, and its cap line and baseline as shares of its height. */
export type WordmarkMetrics = { ratio: number; capTop: number; baseline: number };
type Box = { left: number; top: number; width: number; height: number };

/** The cone picture's floor line, as a share of its height (STAGE_IMAGES.spotCone). */
const CONE_FLOOR = 0.8;
/** How many bands the wordmark's reflection on the floor is drawn in, each fainter than the last. */
export const REFLECTION_BANDS = 8;

/**
 * The house-lights stage above the form: the wordmark standing on the floor line, the cone of light coming down onto it
 * and the pool it makes there, the wordmark's reflection on the floor, the one line under it. The wordmark is as wide as
 * the screen allows (at most 420) with a gutter of 22 (18 under 360 pt); on a short phone (under 760 pt) it is smaller and
 * the stage tighter, so the whole form and its button stand under it without scrolling (320 × 568 included).
 */
export function houseLayout(width: number, top: number, wordmark: WordmarkMetrics, screenHeight = 844) {
  const narrow = width < 360;
  const short = screenHeight < 760;
  const tight = narrow || short;
  const gutter = narrow ? 18 : 22;
  const markWidth = Math.min(420, width - gutter * 2, short ? Math.max(180, screenHeight - 470) : Infinity);
  const markHeight = markWidth * wordmark.ratio;
  // The language button sits under the clock at the right; the wordmark starts below it.
  const mark: Box = { left: (width - markWidth) / 2, top: top + (tight ? 44 : 72), width: markWidth, height: markHeight };
  const floor = mark.top + markHeight * wordmark.baseline + 1;
  const reflection = { top: floor, height: Math.round(markHeight * 0.46), band: Math.max(1, Math.round((markHeight * 0.46) / REFLECTION_BANDS)) };
  const cone: Box = { left: 0, top: 0, width, height: floor / CONE_FLOOR };
  const poolWidth = width * 1.2;
  const pool: Box = { left: (width - poolWidth) / 2, top: floor - poolWidth * 0.11, width: poolWidth, height: poolWidth * 0.22 };
  const lineTop = reflection.top + reflection.height + (tight ? 8 : 16);
  // The line (two short sentences, at most two lines) and the air under it: the form follows at once.
  return { gutter, mark, floor, reflection, cone, pool, lineTop, height: lineTop + (tight ? 56 : 72) };
}
