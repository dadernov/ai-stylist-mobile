import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowRightLeft, ChevronDown, ChevronUp, CloudRain, CloudSnow, CloudSun, Lightbulb, MapPin, PersonStanding, RefreshCw, Thermometer, X } from 'lucide-react-native';
import { useFavorites } from '../components/SaveLook';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { FormScrollView, SheetStrip } from '../components/ui/FormScrollView';
import { PillButton, pillColors, PILL_EDGE } from '../components/ui/PillButton';
import { SectionLabel } from '../components/ui/SectionLabel';
import { useFavoriteColors } from '../components/useFavoriteColors';
import { OptionPicker } from '../components/ui/OptionPicker';
import { AppPressable } from '../components/AppPressable';
import { ChoicePill } from '../components/studio/Glass';
import { GarmentImage } from '../components/studio/Garment';
import { StudioSheet } from '../components/studio/StudioSheet';
import { useStudioPaper } from '../components/studio/StudioBackdrop';
import { PaperSurface, useGround } from '../components/studio/PaperBackdrop';
import { DEFAULT_PAPER, paperFor, paperForLook } from '../components/studio/paper';
import { font, hairline, serif, SHEET_CLOSE_MS, useReducedMotion } from '../components/studio/studio';
import { coverArtHeight, LookCollage, LookCover } from '../components/LookCollage';
import { LookActionRow, RoundButton, VoteHandler } from '../components/LookVote';
import { PaperName, RADII, ThemeColors, TYPE } from '../constants/theme';
import { useTheme, useThemedStyles } from '../constants/ThemeContext';
import { useLanguage, useT } from '../constants/i18n';
import { GeneratedLook } from '../types/looks';
import { WardrobeItem } from '../data/mock';
import { Gender } from '../types/profile';
import { buildLooks, evaluateLook, EVENTS, getOutfitAdvice, getOutfitSwaps, lookCore, OutfitContext, Precipitation, STYLES, wardrobeGaps } from '../domain/outfits';
import { MatchSummary } from '../components/MatchSummary';
import { useWeather } from '../components/useWeather';
import { describeWeatherCode } from '../services/weather';
import { useStylistLooks } from '../services/stylistLooks';
import { LookAction, sendLookFeedback } from '../services/ai';
import { hasAiConsent } from '../services/aiConsent';
import { DailyLookHero } from '../components/DailyLookHero';
import { formatDegrees } from '../components/studio/coverFacts';
import { lookName } from '../domain/lookName';
import { buildTaste, LookVote, lookExact, stylistAvoid } from '../domain/lookTaste';
import { useGenerationDock } from '../components/GenerationDock';

type Props = {
  items: WardrobeItem[]; gender: Gender; beautyAdvice: boolean;
  onWardrobe: () => void;
  // Set from a garment's card: the ideas are then built around that garment.
  anchorRequest?: { id: string; at: number };
  // Looks put aside with "Not now" in the last weeks sink in the ideas.
  dismissed?: string[]; onDismiss?: (core: string) => void;
  // Likes (the heart) and old dislikes: a small nudge from the next visit; a disliked look leaves at once.
  votes?: LookVote[]; onVote?: VoteHandler;
  // The account the stylist model is asked for; without it only the rule-based ideas are shown.
  login?: string;
  initialStyle?: string;
  initialEvent?: string;
  displayName?: string;
  /** The occasion and style chosen here open the screen next time. */
  onContext?: (context: { style: string; event: string }) => void;
};
type PrecipitationChoice = 'auto' | 'none' | 'rain' | 'snow';
type T = ReturnType<typeof useT>;

const onePiece = (item: WardrobeItem) => ['Платье', 'Сарафан', 'Комбинезон'].includes(item.category);
const GRID_GAP = 12;

/** The pieces of a look as it stands now (after any swap), and its name: cheap enough for every cover. */
function lookOf(look: GeneratedLook, ids: string[], index: number, items: WardrobeItem[], t: T) {
  const selection = ids.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[];
  // The stylist's own words hold while the look is as it put it together; after a swap the rules explain it.
  const asComposed = look.source === 'stylist' && ids.join(',') === look.itemIds.join(',');
  // A rule-made look is named by its pieces, top first: «Свитшот с вышивкой и голубые джинсы».
  const title = asComposed && look.title ? look.title : lookName(selection, t('и')) || t('Образ {number}', { number: index + 1 });
  return { selection, asComposed, title };
}

/** Everything said about one look as it stands now (after any swap of a piece). */
function describeLook(look: GeneratedLook, ids: string[], index: number, items: WardrobeItem[], anchorId: string | undefined, precipitation: Precipitation, t: T) {
  const { selection, asComposed, title } = lookOf(look, ids, index, items, t);
  const context: OutfitContext = { style: look.style, event: look.event, temperature: look.temperature ?? null, precipitation };
  const advice = getOutfitAdvice(selection, context, t);
  const match = evaluateLook(selection, context, t);
  const swaps = getOutfitSwaps(selection, items, context, anchorId, t);
  const savedId = `${look.id}:${ids.join(',')}`;
  const palette = [...new Set(selection.map(item => item.color))].filter(color => color && color !== 'Не определено');
  const tips = asComposed ? [...(look.why ? [look.why] : []), ...(look.stylingTips || [])] : advice.tips;
  return { selection, advice, match, swaps, savedId, palette, tips, title };
}

/** An occasion: an outline pill in the ink of the paper it stands on, filled with that ink when chosen. */
function OccasionChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { isDark } = useTheme();
  const { paper } = useGround();
  const colors = pillColors(active ? 'primary' : 'secondary', isDark, paper);
  return <AppPressable haptics="selection" accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={chip.press}>
    <View style={[chip.pill, { backgroundColor: colors.fill, borderColor: colors.edge || colors.fill }]}>
      <Text style={[font('medium'), chip.label, { color: colors.ink }]} numberOfLines={1}>{label}</Text>
    </View>
  </AppPressable>;
}

export function RecommendationsScreen({ items, gender, beautyAdvice, onWardrobe, anchorRequest, dismissed, onDismiss, login, initialStyle, initialEvent, displayName, onContext, votes = [], onVote }: Props) {
  const t = useT();
  // «Примерить» opens the try-on window over the ideas; the person stays here.
  const dock = useGenerationDock();
  const tryOn = (pieces: WardrobeItem[]) => { if (pieces.length) dock.prepare(pieces); };
  const { lang } = useLanguage();
  const styles = useThemedStyles(makeStyles);
  const { colors: c, isDark } = useTheme();
  const reduced = useReducedMotion();
  const [event, setEvent] = useState(initialEvent && EVENTS.includes(initialEvent) ? initialEvent : 'Прогулка');
  const [style, setStyle] = useState(initialStyle && STYLES.includes(initialStyle) ? initialStyle : 'Кэжуал');
  const [anchorId, setAnchorId] = useState(anchorRequest?.id || 'any');
  // The idea open in its sheet; pieces swapped in a look are kept while the screen is open.
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => { if (anchorRequest) { setAnchorId(anchorRequest.id); setOpenId(null); } }, [anchorRequest?.at]);
  useEffect(() => { onContext?.({ style, event }); }, [style, event]);
  const [weather, setWeather] = useState('');
  const [precipitationChoice, setPrecipitationChoice] = useState<PrecipitationChoice>('auto');
  // Погода подставляется сама, поэтому уточнения (и стиль) живут в листе под кнопкой погоды в заголовке: образ виден сразу.
  const [tuning, setTuning] = useState(false);
  const { weather: live, error: weatherError, loading: weatherLoading, reload } = useWeather();
  const [hidden, setHidden] = useState<string[]>([]);
  const [swapped, setSwapped] = useState<Record<string, string[]>>({});
  const [expanded, setExpanded] = useState(false);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  // Saving a look updates its heart without shuffling the list under the user's finger.
  const { favorites } = useFavorites();
  const [favoriteItemIds] = useState(() => [...new Set(favorites.flatMap(look => look.itemIds))]);
  // Read once: a look hidden now leaves the screen at once, and sinks from the next visit.
  const [dismissedAtStart] = useState(() => dismissed || []);
  // The same for the thumbs: the order does not move under the finger, and the stylist is not asked again on each tap.
  const [taste] = useState(() => buildTaste(votes, Date.now()));
  const [avoidAtStart] = useState(() => stylistAvoid(votes, dismissed || []));
  const favoriteColors = useFavoriteColors(login);
  const manualTemperature = weather.trim() && Number.isFinite(Number(weather.replace(',', '.'))) && Math.abs(Number(weather.replace(',', '.'))) <= 60 ? Number(weather.replace(',', '.')) : null;
  // Ручной ввод главнее, иначе — реальная погода рядом.
  const temperature = manualTemperature ?? (live ? Math.round(live.temperature) : null);
  const precipitation: Precipitation = precipitationChoice === 'auto' ? live?.precipitation ?? null : precipitationChoice === 'none' ? null : precipitationChoice;
  const gaps = useMemo(() => wardrobeGaps(items, { style, event, temperature, precipitation }, t), [items, style, event, temperature, precipitation, t]);
  const liveText = live ? (live.wind === null ? t('Сейчас {temp}°C, {description}', { temp: Math.round(live.temperature), description: t(describeWeatherCode(live.code)) })
      : t('Сейчас {temp}°C, {description}, ветер {wind} м/с', { temp: Math.round(live.temperature), description: t(describeWeatherCode(live.code)), wind: Math.round(live.wind) })) + (live.city ? `, ${live.city}` : '')
    : weatherLoading ? t('Определяем погоду…') : weatherError === 'permission' ? t('Разреши доступ к геолокации, чтобы узнать погоду.')
    : weatherError === 'location' ? t('Не удалось определить, где ты. Включи геолокацию или попробуй позже.') : t('Погода недоступна');
  const anchor = items.find(item => item.id === anchorId);
  const ruleLooks = useMemo(() => buildLooks(items, style, event, temperature === null ? '' : `${temperature}°C`, temperature, gender, beautyAdvice, {
    anchorId: anchor?.id, favoriteItemIds, precipitation, wind: manualTemperature === null ? live?.wind ?? null : null, dismissed: dismissedAtStart, favoriteColors, taste
  }), [items, style, event, temperature, gender, beautyAdvice, anchor?.id, favoriteItemIds, precipitation, live, manualTemperature, dismissedAtStart, favoriteColors, taste]);
  // The stylist model's looks come first; the rule-based ones fill the list after them, and stand
  // in alone while it is off, or when it failed.
  const stylist = useStylistLooks(items, { style, event, gender, temperature, precipitation, anchorId: anchor?.id, avoid: avoidAtStart,
    language: lang, count: 4 }, login);
  const looks = useMemo(() => {
    const known = new Map(items.map(item => [item.id, item]));
    const dismissedCores = new Set(dismissedAtStart);
    const fromStylist: GeneratedLook[] = [];
    for (const look of stylist.looks) {
      const selection = look.itemIds.map(id => known.get(id)).filter(Boolean) as WardrobeItem[];
      const core = lookCore(selection);
      if (!core || dismissedCores.has(core) || fromStylist.some(other => other.id === `ai:${core}`)) continue;
      fromStylist.push({ id: `ai:${core}`, title: look.title, why: look.why, stylingTips: look.tips, source: 'stylist', itemIds: selection.map(item => item.id),
        weather: temperature === null ? '' : `${temperature}°C`, temperature, style, event, makeup: ruleLooks[0]?.makeup || '', hair: ruleLooks[0]?.hair || '' });
    }
    const taken = new Set(fromStylist.map(look => look.id.slice(3)));
    const rest = ruleLooks.filter(look => !taken.has(lookCore(look.itemIds.map(id => known.get(id)).filter(Boolean) as WardrobeItem[])));
    return [...fromStylist, ...rest].slice(0, Math.max(ruleLooks.length, fromStylist.length));
  }, [stylist.looks, ruleLooks, items, dismissedAtStart]);
  const thinking = stylist.status === 'loading';
  const dislikedNow = useMemo(() => new Set(votes.filter(entry => entry.vote === 'dislike').map(entry => entry.exact)), [votes]);
  const piecesOf = (other: GeneratedLook) => (swapped[other.id] || other.itemIds).map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[];
  const exactOf = (other: GeneratedLook) => lookExact(piecesOf(other));

  // The look of the day: the screen is its paper, and the ideas below leave it out (it is already on the cover).
  const [heroLook, setHeroLook] = useState<WardrobeItem[] | null>(null);
  const screenPaper: PaperName | null = heroLook ? paperForLook(heroLook) : null;
  useStudioPaper(screenPaper);
  const heroExact = heroLook ? lookExact(heroLook) : '';
  const visible = thinking ? [] : looks.filter(look => !hidden.includes(look.id) && !dislikedNow.has(exactOf(look)));
  const ideas = visible.filter(look => !heroExact || exactOf(look) !== heroExact);

  // The idea open in the sheet; the sheet keeps the last one while it slides away.
  const openIndex = ideas.findIndex(look => look.id === openId);
  const current = openIndex >= 0 ? ideas[openIndex] : undefined;
  const lastOpen = useRef<{ look: GeneratedLook; index: number } | null>(null);
  if (current) lastOpen.current = { look: current, index: openIndex };
  const look = current || lastOpen.current?.look;
  const index = current ? openIndex : lastOpen.current?.index ?? 0;
  const ids = look ? swapped[look.id] || look.itemIds : [];
  const about = look ? describeLook(look, ids, index, items, anchor?.id, precipitation, t) : null;
  const lookPaper = about ? paperForLook(about.selection) : DEFAULT_PAPER;

  // A new occasion, style, weather or anchor starts again from the first look.
  const fresh = () => { Keyboard.dismiss(); setHidden([]); setOpenId(null); };
  // What is done with the idea teaches the ideas' order; only with the AI consent given.
  const told = (action: LookAction) => {
    if (login && look && about) { const { selection } = about; const shownAt = index; void hasAiConsent(login).then(ok => { if (ok) sendLookFeedback(action, look, selection, shownAt, precipitation); }); }
  };
  const replace = (from: string, to: string) => { if (look) setSwapped(previous => ({ ...previous, [look.id]: ids.map(id => id === from ? to : id) })); setReplaceId(null); };
  const close = () => { setOpenId(null); setReplaceId(null); setExpanded(false); };
  const hide = () => {
    if (!look || !about) return;
    told('dismiss');
    close();
    setHidden(previous => [...previous, look.id]);
    onDismiss?.(lookCore(about.selection));
  };
  // From the sheet: it slides away first, as iOS drops a window opened meanwhile.
  const tryOnIdea = () => {
    if (!about) return;
    told('tryon');
    const pieces = about.selection;
    close();
    setTimeout(() => tryOn(pieces), SHEET_CLOSE_MS);
  };
  const toSave: GeneratedLook | null = look && about ? { ...look, title: about.title, id: about.savedId, itemIds: ids, fitReasons: about.advice.reasons, stylingTips: about.tips, warnings: about.advice.warnings, tuckMode: about.advice.tuckMode } : null;

  // The hero's own look, with the same saved form and the same teaching as the ideas; only the live weather decides it.
  const heroPrecipitation: Precipitation = live?.precipitation ?? null;
  const dailyAbout = (daily: GeneratedLook) => {
    const { selection, advice, savedId, tips, title } = describeLook(daily, daily.itemIds, 0, items, undefined, heroPrecipitation, t);
    const tell = (action: LookAction) => { if (login) void hasAiConsent(login).then(ok => { if (ok) sendLookFeedback(action, daily, selection, 0, heroPrecipitation); }); };
    return { selection, title, told: tell, look: { ...daily, title, id: savedId, fitReasons: advice.reasons, stylingTips: tips, warnings: advice.warnings, tuckMode: advice.tuckMode } };
  };
  // Put aside in the hero: it leaves the ideas below at once too, and sinks from the next visit.
  const skipDaily = (core: string) => {
    const known = new Map(items.map(item => [item.id, item]));
    const same = looks.filter(other => lookCore(other.itemIds.map(id => known.get(id)).filter(Boolean) as WardrobeItem[]) === core).map(other => other.id);
    setHidden(previous => [...previous, ...same]);
    onDismiss?.(core);
  };

  // The heart keeps the look and counts as a like.
  const saved = () => { told('favorite'); if (about) onVote?.(about.selection, 'like'); };

  // While the stylist thinks, the places of its covers breathe; still when motion is reduced.
  const breath = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced || !thinking) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(breath, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true })
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduced, thinking]);

  const ground = useGround();
  const [gridWidth, setGridWidth] = useState(0);
  const coverWidth = gridWidth > 0 ? Math.floor((gridWidth - GRID_GAP) / 2) : 0;
  const [sheetWidth, setSheetWidth] = useState(0);
  const why = about ? (look?.source === 'stylist' && look.why ? look.why : about.tips[0]) || '' : '';
  const otherTips = about ? about.tips.filter(tip => tip !== why) : [];
  const WeatherIcon = precipitation === 'rain' ? CloudRain : precipitation === 'snow' ? CloudSnow : CloudSun;
  const degrees = temperature === null ? '' : formatDegrees(temperature);
  const selectedForSwap = about?.selection.find(item => item.id === replaceId);
  const alternatives = selectedForSwap ? items.filter(item => item.section === selectedForSwap.section && !ids.includes(item.id) && onePiece(item) === onePiece(selectedForSwap)) : [];
  // A cover lying on a paper of its own colour would vanish: the empty cover takes another.
  const emptyPaper: PaperName = screenPaper === DEFAULT_PAPER ? 'butter' : DEFAULT_PAPER;

  return <FormScrollView contentContainerStyle={styles.content}>
    {/* The weather the ideas are chosen for opens the weather, the style and the piece to build around. The cover
        already says the temperature: the button says it only when a temperature of one's own replaces it. */}
    <ScreenHeader title={t('Идеи')} right={<RoundButton icon={WeatherIcon} size={44} text={manualTemperature !== null ? degrees : undefined}
      label={degrees ? `${t('Погода и основа образа')}: ${degrees}` : t('Погода и основа образа')} onPress={() => { Keyboard.dismiss(); setTuning(true); }} />} />

    <DailyLookHero items={items} gender={gender} beautyAdvice={beautyAdvice} favoriteItemIds={favoriteItemIds} dismissed={dismissedAtStart} login={login} displayName={displayName}
      weather={live} weatherSettled={Boolean((live && !weatherLoading) || weatherError)} precipitation={heroPrecipitation} about={dailyAbout}
      onTryOn={heroIds => tryOn(heroIds.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[])} taste={taste} votes={votes} onVote={onVote || (() => {})} onSkip={skipDaily}
      onLook={setHeroLook} />

    {/* More ideas, for the occasion chosen here: each a small cover on its own paper. */}
    {heroLook ? <Text accessibilityRole="header" style={[TYPE.sectionTitle, styles.sectionTitle, { color: ground.ink }]}>{t('Ещё идеи')}</Text> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chipRow} keyboardShouldPersistTaps="handled">
      {EVENTS.map(value => <OccasionChip key={value} label={t(value)} active={event === value} onPress={() => { setEvent(value); fresh(); }} />)}
    </ScrollView>
    {anchor ? <View style={styles.anchor}>
      <Text style={[font('regular'), styles.anchorText, { color: ground.ink }]}>{t('Образы вокруг «{name}»', { name: anchor.name })}</Text>
      <RoundButton icon={X} size={36} label={t('Без привязки к вещи')} onPress={() => { setAnchorId('any'); fresh(); }} />
    </View> : null}

    {thinking ? <View accessibilityLiveRegion="polite">
      <Text style={[font('regular'), styles.note, { color: ground.soft }]}>{t('Стилист подбирает образы…')}</Text>
      <View style={styles.grid} onLayout={event => setGridWidth(event.nativeEvent.layout.width)}>
        {[0, 1].map(n => <Animated.View key={n} style={[styles.placeholder, { width: coverWidth || '48%', height: coverWidth ? coverArtHeight(coverWidth) + 64 : 260, backgroundColor: ground.ink,
          opacity: reduced ? 0.07 : breath.interpolate({ inputRange: [0, 1], outputRange: [0.04, 0.1] }) }]} />)}
      </View>
    </View> : null}

    {!ideas.length && !thinking ? <EmptyState paper={emptyPaper} title={t(!items.length ? 'Начнём с гардероба' : hidden.length ? 'Все варианты просмотрены' : 'Пока нет подходящих вещей')}
      hint={t(!items.length ? 'Добавь вещи в гардероб, чтобы подобрать сочетания.' : hidden.length ? 'Верни отложенные варианты или выбери другой повод.' : 'Добавь вещи или выбери другой повод и стиль.')}
      actionLabel={t(hidden.length ? 'Вернуть варианты' : 'К гардеробу')} onAction={hidden.length ? () => { setHidden([]); setOpenId(null); } : onWardrobe} /> : null}

    {ideas.length ? <View style={styles.grid} onLayout={event => setGridWidth(event.nativeEvent.layout.width)}>
      {coverWidth ? ideas.map((idea, n) => {
        const { selection, title } = lookOf(idea, swapped[idea.id] || idea.itemIds, n, items, t);
        return <LookCover key={idea.id} items={selection} paper={paperForLook(selection)} width={coverWidth} title={title}
          onPress={() => { setReplaceId(null); setExpanded(false); setOpenId(idea.id); }} />;
      }) : null}
    </View> : null}

    {gaps.length && items.length ? <View style={styles.gaps}>
      <Lightbulb size={18} strokeWidth={1.6} color={ground.ink} style={{ marginTop: 2 }} />
      <View style={styles.gapsText}>
        <Text style={[font('regular'), styles.body, { color: ground.ink }]}>{t('Для точного подбора под «{event}» не хватает: {items}.', { event: t(event).toLocaleLowerCase(), items: gaps.slice(0, 4).join(', ') })}</Text>
        <PillButton variant="secondary" size="sm" label={t('Добавить вещи')} onPress={onWardrobe} style={styles.gapsAction} />
      </View>
    </View> : null}

    {/* Weather, precipitation, the style and the piece to build around, from the button in the header */}
    <StudioSheet visible={tuning} title={t('Погода и основа образа')} onClose={() => { Keyboard.dismiss(); setTuning(false); }}>
      <View>
        <SectionLabel>{t('Погода рядом с тобой')}</SectionLabel>
        <View style={styles.liveRow}>
          <MapPin size={16} strokeWidth={1.7} color={c.muted} style={{ marginTop: 3 }} />
          <Text style={[font('regular'), styles.body, { flex: 1 }]}>{liveText}</Text>
          {weatherError === 'permission' ? <PillButton variant="secondary" size="sm" label={t('Открыть настройки')} onPress={() => { void Linking.openSettings().catch(() => {}); }} />
            : !weatherLoading ? <RoundButton icon={RefreshCw} size={36} label={t('Обновить погоду')} onPress={() => { void reload(); }} /> : null}
        </View>
      </View>
      <View style={styles.rule} />
      <View>
        <SectionLabel>{t('Температура')}</SectionLabel>
        <View style={styles.controlRow}>
          <View style={[styles.field, { borderColor: hairline(isDark) }]}>
            <Thermometer size={17} strokeWidth={1.7} color={c.muted} />
            <TextInput value={weather} onChangeText={value => { setWeather(value); setHidden([]); setOpenId(null); }}
              accessibilityLabel={t('Температура')} placeholder={live ? String(Math.round(live.temperature)) : '—'} placeholderTextColor={c.muted} keyboardType="numbers-and-punctuation" returnKeyType="done" onSubmitEditing={Keyboard.dismiss} maxLength={5}
              style={[serif('regular'), styles.fieldInput]} />
            <Text style={[font('regular'), styles.muted]}>°C</Text>
          </View>
          <Text style={[font('regular'), styles.muted, { flex: 1, alignSelf: 'center' }]}>{t(weather.trim() ? 'Своя температура вместо текущей' : 'Температура подставлена автоматически; можно ввести свою')}</Text>
        </View>
        {weather.trim() && temperature === null ? <Text style={[font('regular'), styles.error]}>{t('Температура от −60 до +60 °C')}</Text> : null}
      </View>
      <View>
        <SectionLabel>{t('Осадки')}</SectionLabel>
        <View style={styles.wrap}>{([['auto', live ? t('По погоде: {value}', { value: t(live.precipitation === 'rain' ? 'дождь' : live.precipitation === 'snow' ? 'снег' : 'без осадков') }) : t('По погоде')],
          ['none', t('Без осадков')], ['rain', t('Дождь')], ['snow', t('Снег')]] as [PrecipitationChoice, string][]).map(([value, label]) =>
          <ChoicePill key={value} label={label} active={precipitationChoice === value} onPress={() => { setPrecipitationChoice(value); fresh(); }} />)}</View>
      </View>
      <View>
        <SectionLabel>{t('Стиль')}</SectionLabel>
        <View style={styles.wrap}>{STYLES.map(value =>
          <ChoicePill key={value} label={t(value)} active={style === value} onPress={() => { setStyle(value); fresh(); }} />)}</View>
      </View>
      <View>
        <SectionLabel>{t('Вокруг какой вещи')}</SectionLabel>
        <OptionPicker options={['any', ...items.map(item => item.id)]} value={anchor?.id || 'any'} labels={Object.fromEntries([['any', t('Без привязки к вещи')], ...items.map(item => [item.id, item.name])])}
          onChange={value => { setAnchorId(value); fresh(); }} label={t('Основа образа')} />
      </View>
    </StudioSheet>

    {/* An idea opened from its cover: the cover large, the row Примерить / ♡ / ✕, then its pieces (each can be swapped),
        how well it fits and the advice. */}
    <StudioSheet visible={Boolean(current)} title={about?.title} onClose={close}>
      {look && about && toSave ? <>
        <View style={styles.sheetCover} onLayout={event => setSheetWidth(event.nativeEvent.layout.width)}>
          <PaperSurface paper={lookPaper} />
          <LookCollage items={about.selection} paper={lookPaper} width={sheetWidth} height={SHEET_COVER} pad={16} shadows />
        </View>
        <LookActionRow look={toSave} paper={lookPaper} onAdded={saved} skipLabel={t('Не сейчас')} onSkip={hide}>
          <PillButton label={t('Примерить')} icon={PersonStanding} onPress={tryOnIdea} />
        </LookActionRow>
        {why ? <Text style={[font('regular'), styles.body]}>{why}</Text> : null}
        {/* The pieces, each on its paper; tapping one offers what could replace it (the anchor piece stays) */}
        <SheetStrip showsHorizontalScrollIndicator={false} style={styles.stripBleed} contentContainerStyle={styles.pieces}>
          {about.selection.map(item => {
            const swappable = item.id !== anchor?.id;
            const on = replaceId === item.id;
            const piecePaper = paperFor(item);
            return <AppPressable key={item.id} haptics="selection" disabled={!swappable} accessibilityRole="button" accessibilityLabel={swappable ? t('Заменить {name}', { name: item.name }) : item.name}
              accessibilityState={{ selected: on }} onPress={() => setReplaceId(on ? null : item.id)} style={styles.piece}>
              <View style={[styles.pieceTile, on && { borderColor: c.text }]}>
                <PaperSurface paper={piecePaper} style={styles.pieceTileInner} />
                <GarmentImage item={item} print printRadius={3} style={styles.pieceImage} />
                {swappable ? <View style={[styles.swapBadge, { backgroundColor: on ? c.text : c.card }]}><ArrowRightLeft size={12} strokeWidth={2} color={on ? c.card : c.text} /></View> : null}
              </View>
              <Text style={[font('regular'), styles.pieceName]} numberOfLines={2}>{item.name}</Text>
            </AppPressable>;
          })}
        </SheetStrip>
        {selectedForSwap ? <View style={styles.swapPick}>
          <SectionLabel>{t('Вместо «{name}»', { name: selectedForSwap.name })}</SectionLabel>
          {alternatives.length ? <OptionPicker options={alternatives.map(item => item.id)} labels={Object.fromEntries(alternatives.map(item => [item.id, item.name]))} value="" label={t('Выбрать замену')} onChange={id => replace(selectedForSwap.id, id)} />
            : <Text style={[font('regular'), styles.muted]}>{t('Других вещей в этой категории нет.')}</Text>}
        </View> : null}
        <MatchSummary percent={about.match.percent} criteria={about.match.criteria} detailed={expanded} />
        {about.palette.length ? <Text style={[font('regular'), styles.muted]}>{about.palette.map(color => t(color)).join(', ')}</Text> : null}
        {about.advice.warnings.slice(0, expanded ? undefined : 1).map(warning => <View key={warning} style={styles.warning}><Text style={[font('regular'), styles.body]}>{warning}</Text></View>)}
        {about.swaps.length ? <View>{about.swaps.map((swap, n) => <AppPressable key={swap.from.id} accessibilityRole="button" onPress={() => replace(swap.from.id, swap.to.id)}
          style={[styles.swap, n > 0 && styles.hairline]}>
          <ArrowRightLeft size={18} strokeWidth={1.6} color={c.text} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[serif('regular'), styles.swapName]}>{swap.to.name}</Text>
            <Text style={[font('regular'), styles.muted]}>{swap.reason}</Text>
            <Text style={[font('regular'), styles.muted]}>{t('Вместо «{name}»', { name: swap.from.name })}</Text>
          </View>
        </AppPressable>)}</View> : null}
        {expanded ? <View style={{ gap: 10 }}>{otherTips.map(text => <Text key={text} style={[font('regular'), styles.body]}>{text}</Text>)}
          {beautyAdvice ? <Text style={[font('regular'), styles.body]}>{[look.makeup, look.hair].filter(Boolean).map(text => t(text)).join('\n')}</Text> : null}
        </View> : null}
        <AppPressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.details}>
          <Text style={[font('medium'), styles.link]}>{t(expanded ? 'Свернуть' : 'Почему сочетается')}</Text>
          {expanded ? <ChevronUp size={16} color={c.text} /> : <ChevronDown size={16} color={c.text} />}
        </AppPressable>
      </> : null}
    </StudioSheet>
  </FormScrollView>;
}

// The idea's cover at the top of its sheet.
const SHEET_COVER = 260;

const chip = StyleSheet.create({
  press: { borderRadius: 999 },
  pill: { height: 38, paddingHorizontal: 16, borderRadius: 999, borderWidth: PILL_EDGE, justifyContent: 'center' },
  label: { fontSize: 15, lineHeight: 19 }
});

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  content: { paddingBottom: 28, width: '100%', maxWidth: 720, alignSelf: 'center' },
  sectionTitle: { marginBottom: 12 },
  bleed: { marginHorizontal: -16, flexGrow: 0 },
  chipRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  anchor: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  anchorText: { flex: 1, fontSize: 14, lineHeight: 20 },
  note: { fontSize: 14, lineHeight: 20, marginTop: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, marginTop: 16 },
  placeholder: { borderRadius: RADII.print },
  gaps: { flexDirection: 'row', gap: 12, marginTop: 28 },
  gapsText: { flex: 1, gap: 12 },
  gapsAction: { alignSelf: 'flex-start' },
  link: { color: c.text, fontSize: 14, lineHeight: 20 },
  muted: { color: c.muted, fontSize: 13, lineHeight: 18 },
  body: { color: c.text, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  error: { color: c.danger, fontSize: 13, lineHeight: 18, marginTop: 8 },
  liveRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: c.border },
  controlRow: { flexDirection: 'row', gap: 12 },
  field: { width: 118, height: 50, borderRadius: 999, borderWidth: PILL_EDGE, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16 },
  fieldInput: { flex: 1, minWidth: 0, color: c.text, fontSize: 20, fontVariant: ['lining-nums'] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  warning: { paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: c.danger },
  swap: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  swapName: { color: c.text, fontSize: 17, lineHeight: 22 },
  swapPick: { gap: 2 },
  hairline: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  details: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  sheetCover: { height: SHEET_COVER, borderRadius: RADII.print, overflow: 'hidden' },
  stripBleed: { marginHorizontal: -20, flexGrow: 0 },
  pieces: { gap: 10, paddingHorizontal: 20 },
  piece: { width: 88, gap: 6 },
  pieceTile: { width: 88, height: 104, borderRadius: RADII.print + 2, borderWidth: 1.5, borderColor: 'transparent', padding: 2 },
  pieceTileInner: { margin: 2, borderRadius: RADII.print, overflow: 'hidden' },
  pieceImage: { position: 'absolute', left: 10, top: 10, width: 64, height: 80 },
  pieceName: { color: c.muted, fontSize: 12, lineHeight: 16 },
  swapBadge: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }
});
