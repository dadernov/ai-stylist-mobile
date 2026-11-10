// The two facts on the Ideas cover, the date and the temperature, set large in the display face side by side. No React
// Native here (tests/daily-look.cjs runs it in node).

/** A temperature as the cover writes it: «+12°», «–3°» (the face has no minus sign; the en dash stands in), «0°». */
export const formatDegrees = (temperature: number) => `${temperature > 0 ? '+' : temperature < 0 ? '–' : ''}${Math.abs(temperature)}°`;

// Noto Serif Display Light's advance widths in em, measured from the font (CJK falls back to a full em), rounded up: the
// facts come out a little small rather than ever wrapping a word.
const advance = (ch: string) => /\d/.test(ch) ? 0.56 : ch === ' ' ? 0.23 : ch === '°' ? 0.4 : /[\u2E80-\u9FFF\uFF00-\uFFEF]/.test(ch) ? 1
  : /[A-ZА-ЯЁ]/.test(ch) ? 0.68 : 0.64;
const ems = (text: string) => [...text].reduce((sum, ch) => sum + advance(ch), 0);

/** The space between the two facts. */
export const FACT_GAP = 24;
export const FACT_MIN = 30;
export const FACT_MAX = 42;

/**
 * The size of the facts so that they stand on one line in `width`: as large as fits, from 30 up to about the screen
 * title's size (42, less on a narrow phone), so the title stays the masthead.
 */
export const factSize = (width: number, facts: string[]) =>
  Math.max(FACT_MIN, Math.min(FACT_MAX, Math.round(width * 0.13), Math.floor((width - FACT_GAP * (facts.length - 1)) / Math.max(1, facts.reduce((sum, fact) => sum + ems(fact), 0)))));
