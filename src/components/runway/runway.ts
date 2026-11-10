// «Подиум», Примерка = the runway: the exit numbers of the try-on journal, what the stage opens on, how long a look took,
// where the giant number stands under a result, and how large a display label may be set on one line.
// No React Native here (tests/runway.cjs runs it in node).
import { exitNumberMetrics } from '../stage/numbers';

/**
 * The wardrobe's sections in show order (WardrobeScreen's sectionOptions): a garment keeps here the collection number
 * the wardrobe gives it. Keep the two lists the same.
 */
export const COLLECTION_SECTIONS = ['Верх', 'Низ', 'Обувь', 'Сумки', 'Аксессуары', 'Верхняя одежда'];

type JournalEntry = { id: string; status: string; createdAt: number; context?: string; result?: { imageUri: string; updatedAt: number } };

/**
 * A try-on's exit: its place in the journal from the first one, from 1 (the journal is kept newest first). 0 when it is not
 * in the journal. Stable while the journal only grows.
 */
export function exitOf(jobs: { id: string }[], id: string | undefined) {
  const at = id ? jobs.findIndex(job => job.id === id) : -1;
  return at < 0 ? 0 : jobs.length - at;
}

/** The exit the next try-on will be. */
export const nextExit = (jobs: unknown[]) => jobs.length + 1;

/** The exit of a finished try-on found by its picture (a shared poster knows only that); 0 when none has it. */
export function exitOfPicture(jobs: { id: string; result?: { imageUri: string } }[], uri: string | undefined) {
  const at = uri ? jobs.findIndex(job => job.result?.imageUri === uri) : -1;
  return at < 0 ? 0 : jobs.length - at;
}

/** How recently a try-on must have ended for the screen to open on it rather than on the runway. */
export const FRESH_EXIT_MS = 15 * 60 * 1000;

/**
 * What the stage shows when the screen opens: the newest try-on while it runs, while its reveal is still owed here, or
 * for a few minutes after it ended; otherwise the runway (null), the person's photo waiting for clothes.
 */
export function openingExit(jobs: JournalEntry[], now: number, owesReveal: (id: string) => boolean): string | null {
  const newest = jobs[0];
  if (!newest) return null;
  if (newest.status === 'pending' || owesReveal(newest.id)) return newest.id;
  const ended = newest.result?.updatedAt ?? newest.createdAt;
  return now - ended <= FRESH_EXIT_MS && now >= ended - 60 * 1000 ? newest.id : null;
}

/**
 * How long the look took, in seconds, from the tap to the picture: only for a try-on this app ran (not one imported from
 * an old saved look) and only when the clocks make sense (5 s to 30 min); otherwise null and nothing is said.
 */
export function readySeconds(job: JournalEntry): number | null {
  if (!job.result || (job.context || '').startsWith('legacy:')) return null;
  const seconds = Math.round((job.result.updatedAt - job.createdAt) / 1000);
  return seconds >= 5 && seconds <= 30 * 60 ? seconds : null;
}

/**
 * The giant exit number under a try-on, at the photo's lower-left: `width` is the column it stands in. Its digits are at
 * most `maxDigits` tall and at most 38 % of the column wide (the caption beside it keeps the rest), it bleeds 6 % of its
 * width off the screen's edge, and its top `overlap` share rises over the photo's lower edge, onto the floor beside the
 * feet (which stand in the middle third). Returns the font metrics, where to put it, and the room it takes under the photo.
 */
export function exitPlacement(text: string, width: number, maxDigits: number, overlap = 0.3) {
  const m = exitNumberMetrics(text, Math.max(24, maxDigits), width * 0.38);
  const digits = m.baseline - m.digitTop;
  const bleed = Math.round(m.width * 0.06);
  const rise = Math.round(digits * overlap);
  return {
    ...m,
    digits,
    /** From the column's left edge (negative: off the screen's edge). */
    left: -bleed,
    /** From the photo's bottom edge to the top of the number's box (negative: over the photo). */
    top: -rise - Math.round(m.digitTop),
    /** The room under the photo the number takes: its digits less the part over the photo. */
    below: Math.ceil(digits - rise),
    /** Where the caption beside it starts, from the column's left edge. */
    captionLeft: Math.round(m.width - bleed + 12),
    rise
  };
}

/** A rough advance of a capital in Inter Tight 900 set at −0.04 em, in em: a little more than measured, so it never overflows. */
const capAdvance = (ch: string) => (/[⺀-鿿＀-￯]/.test(ch) ? 1.02 : ch === ' ' ? 0.26 : /[0-9]/.test(ch) ? 0.68 : /[ЖШЩЮМWМФЫ]/i.test(ch) ? 0.86 : 0.68);

/** The width of a display line set in capitals at `fontSize`. */
export const displayWidth = (text: string, fontSize: number) => [...text.toLocaleUpperCase()].reduce((sum, ch) => sum + capAdvance(ch), 0) * fontSize;

/** The largest size, at most `max` and at least `min`, at which a display line fits `width` on one line. */
export function displayFit(text: string, width: number, max: number, min = 16) {
  const at1 = displayWidth(text, 1);
  if (!(at1 > 0) || !(width > 0)) return max;
  return Math.max(min, Math.min(max, Math.floor((width / at1) * 10) / 10));
}

/** A mono show note's width (IBM Plex Mono at `size`, 0.14 em tracking): 0.6 em a character, CJK a full em. */
export const noteWidth = (text: string, size = 10) => [...text].reduce((sum, ch) => sum + (/[⺀-鿿＀-￯]/.test(ch) ? 1.14 : 0.74), 0) * size;


/**
 * Show-note facts joined for a note that may wrap: the dot stays with the fact before it (a no-break space), so a line
 * never starts with «·».
 */
export const noteLine = (...parts: Array<string | null | undefined | false>) => parts.filter(Boolean).join('\u00A0· ');
