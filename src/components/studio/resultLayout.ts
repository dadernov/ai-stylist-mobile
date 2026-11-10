/** The one layout of a finished try-on, a cover: the photo takes what is left above a row of its pieces and the three pills. */
// A cover's corners are a print's (RADII.print): every finished try-on is a cover.
export const RESULT_RADIUS = 2;
// A piece in the row under the cover: its little square, its name beside it.
export const PIECE_SIZE = 40;
// The three pills.
export const ACTIONS_HEIGHT = 44;
export const ACTION_GAP = 8;
export const RESULT_GAP = 10;
export const MIN_PHOTO = 130;

export function resultPhotoHeight({ available, chrome = 0, pieces = true, min = MIN_PHOTO }: { available: number; chrome?: number; pieces?: boolean; min?: number }) {
  const room = available - chrome - (pieces ? PIECE_SIZE + RESULT_GAP : 0) - RESULT_GAP - ACTIONS_HEIGHT;
  return Math.max(min, Math.floor(room));
}

/** Until the list has been measured: the window less what stands around every list of the «Образ» tab on a phone. */
export const estimatedViewport = (windowHeight: number, top: number, tabBarSpace = 100) => windowHeight - top - tabBarSpace - 12 - 58 - 60;

/** One of the three pills in a row across `width`. */
export const actionCellWidth = (width: number) => (width - ACTION_GAP * 2) / 3;
export const ACTION_FONT = 13;
/** What a pill keeps on each side of its label: the words alone stand in it, no icon. */
export const ACTION_INSET = 4;

/** Every label the three pills can show: all must fit a cell at 320 pt in every language. */
export const RESULT_ACTION_LABELS = ['Скачать', 'Сохранено', 'Сохранить', 'Сохранён', 'Ещё раз'];

/** A safe overestimate of a label's width in the app's font: wide CJK glyphs at full size, the rest at 0.62 em. */
export const labelWidth = (text: string, fontSize = ACTION_FONT) =>
  [...text].reduce((sum, char) => sum + (/[⺀-鿿＀-￯]/.test(char) ? 1 : 0.62) * fontSize, 0);
