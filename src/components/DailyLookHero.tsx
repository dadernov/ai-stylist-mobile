import { useEffect, useMemo, useRef, useState } from 'react';
import { darkColors } from '../constants/theme';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { PersonStanding, X } from 'lucide-react-native';
import { SaveLookButton } from './SaveLook';
import { WardrobeItem } from '../data/mock';
import { useT } from '../constants/i18n';
import { ThemeColors } from '../constants/theme';
import { useThemedStyles } from '../constants/ThemeContext';
import { DAILY_EVENT, DAILY_STYLE, DailyLookRecord, dayPart, decodeDailyLook, greetingName, localDay, pickDailyLook, skipDailyLook } from '../domain/dailyLook';
import { buildLooks, lookCore, Precipitation } from '../domain/outfits';
import { accountKey } from '../services/accountStorage';
import { loadValidated, saveJson } from '../services/storage';
import { describeWeatherCode, Weather } from '../services/weather';
import { GeneratedLook } from '../types/looks';
import { Gender } from '../types/profile';
import { LookTaste, LookVote, lookExact } from '../domain/lookTaste';
import { VoteHandler } from './LookVote';
import { Glass, Pill } from './studio/Glass';
import { GarmentImage } from './studio/Garment';
import { gridCount, gridLook, gridStageHeight } from './studio/lookLayout';
import { font } from './studio/studio';
import { useFavoriteColors } from './useFavoriteColors';

const HERO_STYLE = DAILY_STYLE;
const HERO_EVENT = DAILY_EVENT;
// Location can wait on an unanswered permission prompt; the look of the day does not wait for ever.
const WEATHER_PATIENCE = 8000;

/** What the screen says and does about a look: the same words and the same saved form as on the stage below. */
export type DailyAbout = { selection: WardrobeItem[]; title: string; look: GeneratedLook; told: (action: 'favorite' | 'dismiss' | 'tryon') => void };

type Props = {
  items: WardrobeItem[]; gender: Gender; beautyAdvice: boolean; favoriteItemIds: string[]; dismissed: string[];
  login?: string; displayName?: string;
  weather: Weather | null; weatherSettled: boolean; precipitation: Precipitation;
  about: (look: GeneratedLook) => DailyAbout;
  onTryOn: (ids: string[]) => void;
  /** `taste` as it was when the screen opened orders the picks; `votes` are live, and the heart adds a like to them. */
  taste?: LookTaste; votes: LookVote[]; onVote: VoteHandler;
  /** ✕: goes to the same «not now» store as the ✕ under the ideas below. */
  onSkip: (core: string) => void;
};

/**
 * «Что надеть сегодня»: one look for today, on the wardrobe's own rules and the weather. It never
 * generates anything itself: a try-on costs real money, so only its «Примерить» hands the look on (onTryOn).
 */
export function DailyLookHero({ items, gender, beautyAdvice, favoriteItemIds, dismissed, login, displayName, weather, weatherSettled, precipitation, about, onTryOn, taste, votes, onVote, onSkip }: Props) {
  const t = useT();
  const styles = useThemedStyles(makeStyles);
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
  const info = look ? about(look) : null;
  const selection = info?.selection;

  // A look disliked (a thumb of an earlier version) leaves the hero for the next one. Not through «не сегодня»: it does not go into the hidden list.
  const exact = selection ? lookExact(selection) : '';
  const disliked = Boolean(exact) && votes.some(entry => entry.vote === 'dislike' && entry.exact === exact);
  useEffect(() => {
    if (disliked && current && selection) remember(skipDailyLook(current, lookCore(selection)));
  }, [disliked, current?.lookId]);
  // One row of choices under the look: try it on, keep it (the heart is a like too), or not today.
  const skip = () => {
    if (!current || !selection || !info) return;
    const core = lookCore(selection);
    info.told('dismiss');
    onSkip(core);
    remember(skipDailyLook(current, core));
  };
  const tryOn = () => { if (current && info) { info.told('tryon'); onTryOn(current.itemIds); } };
  const saved = () => { if (info) { info.told('favorite'); onVote(info.selection, 'like'); } };

  const [width, setWidth] = useState(0);
  // Sized for the fullest look a skip can reach, so the page below does not jump when the next look comes in.
  const fullest = useMemo(() => {
    const byItemId = new Map(items.map(item => [item.id, item]));
    return Math.max(0, ...candidates.map(candidate => gridCount(candidate.itemIds.flatMap(id => byItemId.get(id) ?? []))));
  }, [candidates, items]);
  // A skip takes looks out of the candidates: the size reached today stays until tomorrow.
  const selected = selection ? gridCount(selection) : 0;
  const dayStage = useRef({ day, count: 0 });
  dayStage.current = { day, count: Math.max(dayStage.current.day === day ? dayStage.current.count : 0, fullest, selected) };
  const stageHeight = gridStageHeight(dayStage.current.count);
  const placed = selection && width ? gridLook(selection, width, stageHeight) : [];
  const byId = new Map(selection?.map(item => [item.id, item]));

  const part = dayPart(now.getHours());
  const hello = t(part === 'morning' ? 'Доброе утро' : part === 'day' ? 'Добрый день' : part === 'evening' ? 'Добрый вечер' : 'Доброй ночи');
  const name = greetingName(displayName, login);
  const degrees = temperature === null ? '' : `${temperature > 0 ? '+' : temperature < 0 ? '−' : ''}${Math.abs(temperature)}°`;
  const weatherLine = weather ? `${degrees}, ${t(describeWeatherCode(weather.code))}` : settled ? t('Погоду пока не вижу, так что образ на любой день') : '';
  const header = <View style={styles.head}>
    <Text style={[font('regular'), styles.muted]} numberOfLines={1}>{name ? `${hello}, ${name}` : hello}</Text>
    <Text accessibilityRole="header" style={[font('semibold'), styles.title]}>{t('Что надеть сегодня')}</Text>
    {weatherLine ? <Text style={[font('regular'), styles.muted]} numberOfLines={2}>{weatherLine}</Text> : null}
  </View>;

  // An empty wardrobe has nothing to wait for: the state below explains it.
  if (!items.length && !current) return null;
  // Still reading or waiting for the weather: the place is kept, nothing jumps later.
  if (record === undefined || (!settled && !current)) return <View style={styles.wrap}>{header}
    <Glass radius={28}><Text style={[font('regular'), styles.muted, styles.note]}>{t('Смотрим, что у тебя есть…')}</Text></Glass></View>;
  // Nothing of the look left to show (its pieces are gone): no empty card.
  if (!look || !info || !selected) {
    // Too few things: the state below already explains it. All skipped: a word here, the ideas below still work.
    if (!record?.skipped.length || record.day !== day) return null;
    return <View style={styles.wrap}>{header}
      <Glass radius={28}><Text style={[font('regular'), styles.muted, styles.note]}>{t('На сегодня идеи закончились. Ниже есть ещё варианты.')}</Text></Glass></View>;
  }

  return <View style={styles.wrap}>
    {header}
    <Glass radius={28}>
      <View style={{ height: stageHeight }} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
        {placed.map(piece => <View key={piece.id} pointerEvents="none" style={{ position: 'absolute', left: piece.x, top: piece.y, width: piece.w, height: piece.h, backgroundColor: darkColors.stage, borderRadius: 18 }}>
          <GarmentImage item={byId.get(piece.id)} print printRadius={Math.min(18, piece.w * 0.16)} style={{ width: piece.w, height: piece.h }} />
        </View>)}
      </View>
    </Glass>
    <Text style={[font('semibold'), styles.lookTitle]} numberOfLines={2}>{info.title}</Text>
    <View style={styles.actions}>
      <Pill variant="primary" icon={PersonStanding} title={t('Примерить')} style={{ flex: 1 }} onPress={tryOn} />
      <SaveLookButton look={info.look} iconOnly onAdded={saved} />
      <Pill icon={X} accessibilityLabel={t('Не сегодня')} onPress={skip} />
    </View>
  </View>;
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  wrap: { gap: 10, marginBottom: 20 },
  head: { gap: 2 },
  title: { color: c.text, fontSize: 24, lineHeight: 29, letterSpacing: -0.6 },
  muted: { color: c.muted, fontSize: 13, lineHeight: 19 },
  note: { padding: 16 },
  lookTitle: { color: c.text, fontSize: 17, lineHeight: 22, letterSpacing: -0.3 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 }
});
