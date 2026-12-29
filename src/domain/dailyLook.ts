import { WardrobeItem } from '../data/mock';
import { lookCore } from './outfits';

// The everyday base of the look of the day: the choices on the Ideas screen do not change it.
export const DAILY_STYLE = 'Кэжуал';
export const DAILY_EVENT = 'Прогулка';

/** The weakest look that may be the look of the day: below it the card says why there is none and what would help. */
export const DAILY_MIN_PERCENT = 60;

/**
 * The hero's choice for one local day and one occasion (and style): the same look all day while it still fits today's weather.
 * `event`/`style` are absent from records written before the look of the day followed the chosen occasion (they were
 * DAILY_EVENT/DAILY_STYLE). `skipped` holds for the whole day, whatever the occasion.
 */
export type DailyLookRecord = { day: string; lookId: string; itemIds: string[]; temperature: number | null; skipped: string[]; event?: string; style?: string };
/** Which ideas the look of the day is chosen among: the occasion and style on the Ideas screen. */
export type DailyScope = { event: string; style: string;
  /** Whether a look still fits now (its score ≥ DAILY_MIN_PERCENT under today's weather); a look that no longer does is chosen again. */
  fits?: (itemIds: string[]) => boolean;
  /** Whether today's look was already made on the person (or is being made): it stays the look of the day, whatever else changes. */
  keep?: (itemIds: string[]) => boolean };
export const scopeOf = (record: DailyLookRecord | null | undefined) => ({ event: record?.event || DAILY_EVENT, style: record?.style || DAILY_STYLE });
export type DayPart = 'morning' | 'day' | 'evening' | 'night';
type Candidate = { id: string; itemIds: string[]; temperature?: number | null };

const pad = (value: number) => String(value).padStart(2, '0');
export const localDay = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

/** The name to greet by: the first word of a name the person gave. A login standing in for a name is not one. */
export function greetingName(displayName: string | undefined, login: string | undefined) {
  const name = (displayName || '').trim();
  return !name || name === login || name.includes('@') ? '' : name.split(/\s+/)[0];
}

export function decodeDailyLook(value: unknown): DailyLookRecord | null {
  const record = value as DailyLookRecord | null;
  const strings = (list: unknown) => Array.isArray(list) && list.every(entry => typeof entry === 'string');
  if (!record || typeof record !== 'object' || typeof record.day !== 'string' || typeof record.lookId !== 'string' || !strings(record.itemIds) || !strings(record.skipped)) return null;
  return { day: record.day, lookId: record.lookId, itemIds: record.itemIds, skipped: record.skipped, temperature: typeof record.temperature === 'number' ? record.temperature : null,
    ...(typeof record.event === 'string' ? { event: record.event } : {}), ...(typeof record.style === 'string' ? { style: record.style } : {}) };
}

/**
 * Today's record: yesterday's choice never carries over, today's holds while it is for the same occasion and style, its
 * pieces are all still in the wardrobe and it still fits (scope.fits); one already made on the person today (scope.keep)
 * holds for another occasion and weather too, until it is put aside. A new one comes from the best few looks, varied by the
 * date, so that the same weather does not mean the same outfit every morning. The candidates are the ideas' own looks,
 * already scored and kept only from DAILY_MIN_PERCENT up (qualifyingLooks). One piece is no outfit: such looks are not
 * offered. lookId is empty when nothing is left to offer.
 */
export function pickDailyLook(candidates: Candidate[], items: WardrobeItem[], record: DailyLookRecord | null, day: string, avoid: string[] = [], scope?: DailyScope): DailyLookRecord {
  const known = new Map(items.map(item => [item.id, item]));
  const today = record?.day === day ? record : null;
  const wanted = scope ? { event: scope.event, style: scope.style } : scopeOf(today);
  const sameScope = Boolean(today) && scopeOf(today).event === wanted.event && scopeOf(today).style === wanted.style;
  const whole = Boolean(today?.lookId && today.itemIds.length && today.itemIds.every(id => known.has(id)));
  if (today && whole && scope?.keep?.(today.itemIds)) return today;
  if (today && whole && sameScope && (!scope?.fits || scope.fits(today.itemIds))) return today;
  const skipped = today?.skipped || [];
  const stamp = scope ? wanted : {};
  const coreOf = (look: Candidate) => lookCore(look.itemIds.map(id => known.get(id)).filter(Boolean) as WardrobeItem[]);
  const open = candidates.filter(look => look.itemIds.length >= 2 && look.itemIds.every(id => known.has(id)) && !skipped.includes(coreOf(look)));
  const fresh = open.filter(look => !avoid.includes(coreOf(look)));
  const pool = (fresh.length ? fresh : open).slice(0, 3);
  if (!pool.length) {
    // Nothing to offer, and already recorded as such: the same record, so that nothing is saved again.
    if (today && !today.lookId && sameScope) return today;
    return { day, lookId: '', itemIds: [], temperature: null, skipped, ...stamp };
  }
  const seed = [...day].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7);
  const chosen = pool[seed % pool.length];
  const next = { day, lookId: chosen.id, itemIds: chosen.itemIds, temperature: chosen.temperature ?? null, skipped, ...stamp };
  // The same choice made again (the weather moved and came back): the record itself, so that nothing is saved again.
  return today && today.lookId === next.lookId && sameScope && today.itemIds.join(',') === next.itemIds.join(',') ? today : next;
}

/** The ideas that may be the look of the day: a whole look (two pieces at least) scored DAILY_MIN_PERCENT or more. */
export const qualifyingLooks = <T extends { itemIds: string[]; matchPercent?: number }>(looks: T[]) =>
  looks.filter(look => look.itemIds.length >= 2 && (look.matchPercent ?? 0) >= DAILY_MIN_PERCENT);

/** Every look of the day put aside today: the day starts over (the looks put aside for good still sink in the ideas). */
export const restoreDailyLooks = (record: DailyLookRecord): DailyLookRecord => ({ ...record, lookId: '', itemIds: [], skipped: [] });

/** The look is put aside for today; the next pick passes over it. */
export const skipDailyLook = (record: DailyLookRecord, core: string): DailyLookRecord =>
  ({ ...record, lookId: '', itemIds: [], skipped: record.skipped.includes(core) ? record.skipped : [...record.skipped, core] });

/** Whether a look of these items is today's own look of the day: other try-ons must not be labelled as it. */
export const isDailyLook = (record: DailyLookRecord | null | undefined, itemIds: string[], day: string) => {
  if (!record || record.day !== day || !record.lookId || !itemIds.length) return false;
  const ids = new Set(itemIds);
  return ids.size === new Set(record.itemIds).size && record.itemIds.every(id => ids.has(id));
};
