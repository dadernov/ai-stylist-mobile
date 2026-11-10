import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { WardrobeItem } from '../data/mock';
import { DAILY_EVENT, DAILY_STYLE, DailyLookRecord, decodeDailyLook, localDay, pickDailyLook, skipDailyLook } from '../domain/dailyLook';
import { buildLooks, lookCore, Precipitation } from '../domain/outfits';
import { accountKey } from '../services/accountStorage';
import { loadValidated, saveJson } from '../services/storage';
import { Weather } from '../services/weather';
import { GeneratedLook } from '../types/looks';
import { Gender } from '../types/profile';
import { LookTaste, LookVote, lookExact } from '../domain/lookTaste';
import { VoteHandler } from './LookVote';
import { figurePieces } from './lineup/figure';
import { useFavoriteColors } from './useFavoriteColors';

const HERO_STYLE = DAILY_STYLE;
const HERO_EVENT = DAILY_EVENT;
// Location can wait on an unanswered permission prompt; the look of the day does not wait for ever.
const WEATHER_PATIENCE = 8000;

/** What the screen says and does about a look: the same words and the same saved form as on the stage below. */
export type DailyAbout = { selection: WardrobeItem[]; title: string; look: GeneratedLook; told: (action: 'favorite' | 'dismiss' | 'tryon') => void };

type Options = {
  items: WardrobeItem[]; gender: Gender; beautyAdvice: boolean; favoriteItemIds: string[]; dismissed: string[];
  login?: string;
  weather: Weather | null; weatherSettled: boolean; precipitation: Precipitation;
  about: (look: GeneratedLook) => DailyAbout;
  onTryOn: (ids: string[]) => void;
  /** `taste` as it was when the screen opened orders the picks; `votes` are live, and the heart adds a like to them. */
  taste?: LookTaste; votes: LookVote[]; onVote: VoteHandler;
  /** ✕: goes to the same «not now» store as the ✕ of the other exits. */
  onSkip: (core: string) => void;
};

/**
 * The look of the day: exit 01 of today's line-up. Picked once a day (kept per account) when the weather is known or
 * given up on; «Не сегодня» puts it aside for today and the next pick takes its place. It never generates anything itself:
 * a try-on costs real money, so only its «Примерить» hands the look on (onTryOn).
 *
 * `state`: 'none' (an empty wardrobe or nothing to offer), 'waiting' (reading the day's choice, or the weather),
 * 'exhausted' (every pick of the day put aside), 'ready' (the look, its words, and what its buttons do).
 */
export function useDailyLook({ items, gender, beautyAdvice, favoriteItemIds, dismissed, login, weather, weatherSettled, precipitation, about, onTryOn, taste, votes, onVote, onSkip }: Options) {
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
  const temperature = weather ? Math.round(weather.temperature) : null;
  const favoriteColors = useFavoriteColors(login);
  const candidates = useMemo(() => buildLooks(items, HERO_STYLE, HERO_EVENT, temperature === null ? '' : `${temperature}°C`, temperature, gender, beautyAdvice, {
    favoriteItemIds, precipitation, wind: weather?.wind ?? null, dismissed, favoriteColors, taste
  }), [items, temperature, gender, beautyAdvice, favoriteItemIds, precipitation, weather?.wind, dismissed, favoriteColors, taste]);
  // Picked once the weather is known or given up on, so the day's look is not locked in on no weather.
  useEffect(() => {
    // The colour answer counts too: the day's look is not locked in before it is read.
    if (record === undefined || !settled || favoriteColors === undefined) return;
    const next = pickDailyLook(candidates, items, record, day, dismissed);
    if (next !== record) remember(next);
  }, [record, settled, favoriteColors, candidates, items, day, dismissed]);

  const current = record?.day === day && record.lookId ? record : null;
  const look: GeneratedLook | null = useMemo(() => current ? { id: current.lookId, title: '', itemIds: current.itemIds, weather: current.temperature === null ? '' : `${current.temperature}°C`,
    temperature: current.temperature, style: HERO_STYLE, event: HERO_EVENT, makeup: '', hair: '' } : null, [current?.lookId, current?.itemIds.join(',')]);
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
  const shown = selection && look && figurePieces(selection).length ? selection : null;

  const state: 'none' | 'waiting' | 'exhausted' | 'ready' =
    !items.length && !current ? 'none'
      : record === undefined || (!settled && !current) ? 'waiting'
      : look && info && shown ? 'ready'
      : record?.skipped.length && record.day === day ? 'exhausted' : 'none';
  return { state, now, settled, look, info, selection: shown, tryOn, saved, skip };
}
