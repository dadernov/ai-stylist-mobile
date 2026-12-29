import { WardrobeItem } from '../data/mock';
import { Plan, PlanKind } from './plan';
import { PhotoVerdict } from './photoFitness';
import { wardrobeCanDress } from './outfits';

// The look of the day on the person: which try-on of the journal already shows today's outfit, and whether the app may
// put it on by itself (the beta's «образ дня уже на тебе»). No React Native here: tests/daily-tryon.cjs runs it in node.

/**
 * The plans whose look of the day is tried on by itself. The beta has it; after the beta it is the subscription's
 * («фишка перевода»): the release changes this list and nothing else (canAutoTryOn reads only it).
 */
export const AUTO_TRY_ON_PLANS: readonly PlanKind[] = ['beta'];

/** What does not decide whether a try-on shows an outfit: a bag or an accessory is carried, not worn into the look. */
const CARRIED_SECTIONS = new Set(['Сумки', 'Аксессуары']);
const carried = (item: Pick<WardrobeItem, 'section'> | undefined) => Boolean(item && CARRIED_SECTIONS.has(item.section));

/**
 * An outfit's fingerprint: its worn garments' ids, sorted, bags and accessories left out. An id no longer in the wardrobe
 * stays in (it is not known to be carried): such an outfit matches nothing of today's.
 */
export function outfitKey(itemIds: readonly string[], items: readonly Pick<WardrobeItem, 'id' | 'section'>[]) {
  const known = new Map(items.map(item => [item.id, item]));
  return [...new Set(itemIds)].filter(id => !carried(known.get(id))).sort().join('|');
}

/** What is read of a try-on in the journal: enough to know which outfit it was and how it ended. */
export type JournalJob = { id: string; itemIds: string[]; status: 'pending' | 'succeeded' | 'failed' | 'retry'; createdAt: number; result?: { imageUri: string } | null };

/**
 * The try-ons of exactly this outfit (bags and accessories aside), as the hero needs them: the one running (newest),
 * the newest finished with a picture, and the newest that did not finish. Old try-ons count (today or earlier).
 */
export function outfitTryOns<J extends JournalJob>(jobs: readonly J[], itemIds: readonly string[], items: readonly Pick<WardrobeItem, 'id' | 'section'>[]) {
  const key = outfitKey(itemIds, items);
  const empty = { running: undefined as J | undefined, finished: undefined as J | undefined, failed: undefined as J | undefined };
  if (!key) return empty;
  const same = jobs.filter(job => outfitKey(job.itemIds, items) === key).sort((a, b) => b.createdAt - a.createdAt);
  return {
    running: same.find(job => job.status === 'pending'),
    finished: same.find(job => job.status === 'succeeded' && Boolean(job.result?.imageUri)),
    failed: same.find(job => job.status === 'failed' || job.status === 'retry'),
  };
}

/**
 * What a try-on of these garments may cost in the server's credits: one call, or two when two upper layers or more may
 * go on in a second call (ai-server fal_tryon.layer_pass with TRYON_FAL_LAYER_PASS=layered). The larger is assumed, so the
 * last credit of a period is never spent by the app on its own.
 */
export function tryOnCredits(items: readonly Pick<WardrobeItem, 'section'>[]) {
  const upper = items.filter(item => item.section === 'Верх' || item.section === 'Верхняя одежда').length;
  return upper >= 2 ? 2 : 1;
}

/** What the app keeps of the day's own try-on: one a calendar day, whatever happens to it (and if the look changes). */
export type DailyAutoRecord = { date: string; outfitKey: string; jobId: string | null };

export function decodeDailyAuto(value: unknown): DailyAutoRecord | null {
  const record = value as DailyAutoRecord | null;
  if (!record || typeof record !== 'object' || typeof record.date !== 'string' || typeof record.outfitKey !== 'string') return null;
  return { date: record.date, outfitKey: record.outfitKey, jobId: typeof record.jobId === 'string' ? record.jobId : null };
}

export type AutoTryOnToday = {
  /** Today (domain/dailyLook localDay). */
  day: string;
  /** Today's look of the day, its garments (none: nothing qualifies). */
  outfit: readonly WardrobeItem[];
  /** A try-on of exactly this outfit is running or finished (outfitTryOns). */
  tried: boolean;
  /** The day's record: an auto try-on already asked for today (any outfit). */
  record: DailyAutoRecord | null | undefined;
  /** The app is in the front, the home on screen, the journal read and writable. */
  active: boolean;
};

export type AutoTryOnVerdict = { ok: boolean; reason: string };

/**
 * The one gate of the automatic try-on of the look of the day. All of it must hold:
 * the plan has it (AUTO_TRY_ON_PLANS: the beta today, the subscription after it) and enough credits are left for this
 * look; the wardrobe can dress a person (a top and a bottom, or a dress, with photos); the person's photo exists and the
 * check passed it (a warning is no stop, as on the first run; blocking, unchecked or still checking is); the AI consent
 * was given before (it is never asked for here); and today: no try-on asked for by itself yet (whatever the look), none
 * of this exact outfit running or done, the app in the front.
 */
export function canAutoTryOn(plan: Plan | null | undefined, wardrobe: readonly WardrobeItem[], photo: { uri?: string | null; verdict: PhotoVerdict },
  consent: boolean, today: AutoTryOnToday): AutoTryOnVerdict {
  const no = (reason: string) => ({ ok: false, reason });
  if (!plan || !AUTO_TRY_ON_PLANS.includes(plan.kind)) return no('plan');
  if (!wardrobeCanDress(wardrobe.filter(item => Boolean(item.imageUri)))) return no('wardrobe');
  if (!photo.uri) return no('photo');
  if (photo.verdict.tier !== 'ok' && photo.verdict.tier !== 'warning') return no('photo');
  if (!consent) return no('consent');
  if (today.outfit.length < 2) return no('outfit');
  if (plan.remaining < tryOnCredits(today.outfit)) return no('credits');
  if (today.record === undefined) return no('record');
  if (today.record && today.record.date === today.day) return no('today');
  if (today.tried) return no('tried');
  if (!today.active) return no('background');
  return { ok: true, reason: '' };
}
