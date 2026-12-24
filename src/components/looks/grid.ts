// «Образы»: the grid of looks. No React Native here (tests/contact-sheet.cjs).

/** A frame's shape in the grid: a portrait, as try-ons are. */
export const FRAME_ASPECT = 0.75;
/** The gap between the two columns. */
export const GRID_GAP = 10;
/** Under each row of the columns. */
export const ROW_GAP = 18;
/** Under each frame: the name on one line and one soft line. */
const NAME_HEIGHT = 20;
const NOTE_HEIGHT = 18;
const CAPTION_GAP = 8;
/** The hero's name and its line, laid on its foot. */
export const HERO_CAPTION = 64;
/** How far the right column starts below the left one, as a share of a frame's height (it rises into line as the list scrolls). */
const STAGGER = 0.3;
/** The share of the scroll the right column moves by: it reaches the left column's line after `stagger / PARALLAX` points. */
export const PARALLAX = 0.12;

/**
 * «Образы» for a content `width`: the newest look as the hero across the whole width, then two columns of portrait frames,
 * every cell the same height (the list knows each row's place without measuring), the right column `stagger` lower at the
 * top and rising into line as the list scrolls (a gentle parallax).
 */
export function gridGeometry(width: number) {
  const columns = 2;
  const content = Math.max(120, width);
  const cellWidth = Math.floor((content - GRID_GAP * (columns - 1)) / columns);
  const frameHeight = Math.round(cellWidth / FRAME_ASPECT);
  const rowHeight = frameHeight + CAPTION_GAP + NAME_HEIGHT + NOTE_HEIGHT + ROW_GAP;
  // The hero: the whole width, a try-on's own portrait (3:4): the photograph fills it, nothing letterboxed.
  const heroWidth = Math.floor(content);
  const heroHeight = Math.round(heroWidth / FRAME_ASPECT);
  const stagger = Math.round(frameHeight * STAGGER);
  return { columns, cellWidth, frameHeight, rowHeight, nameHeight: NAME_HEIGHT, noteHeight: NOTE_HEIGHT, captionGap: CAPTION_GAP,
    heroWidth, heroHeight, heroBlock: heroHeight + ROW_GAP + 4, stagger, travel: Math.round(stagger / PARALLAX) };
}

/** The list's rows after the hero: pairs, the left one first (`[1, 2]`, `[3, 4]`, …); the last may stand alone. */
export function gridRows<T>(data: T[]): T[][] {
  const rows: T[][] = [];
  for (let at = 1; at < data.length; at += 2) rows.push(data.slice(at, at + 2));
  return rows;
}
