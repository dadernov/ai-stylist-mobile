// The stage's pure maths (no React Native: tests/stage-collection.cjs runs it in node): exit numbers and the scrubber's scale.

/** Inter Tight 900, measured: a digit's advance and height, and the tracking the numbers are set with (em). */
export const DIGIT_ADVANCE = 0.707;
export const DIGIT_HEIGHT = 0.728;
export const TRACKING = -0.06;
/** With line height = font size the digits run from 0.1355 em to 0.8635 em of the box (the face's box is centred). */
export const DIGIT_TOP = 0.1355;
export const DIGIT_BASELINE = 0.8635;

/** An exit number as shown: zero-padded to two digits (three for a collection of a hundred or more). */
export const formatExit = (n: number, total = 0) => String(Math.max(0, Math.round(n))).padStart(Math.max(2, String(Math.max(0, total)).length), '0');

/**
 * The size of an exit number: the largest font whose digits are at most `height` tall and the whole number at most
 * `maxWidth` wide. Returns the font size, the box (width × fontSize) and where the digits' top and baseline fall in it.
 */
export function exitNumberMetrics(text: string, height: number, maxWidth: number) {
  const n = Math.max(1, text.length);
  const em = n * DIGIT_ADVANCE + (n - 1) * TRACKING;
  const fontSize = Math.max(8, Math.min(height / DIGIT_HEIGHT, maxWidth / em));
  return { fontSize, width: Math.ceil(fontSize * em), height: Math.ceil(fontSize), digitTop: fontSize * DIGIT_TOP, baseline: fontSize * DIGIT_BASELINE };
}

/** Where scale index i sits along a scale `width` wide with `count` numbers. */
export const scaleX = (i: number, count: number, width: number) => (count <= 1 ? width / 2 : (i * (width - 2)) / (count - 1) + 1);

/** The numbers printed under the scale: 01, every `step`-th and the last, none closer than `gap` pt to another or to `avoid`. */
export function scaleLabels(count: number, width: number, avoid: number | null, gap = 24) {
  if (count <= 0) return [];
  const step = count <= 6 ? 1 : Math.max(2, Math.round(count / 4));
  const wanted = [0];
  for (let n = step; n < count - 1; n += step) wanted.push(n - 1 < 1 ? n : n - 1);
  if (count > 1) wanted.push(count - 1);
  const placed: number[] = [];
  for (const i of [...new Set(wanted)]) {
    const x = scaleX(i, count, width);
    if (avoid !== null && Math.abs(x - avoid) < gap) continue;
    if (placed.some(j => Math.abs(scaleX(j, count, width) - x) < gap)) continue;
    placed.push(i);
  }
  return placed;
}

/**
 * «TryLook» set in Inter Tight 900 with −0.06 em tracking, its line box one em: its height over width, and where its cap
 * line and baseline fall as shares of its height.
 */
export const WORDMARK_METRICS = { ratio: 1 / (3.949 - TRACKING * -6), capTop: DIGIT_TOP, baseline: DIGIT_BASELINE };
