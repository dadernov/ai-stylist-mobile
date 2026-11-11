// «Подиум», Образы: the grid of looks and the opened look's layout. No React Native here (tests/contact-sheet.cjs).

/** A frame's shape in the grid: a portrait, as try-ons are. */
export const FRAME_ASPECT = 0.8;
/** The grid's gap between its two columns, and under each row. */
export const GRID_GAP = 12;
export const ROW_GAP = 18;
/** Under each frame: the name (two lines at most) and one soft line. */
const NAME_HEIGHT = 40;
const NOTE_HEIGHT = 18;
const CAPTION_GAP = 8;

/**
 * The grid for a content `width`: two columns of frames, every row the same height (the list knows each row's place
 * without measuring): the frame, the name in two lines at most, a soft line under it.
 */
export function gridGeometry(width: number) {
  const columns = 2;
  const cellWidth = Math.floor((Math.max(120, width) - GRID_GAP * (columns - 1)) / columns);
  const frameHeight = Math.round(cellWidth / FRAME_ASPECT);
  const rowHeight = frameHeight + CAPTION_GAP + NAME_HEIGHT + NOTE_HEIGHT + ROW_GAP;
  return { columns, cellWidth, frameHeight, rowHeight, nameHeight: NAME_HEIGHT, noteHeight: NOTE_HEIGHT, captionGap: CAPTION_GAP };
}

/** The look chosen after the list changed: the same one if it is still there, else the one now in its place. */
export function keptFrame(keys: string[], chosen: string | null, lastIndex: number) {
  if (!keys.length) return null;
  if (chosen && keys.includes(chosen)) return chosen;
  return keys[Math.max(0, Math.min(keys.length - 1, lastIndex))];
}

/**
 * The opened look's picture, `width` × `height`: the photograph as large as it fits whole, centred, standing on the
 * box's foot; room kept beside a portrait for its exit number, which hangs over the photo's top-right corner, half over
 * the photo and half beyond its edge (its digits `digits` tall, at most `numberWidth` wide).
 */
export function frameStage(width: number, height: number, aspect: number) {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : FRAME_ASPECT;
  let photoHeight = Math.max(1, height);
  let photoWidth = photoHeight * a;
  const widest = width - (a < 1.05 ? Math.min(96, width * 0.24) : 0);
  if (photoWidth > widest) { photoWidth = widest; photoHeight = photoWidth / a; }
  const photoLeft = Math.round((width - photoWidth) / 2);
  const photoTop = Math.round(height - photoHeight);
  const margin = width - photoLeft - Math.round(photoWidth);
  const digits = Math.round(Math.max(36, Math.min(92, photoHeight * 0.22)));
  const numberWidth = Math.round(Math.max(48, Math.min(width * 0.44, margin * 2)));
  return { photoWidth: Math.round(photoWidth), photoHeight: Math.round(photoHeight), photoLeft, photoTop, photoRight: photoLeft + Math.round(photoWidth), digits, numberWidth };
}

/** Where the number goes: its right edge half its width beyond the photo's right edge, never off the screen. */
export const numberLeft = (width: number, photoRight: number, numberWidth: number) => Math.round(Math.min(width - numberWidth, photoRight - numberWidth / 2));

/**
 * The opened look's picture height for a screen of `height` (inside its safe area): as tall as leaves room for the name,
 * one line and the two rows of actions under it without scrolling, never smaller than a usable photo.
 */
export const viewPictureHeight = (height: number) => Math.round(Math.max(220, Math.min(560, height - 300)));
