import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { WardrobeItem } from '../data/mock';
import { JournalJob, outfitTryOns } from '../domain/dailyTryOn';
import { DAILY_MIN_PERCENT, DailyLookRecord, decodeDailyLook, localDay, pickDailyLook, qualifyingLooks, restoreDailyLooks, scopeOf, skipDailyLook } from '../domain/dailyLook';
import { assessLook, buildLooks, closestFix, lookCore, Precipitation, wardrobeCanDress, wardrobeFix } from '../domain/outfits';
import { accountKey } from '../services/accountStorage';
import { loadValidated, saveJson } from '../services/storage';
import { GeneratedLook } from '../types/looks';
import { Gender } from '../types/profile';
import { LookTaste, LookVote, lookExact } from '../domain/lookTaste';
import { VoteHandler } from './LookVote';
import { boardPieces } from './board/board';
import { useFavoriteColors } from './useFavoriteColors';

// Location can wait on an unanswered permission prompt; the look of the day does not wait for ever.
const WEATHER_PATIENCE = 8000;

/** What the screen says and does about a look: the same words and the same saved form as on the stage below. */
export type DailyAbout = { selection: WardrobeItem[]; title: string; look: GeneratedLook; told: (action: 'favorite' | 'dismiss' | 'tryon') => void };

type Options = {
  items: WardrobeItem[]; gender: Gender; beautyAdvice: boolean; favoriteItemIds: string[]; dismissed: string[];
  login?: string;
  /** The occasion and style chosen on the Ideas screen: the look of the day is the best of their ideas for today. */
  event: string; style: string;
  /** Today's weather as the ideas use it (null: unknown); wind only from the live weather. */
  temperature: number | null; precipitation: Precipitation; wind: number | null; weatherSettled: boolean;
  t: (source: string, vars?: Record<string, string | number>) => string;
  about: (look: GeneratedLook) => DailyAbout;
  onTryOn: (ids: string[]) => void;
  /** The try-ons as the journal has them, to read only: a look already made on the person stays the look of the day. */
  journal: { ready: boolean; jobs: readonly JournalJob[] };
  /** `taste` as it was when the screen opened orders the picks; `votes` are live, and the heart adds a like to them. */
  taste?: LookTaste; votes: LookVote[]; onVote: VoteHandler;
  /** ✕: goes to the same «not now» store as the ✕ of the other exits. */
  onSkip: (core: string) => void;
};

/**
 * The look of the day: the best of today's ideas for the chosen occasion and style, under today's weather, picked from the
 * same scored looks as the ideas (buildLooks, scored by assessLook) and never one scored below DAILY_MIN_PERCENT. Kept per
 * account for the day (and the occasion): the same look all day while it still fits. «Не предлагать» puts it aside and the
 * next pick takes its place. It never generates anything itself: a try-on costs real money, so only its «Примерить» hands
 * the look on (onTryOn). (The beta's automatic try-on of the look lives apart, behind one gate: components/daily/useDailyTryOn.)
 *
 * `state`: 'none' (an empty wardrobe, or one with nothing to dress in: the ideas ask for clothes themselves), 'waiting'
 * (reading the day's choice, or the weather), 'miss' (no look fits well enough today: `fix` says what would help),
 * 'exhausted' (every fitting look of the day put aside: `restore` brings them back), 'ready' (the look, its words, and what
 * its buttons do).
 */
export function useDailyLook({ items, gender, beautyAdvice, favoriteItemIds, dismissed, login, event, style, temperature, precipitation, wind, weatherSettled, t, about, onTryOn, journal, taste, votes, onVote, onSkip }: Options) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') setNow(new Date()); });
    return () => subscription.remove();
  }, []);
  const day = localDay(now);
  // undefined until the stored choice is read: nothing is picked before that.
  const [record, setRecord] = useState<DailyLookRecord | null | undefined>(login ? undefined : null);
  const key = login ? accountKey(login, 'dailyLook') : null;
  useEffect(() => {
    if (!key) return;
    let active = true;
    void loadValidated(key, decodeDailyLook).then(result => { if (active) setRecord(result.value); }).catch(() => { if (active) setRecord(null); });
    return () => { active = false; };
  }, [key]);
  const remember = (next: DailyLookRecord) => { setRecord(next); if (key) void saveJson(key, next).catch(() => {}); };

  const [patient, setPatient] = useState(true);
  useEffect(() => { const timer = setTimeout(() => setPatient(false), WEATHER_PATIENCE); return () => clearTimeout(timer); }, []);
  const settled = weatherSettled || !patient;
  const favoriteColors = useFavoriteColors(login);
  const context = useMemo(() => ({ style, event, temperature, precipitation, wind }), [style, event, temperature, precipitation, wind]);
  // The ideas' own looks for this occasion (no anchor), scored as the ideas score them; only those that fit well enough.
  const ideas = useMemo(() => buildLooks(items, style, event, temperature === null ? '' : `${temperature}°C`, temperature, gender, beautyAdvice, {
    favoriteItemIds, precipitation, wind, dismissed, favoriteColors, taste
  }), [items, style, event, temperature, gender, beautyAdvice, favoriteItemIds, precipitation, wind, dismissed, favoriteColors, taste]);
  const candidates = useMemo(() => qualifyingLooks(ideas), [ideas]);
  const known = useMemo(() => new Map(items.map(item => [item.id, item])), [items]);
  const fits = useMemo(() => (itemIds: string[]) => assessLook(itemIds.map(id => known.get(id)).filter(Boolean) as WardrobeItem[], context).percent >= DAILY_MIN_PERCENT, [known, context]);
  // Made on the person today, or being made: it stays the look of the day, so the home shows the person in it and not the
  // garments of another one because the occasion or the weather moved.
  const { jobs, ready: jobsReady } = journal;
  const made = useMemo(() => {
    const morning = new Date(now).setHours(0, 0, 0, 0);
    const today = jobs.filter(job => job.createdAt >= morning);
    return (itemIds: string[]) => { const tried = outfitTryOns(today, itemIds, items); return Boolean(tried.running || tried.finished); };
  }, [jobs, items, day]);
  // Picked once the weather is known or given up on, so the day's look is not locked in on no weather.
  useEffect(() => {
    // The colour answer counts too: the day's look is not locked in before it is read.
    if (record === undefined || !settled || favoriteColors === undefined || !jobsReady) return;
    const next = pickDailyLook(candidates, items, record, day, dismissed, { event, style, fits, keep: made });
    if (next !== record) remember(next);
  }, [record, settled, favoriteColors, candidates, items, day, dismissed, event, style, fits, made, jobsReady]);

  // Today's look for this occasion: a record of another occasion (switched a moment ago) is not shown while the new one is picked.
  const scope = record ? scopeOf(record) : null;
  const current = record?.day === day && record.lookId && scope && ((scope.event === event && scope.style === style) || made(record.itemIds)) ? record : null;
  const look: GeneratedLook | null = useMemo(() => current ? { id: current.lookId, title: '', itemIds: current.itemIds, weather: temperature === null ? '' : `${temperature}°C`,
    temperature, style: scope!.style, event: scope!.event, makeup: '', hair: '' } : null, [current?.lookId, current?.itemIds.join(','), temperature, scope?.style, scope?.event]);
  const info = useMemo(() => (look ? about(look) : null), [look, about]);
  const selection = info?.selection;

  // A look disliked (a thumb of an earlier version) leaves for the next one. Not through «не сегодня»: it does not go into the hidden list.
  const exact = selection ? lookExact(selection) : '';
  const disliked = Boolean(exact) && votes.some(entry => entry.vote === 'dislike' && entry.exact === exact);
  useEffect(() => {
    if (disliked && current && selection) remember(skipDailyLook(current, lookCore(selection)));
  }, [disliked, current?.lookId]);
  // Its three choices: try it on, keep it (the heart is a like too), or not today.
  const skip = () => {
    if (!current || !selection || !info) return;
    const core = lookCore(selection);
    info.told('dismiss');
    onSkip(core);
    remember(skipDailyLook(current, core));
  };
  const tryOn = () => { if (current && info) { info.told('tryon'); onTryOn(current.itemIds); } };
  const saved = () => { if (info) { info.told('favorite'); onVote(info.selection, 'like'); } };

  // What the stage shows: the look while any of its pieces can be drawn, else nothing.
  const shown = selection && look && boardPieces(selection).length ? selection : null;

  // Every look that fits put aside today, or none that fits at all.
  const allSkipped = Boolean(candidates.length) && Boolean(record?.day === day && record.skipped.length)
    && candidates.every(other => record!.skipped.includes(lookCore(other.itemIds.map(id => known.get(id)).filter(Boolean) as WardrobeItem[])));
  const state: 'none' | 'waiting' | 'miss' | 'exhausted' | 'ready' =
    !items.length || !wardrobeCanDress(items) ? 'none'
      : record === undefined || (!settled && !current) ? 'waiting'
      : look && info && shown ? 'ready'
      : allSkipped ? 'exhausted'
      : !candidates.length ? 'miss'
      // A pick on its way (the occasion just changed): the same row says so, nothing jumps.
      : 'waiting';
  // The one thing that would help most today, in plain words; else the occasion itself is the trouble.
  // The one piece that would give a look of the day (tried piece by piece, scored as the ideas are); else what the rules say is missing.
  const piece = useMemo(() => state === 'miss' ? closestFix(items, context, DAILY_MIN_PERCENT, gender, t) || wardrobeFix(items, context, t) : null,
    [state, items, context, gender, t]);
  const fix = state === 'miss' ? piece || t('Выбери другой повод или стиль') : '';
  /** The fix is a piece to add (the card offers «Добавить»), not another occasion. */
  const fixAdds = Boolean(piece);
  const restore = () => { if (record) remember(restoreDailyLooks(record)); };
  /** The person in it, once it has been made (today or earlier): the look's card shows this and not the garments. */
  const photo = useMemo(() => (current ? outfitTryOns(jobs, current.itemIds, items).finished?.result?.imageUri ?? null : null), [jobs, current?.itemIds.join(','), items]);
  return { state, now, settled, look, info, photo, selection: shown, tryOn, saved, skip, fix, fixAdds, restore };
}
