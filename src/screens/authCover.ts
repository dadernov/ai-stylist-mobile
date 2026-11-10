import { PaperName } from '../constants/theme';
import { onPaper } from '../components/studio/paper';

/** How long a look stays on the sign-up cover before the next one dissolves in (as on the site's cover). */
export const COVER_DWELL_MS = 3500;

/**
 * The bundled cut-outs (assets/redesign/cover-*.png): the same AI-generated model in the same pose, all cropped to one
 * box so the looks stay aligned. `headCentre` is where the middle of her head falls across the picture.
 */
export const COVER_FIGURE = { width: 257, height: 700, headCentre: 0.519 } as const;

/** The masthead on a cover paper: the paper's own ink; on peony, the spec's deep rose. */
export const mastheadInk = (paper: PaperName) => (paper === 'peony' ? '#7A0F2B' : onPaper(paper).ink);

/** The look after `current` whose picture has loaded, going round; `current` while no other one is ready. */
export function nextLook(current: number, ready: readonly boolean[]) {
  for (let step = 1; step < ready.length; step++) {
    const index = (current + step) % ready.length;
    if (ready[index]) return index;
  }
  return current;
}

/** Whether the cover re-dresses by itself: never under reduced motion, nor while the person types or waits. */
export const coverCycles = ({ reduced, looks, typing, busy }: { reduced: boolean; looks: number; typing: boolean; busy: boolean }) =>
  !reduced && looks > 1 && !typing && !busy;

/** The wordmark's proportions: height over width, and the cap line and baseline as shares of its height. */
export type WordmarkMetrics = { ratio: number; capTop: number; baseline: number };
type Box = { left: number; top: number; width: number; height: number };

// Her hair starts 40 % down the masthead, over the «L»: the tops of the letters show above it, as on the site's cover.
const HEAD_DOWN = 0.4;
const HEAD_ACROSS = 0.49;
// Across the cut-outs, the arms reach this far at the height of the remark.
const ARM_REACH = 0.92;

/** Where the masthead, the model and the handwritten remark stand on a cover this wide (points from its top left). */
export function coverLayout(width: number, wordmark: WordmarkMetrics): { mast: Box; figure: Box; note: Box & { fontSize: number } } {
  const narrow = width < 360;
  const gutter = narrow ? 14 : 16;
  const mastWidth = width - gutter * 2;
  const mast = { left: gutter, top: 16, width: mastWidth, height: mastWidth * wordmark.ratio };
  // About 1.2 times the width, as tall as the site's on a phone, and never past 1.25 px of the picture a point.
  const height = Math.min(Math.max(width * 1.2, 340), COVER_FIGURE.height / 1.25);
  const figureWidth = height * COVER_FIGURE.width / COVER_FIGURE.height;
  const figure = {
    left: mast.left + mastWidth * HEAD_ACROSS - figureWidth * COVER_FIGURE.headCentre,
    top: mast.top + mast.height * HEAD_DOWN,
    width: figureWidth,
    height
  };
  const noteLeft = figure.left + figureWidth * ARM_REACH + 6;
  const fontSize = narrow ? 22 : 26;
  const note = { left: noteLeft, top: figure.top + height * 0.26, width: width - gutter - noteLeft, height: fontSize * 2.6, fontSize };
  return { mast, figure, note };
}
