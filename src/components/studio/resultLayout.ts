/** The one layout of a finished try-on, a cover: the photo takes what is left above a row of its pieces and the three pills. */
// A cover's corners are a print's (RADII.print): every finished try-on is a cover.
export const RESULT_RADIUS = 2;
// A piece in the row under the cover: its little square, its name beside it.
export const PIECE_SIZE = 40;
// The two buttons («В избранное», «Скачать»), the stage's own 52 pt buttons; «Примерить снова» is a link under them.
export const ACTIONS_HEIGHT = 52;
export const AGAIN_HEIGHT = 40;
export const ACTION_GAP = 10;
export const RESULT_GAP = 10;
export const MIN_PHOTO = 130;

export function resultPhotoHeight({ available, chrome = 0, pieces = true, min = MIN_PHOTO }: { available: number; chrome?: number; pieces?: boolean; min?: number }) {
  const room = available - chrome - (pieces ? PIECE_SIZE + RESULT_GAP : 0) - RESULT_GAP - ACTIONS_HEIGHT - 6 - AGAIN_HEIGHT;
  return Math.max(min, Math.floor(room));
}

/** Until the list has been measured: the window less what stands around every list of the «Образ» tab on a phone. */
export const estimatedViewport = (windowHeight: number, top: number, tabBarSpace = 100) => windowHeight - top - tabBarSpace - 12 - 58 - 60;

/** One of the two buttons in a row across `width`. */
export const actionCellWidth = (width: number) => (width - ACTION_GAP) / 2;
/** A button's label on a narrow phone (StageButton compact): 15 pt, 8 pt in from each side, no icon. */
export const ACTION_FONT = 15;
/** What a button keeps on each side of its icon and label. */
export const ACTION_INSET = 8;
/** The icon before the words (heart, download) and the gap after it. */
export const ACTION_ICON = 16;
export const ACTION_ICON_ROOM = ACTION_ICON + 6;

/** Every label the two buttons can show: all must fit a cell, beside the icon, at 320 pt in every language. */
export const RESULT_ACTION_LABELS = ['В избранное', 'В избранном', 'Скачать', 'Скачано'];

/** A safe overestimate of a label's width in the app's font: wide CJK glyphs at full size, the rest at 0.62 em. */
export const labelWidth = (text: string, fontSize = ACTION_FONT) =>
  [...text].reduce((sum, char) => sum + (/[⺀-鿿＀-￯]/.test(char) ? 1 : 0.62) * fontSize, 0);
