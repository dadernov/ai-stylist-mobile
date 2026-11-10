import { useEffect, useMemo, useState } from 'react';
import { AppState, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { PersonStanding } from 'lucide-react-native';
import { WardrobeItem } from '../data/mock';
import { localeFor, useLanguage, useT } from '../constants/i18n';
import { PaperName } from '../constants/theme';
import { DAILY_EVENT, DAILY_STYLE, DailyLookRecord, dayPart, decodeDailyLook, greetingName, localDay, pickDailyLook, skipDailyLook } from '../domain/dailyLook';
import { buildLooks, lookCore, Precipitation } from '../domain/outfits';
import { accountKey } from '../services/accountStorage';
import { loadValidated, saveJson } from '../services/storage';
import { describeWeatherCode, Weather } from '../services/weather';
import { GeneratedLook } from '../types/looks';
import { Gender } from '../types/profile';
import { LookTaste, LookVote, lookExact } from '../domain/lookTaste';
import { LookActionRow, VoteHandler } from './LookVote';
import { LookCollage } from './LookCollage';
import { FACT_GAP, factSize, formatDegrees } from './studio/coverFacts';
import { collageShown } from './studio/lookLayout';
import { paperForLook } from './studio/paper';
import { useGround } from './studio/PaperBackdrop';
import { font, serif } from './studio/studio';
import { PillButton } from './ui/PillButton';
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
  /** The look on the cover, as it changes (null while there is none): the screen takes its paper, the ideas leave it out. */
  onLook?: (selection: WardrobeItem[] | null) => void;
};

/**
 * «Что надеть сегодня» as the cover of the Ideas screen: the date and the weather as two facts, the day's look as a
 * collage on its paper (the screen takes that paper), its name, and the row Примерить / ♡ / ✕. It never generates
 * anything itself: a try-on costs real money, so only its «Примерить» hands the look on (onTryOn).
 */
export function DailyLookHero({ items, gender, beautyAdvice, favoriteItemIds, dismissed, login, displayName, weather, weatherSettled, precipitation, about, onTryOn, taste, votes, onVote, onSkip, onLook }: Props) {
  const t = useT();
  const { lang } = useLanguage();
  const { ink, soft } = useGround();
  const screen = useWindowDimensions();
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

  // What the cover shows: the look while any of its pieces can be drawn, else nothing (the screen goes back to the page).
  const shown = selection && look && collageShown(selection).length ? selection : null;
  const shownKey = shown ? shown.map(item => item.id).join(',') : '';
  useEffect(() => { onLook?.(shown); }, [shownKey]);
  const paper: PaperName | null = shown ? paperForLook(shown) : null;

  // The stage is as wide as the screen and about square, short enough on a small phone for the row under it to show.
  // It depends on the screen alone, never on the look: a skip or the next day moves nothing below it.
  const [width, setWidth] = useState(0);
  const stageWidth = width || Math.min(screen.width - 32, 720);
  const stageHeight = Math.round(Math.max(236, Math.min(stageWidth, screen.height * 0.44, 440)));

  const part = dayPart(now.getHours());
  const hello = t(part === 'morning' ? 'Доброе утро' : part === 'day' ? 'Добрый день' : part === 'evening' ? 'Добрый вечер' : 'Доброй ночи');
  const name = greetingName(displayName, login);
  const locale = localeFor(lang);
  const date = now.toLocaleDateString(locale, { day: 'numeric', month: 'long' });
  const weekday = now.toLocaleDateString(locale, { weekday: 'long' });
  const degrees = temperature === null ? '' : formatDegrees(temperature);
  const size = factSize(stageWidth, degrees ? [date, degrees] : [date]);
  const fact = { fontSize: size, lineHeight: Math.round(size * 1.12), color: ink };
  // Two facts side by side, not a dotted string: the date, and the weather when it is known. Without it the cover says so.
  const header = <View style={styles.head}>
    <Text style={[font('regular'), styles.hello, { color: soft }]} numberOfLines={1}>{name ? `${hello}, ${name}` : hello}</Text>
    <View style={styles.facts}>
      <View style={styles.fact}>
        <Text style={[serif('light'), styles.factText, fact]}>{date}</Text>
        <Text style={[font('regular'), styles.caption, { color: soft }]} numberOfLines={1}>{weekday}</Text>
      </View>
      {weather ? <View style={[styles.fact, styles.factEnd]}>
        <Text style={[serif('light'), styles.factText, fact]} accessibilityLabel={`${degrees}C`}>{degrees}</Text>
        <Text style={[font('regular'), styles.caption, styles.captionEnd, { color: soft }]} numberOfLines={1}>{t(describeWeatherCode(weather.code))}</Text>
      </View> : null}
    </View>
    {!weather && settled ? <Text style={[font('regular'), styles.note, { color: soft }]}>{t('Погоду пока не вижу, так что образ на любой день')}</Text> : null}
  </View>;
  const measure = (event: { nativeEvent: { layout: { width: number } } }) => setWidth(event.nativeEvent.layout.width);

  // An empty wardrobe has nothing to wait for: the state below explains it.
  if (!items.length && !current) return null;
  // Still reading or waiting for the weather: the place of the look is kept, so nothing jumps when it comes.
  if (record === undefined || (!settled && !current)) return <View style={styles.wrap} onLayout={measure}>{header}
    <View style={[styles.stage, styles.waiting, { height: stageHeight }]}>
      <Text style={[font('regular'), styles.note, { color: soft }]}>{t('Смотрим, что у тебя есть…')}</Text>
    </View></View>;
  // Nothing of the look left to show (its pieces are gone): no empty stage.
  if (!look || !info || !shown || !paper) {
    // Too few things: the state below already explains it. All skipped: a word here, the ideas below still work.
    if (!record?.skipped.length || record.day !== day) return null;
    return <View style={styles.wrap} onLayout={measure}>{header}
      <Text style={[font('regular'), styles.body, { color: ink }]}>{t('На сегодня идеи закончились. Ниже есть ещё варианты.')}</Text></View>;
  }

  return <View style={styles.wrap} onLayout={measure}>
    {header}
    {/* The outfit stands straight on the paper: no card, no frame. */}
    <View style={[styles.stage, { height: stageHeight }]} accessible accessibilityRole="image" accessibilityLabel={`${t('Образ дня')}: ${info.title}`}>
      <LookCollage items={shown} paper={paper} width={stageWidth} height={stageHeight} pad={10} shadows />
    </View>
    {/* One serif line names the look; a long stylist's name wraps, never cut. */}
    <Text style={[serif('light'), styles.lookTitle, { color: ink }]}>{info.title}</Text>
    <LookActionRow look={info.look} paper={paper} onAdded={saved} skipLabel={t('Не сегодня')} onSkip={skip}>
      <PillButton label={t('Примерить')} icon={PersonStanding} onPress={tryOn} />
    </LookActionRow>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 36 },
  head: { marginBottom: 6 },
  hello: { fontSize: 15, lineHeight: 22 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', columnGap: FACT_GAP, marginTop: 2 },
  fact: { flexShrink: 1 },
  factEnd: { alignItems: 'flex-end' },
  factText: { letterSpacing: -0.5, fontVariant: ['lining-nums'] },
  caption: { fontSize: 13, lineHeight: 18, marginTop: -2 },
  captionEnd: { textAlign: 'right' },
  note: { fontSize: 13, lineHeight: 18, marginTop: 6 },
  body: { fontSize: 15, lineHeight: 22, marginTop: 10 },
  stage: { marginTop: 4 },
  waiting: { alignItems: 'center', justifyContent: 'center' },
  lookTitle: { fontSize: 28, lineHeight: 32, letterSpacing: -0.3, marginTop: 10, marginBottom: 16 }
});
