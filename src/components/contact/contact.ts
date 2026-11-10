// «Подиум», Образы = the contact sheet: the film's strips, the frame numbers, try-ons as exits, the enlarged frame's layout.
// No React Native here (tests/contact-sheet.cjs runs it in node).

/** The RU plural form for a count: 'one' (1, 21…), 'few' (2–4, 22–24…), 'many' (the rest). */
export function ruPlural(n: number): 'one' | 'few' | 'many' {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'one';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
  return 'many';
}

/** The top note for a roll of `count` frames, as a translation key: «Образы · {count} кадр / кадра / кадров». */
export const framesKey = (count: number) => {
  const form = ruPlural(count);
  return form === 'one' ? 'Образы · {count} кадр' : form === 'few' ? 'Образы · {count} кадра' : 'Образы · {count} кадров';
};

/** The film is printed with frames this wide at most and at least: as many fit a strip as the phone allows. */
const FRAME_MIN = 64;
const FRAME_MAX = 84;
/** The film runs this far in from each edge of the screen, and a strip of film is this far from the next. */
export const FILM_SIDE = 6;
export const STRIP_GAP = 10;
/** The photo window's shape on the film: a try-on is a portrait. */
const WINDOW_ASPECT = 0.8;
/** FilmFrame's own height around its photo window (sprockets and edge print). */
const FILM_EDGES = 40;

/**
 * The film for a strip `width` wide (the screen, edge to edge): how many frames a strip holds, each frame's width, its
 * photo window's height and the height of one strip with the gap after it (every row the same: the list knows each
 * row's place without measuring).
 */
export function filmGeometry(width: number) {
  const inner = Math.max(FRAME_MIN, width - 2 * FILM_SIDE);
  const columns = Math.max(3, Math.min(8, Math.floor(inner / FRAME_MIN)));
  const frameWidth = Math.min(FRAME_MAX, Math.floor(inner / columns));
  const photoHeight = Math.round((frameWidth - 8) / WINDOW_ASPECT);
  const stripHeight = photoHeight + FILM_EDGES;
  return { columns, frameWidth, photoHeight, stripHeight, rowHeight: stripHeight + STRIP_GAP, inset: Math.floor((width - columns * frameWidth) / 2) };
}

/** The frames of a roll laid in strips of `columns`, in order: each strip lists its frames' indices. */
export function strips(count: number, columns: number) {
  const rows: number[][] = [];
  for (let at = 0; at < count; at += Math.max(1, columns)) rows.push(Array.from({ length: Math.min(columns, count - at) }, (_, k) => at + k));
  return rows;
}

/**
 * Every try-on is an exit: its number is its place in the journal, oldest first (01 is the first try-on ever made),
 * whatever the order on the roll or a filter. Jobs with no date keep their order in the journal before the dated ones.
 */
export function exitNumbers<T extends { id: string; createdAt: number }>(jobs: T[]) {
  const order = jobs.map((job, at) => ({ job, at })).sort((a, b) => (a.job.createdAt || 0) - (b.job.createdAt || 0) || b.at - a.at);
  return new Map(order.map(({ job }, n) => [job.id, n + 1]));
}

/** The frame chosen after the roll changed: the same one if it is still there, else the one now in its place. */
export function keptFrame(keys: string[], chosen: string | null, lastIndex: number) {
  if (!keys.length) return null;
  if (chosen && keys.includes(chosen)) return chosen;
  return keys[Math.max(0, Math.min(keys.length - 1, lastIndex))];
}

/**
 * The enlarged frame on the stage, `width` × `height` for the picture: the photograph as large as it fits whole, centred,
 * standing on the stage's foot; room kept beside a portrait for its frame number, which hangs over the photo's top-right
 * corner, half over the photo and half beyond its edge (its digits `digits` tall, at most `numberWidth` wide).
 */
export function frameStage(width: number, height: number, aspect: number) {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : WINDOW_ASPECT;
  let photoHeight = Math.max(1, height);
  let photoWidth = photoHeight * a;
  const widest = width - (a < 1.05 ? Math.min(96, width * 0.24) : 0);
  if (photoWidth > widest) { photoWidth = widest; photoHeight = photoWidth / a; }
  const photoLeft = Math.round((width - photoWidth) / 2);
  const photoTop = Math.round(height - photoHeight);
  const margin = width - photoLeft - Math.round(photoWidth);
  const digits = Math.round(Math.max(36, Math.min(92, photoHeight * 0.24)));
  const numberWidth = Math.round(Math.max(48, Math.min(width * 0.44, margin * 2)));
  return { photoWidth: Math.round(photoWidth), photoHeight: Math.round(photoHeight), photoLeft, photoTop, photoRight: photoLeft + Math.round(photoWidth), digits, numberWidth };
}

/** Where the frame number goes: its right edge half its width beyond the photo's right edge, never off the stage. */
export const numberLeft = (width: number, photoRight: number, numberWidth: number) => Math.round(Math.min(width - numberWidth, photoRight - numberWidth / 2));

/** The stage's height for the screen's content height: large, but the film keeps more than a strip (a whole one on the smallest phone). */
export function stageHeight(contentHeight: number, rowHeight: number, chrome: number) {
  const film = Math.round(rowHeight * 1.4) + 30;
  return Math.round(Math.max(132, Math.min(380, contentHeight - chrome - film, contentHeight * 0.5)));
}
