import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Linking, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { ArrowRightLeft, ChevronDown, ChevronUp, MapPin, RefreshCw, SlidersHorizontal, X } from 'lucide-react-native';
import { useFavorites } from '../components/SaveLook';
import { SheetStrip } from '../components/ui/FormScrollView';
import { useFavoriteColors } from '../components/useFavoriteColors';
import { OptionPicker } from '../components/ui/OptionPicker';
import { AppPressable } from '../components/AppPressable';
import { GarmentImage } from '../components/studio/Garment';
import { StudioSheet } from '../components/studio/StudioSheet';
import { display, isCJK, fitLines, font, mono, SHEET_CLOSE_MS } from '../components/studio/studio';
import { LookActionRow, VoteHandler } from '../components/LookVote';
import { ShowNote, noteJoin, StageButton, StageEmpty, titleBox, useStageColors, useStageScene } from '../components/stage';
import { formatExit } from '../components/stage/ExitNumber';
import { Figure } from '../components/lineup/Figure';
import { LineUp, LineupExit } from '../components/lineup/LineUp';
import { SquareButton } from '../components/stage/SquareButton';
import { exitsKey, figureRole } from '../components/lineup/figure';
import { useLanguage, useT, localeFor } from '../constants/i18n';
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
import { useDailyLook } from '../components/DailyLookHero';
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
/** The key of the look of the day among the exits (an idea's key is its own id). */
const DAILY = 'daily';
const SEARCH = 'search';
const END = 'end';

/** The pieces of a look as it stands now (after any swap), and its name: cheap enough for every exit. */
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
type About = ReturnType<typeof describeLook>;

/** The word under an exit's number: the look of the day, else the category of the piece that leads the look. */
function leadLabel(selection: WardrobeItem[], t: T) {
  const rank = (item: WardrobeItem) => { const role = figureRole(item); return role === 'dress' || role === 'jumpsuit' ? 0 : role === 'top' ? 1 : role === 'outer' ? 2 : role === 'long' || role === 'short' ? 3 : 4; };
  const lead = [...selection].sort((a, b) => rank(a) - rank(b))[0];
  return lead?.category && lead.category !== 'Не определено' ? t(lead.category) : '';
}

/** One line in Golos: the look's name, then why it works. */
const stylistLine = (title: string, why: string) => `${title}${/[.!?…]$/.test(title) ? '' : '.'}${why ? ` ${why}` : ''}`;

export function RecommendationsScreen({ items, gender, beautyAdvice, onWardrobe, anchorRequest, dismissed, onDismiss, login, initialStyle, initialEvent, displayName, onContext, votes = [], onVote }: Props) {
  const t = useT();
  // «Примерить» opens the try-on window over the ideas; the person stays here.
  const dock = useGenerationDock();
  const tryOn = (pieces: WardrobeItem[]) => { if (pieces.length) dock.prepare(pieces); };
  const { lang } = useLanguage();
  const c = useStageColors();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const narrow = windowWidth < 360;
  const short = windowHeight < 720;
  const [event, setEvent] = useState(initialEvent && EVENTS.includes(initialEvent) ? initialEvent : 'Прогулка');
  const [style, setStyle] = useState(initialStyle && STYLES.includes(initialStyle) ? initialStyle : 'Кэжуал');
  const [anchorId, setAnchorId] = useState(anchorRequest?.id || 'any');
  // The exit whose card is open ('daily' or an idea's id); pieces swapped in a look are kept while the screen is open.
  const [openId, setOpenId] = useState<string | null>(null);
  // The exit in the light.
  const [focusKey, setFocusKey] = useState<string | null>(null);
  useEffect(() => { if (anchorRequest) { setAnchorId(anchorRequest.id); setOpenId(null); } }, [anchorRequest?.at]);
  useEffect(() => { onContext?.({ style, event }); }, [style, event]);
  const [weather, setWeather] = useState('');
  const [precipitationChoice, setPrecipitationChoice] = useState<PrecipitationChoice>('auto');
  // The weather comes by itself: the refinements (and the style, and the piece to build around) live in a sheet.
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

  // The look of the day is exit 01: its own look, with the same saved form and the same teaching as the ideas; only the
  // live weather decides it.
  const heroPrecipitation: Precipitation = live?.precipitation ?? null;
  const dailyAbout = useCallback((daily: GeneratedLook) => {
    const { selection, advice, savedId, tips, title } = describeLook(daily, daily.itemIds, 0, items, undefined, heroPrecipitation, t);
    const tell = (action: LookAction) => { if (login) void hasAiConsent(login).then(ok => { if (ok) sendLookFeedback(action, daily, selection, 0, heroPrecipitation); }); };
    return { selection, title, told: tell, look: { ...daily, title, id: savedId, fitReasons: advice.reasons, stylingTips: tips, warnings: advice.warnings, tuckMode: advice.tuckMode } };
  }, [items, heroPrecipitation, t, login]);
  // Put aside as the look of the day: it leaves the ideas at once too, and sinks from the next visit.
  const skipDaily = (core: string) => {
    const known = new Map(items.map(item => [item.id, item]));
    const same = looks.filter(other => lookCore(other.itemIds.map(id => known.get(id)).filter(Boolean) as WardrobeItem[]) === core).map(other => other.id);
    setHidden(previous => [...previous, ...same]);
    onDismiss?.(core);
  };
  const daily = useDailyLook({ items, gender, beautyAdvice, favoriteItemIds, dismissed: dismissedAtStart, login,
    weather: live, weatherSettled: Boolean((live && !weatherLoading) || weatherError), precipitation: heroPrecipitation, about: dailyAbout,
    onTryOn: heroIds => tryOn(heroIds.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[]), taste, votes, onVote: onVote || (() => {}), onSkip: skipDaily });
  const heroExact = daily.selection ? lookExact(daily.selection) : '';
  // Kept stable between renders: the line-up redraws its exits only when they change.
  const ideas = useMemo(() => thinking ? [] : looks.filter(look => !hidden.includes(look.id) && !dislikedNow.has(exactOf(look)))
    .filter(look => !heroExact || exactOf(look) !== heroExact), [thinking, looks, hidden, dislikedNow, heroExact, swapped, items]);

  // --- Today's line-up: the look of the day, the ideas for the occasion, the light still searching, the place after. ---
  const dailyReady = daily.state === 'ready' && daily.selection && daily.info;
  const lookCount = (dailyReady ? 1 : 0) + ideas.length;
  const searching = daily.state === 'waiting' || thinking;
  const endKind: 'gaps' | 'hidden' | null = !items.length ? null : gaps.length ? 'gaps' : hidden.length ? 'hidden' : null;
  const exits: LineupExit[] = useMemo(() => {
    const out: LineupExit[] = [];
    let n = 0;
    if (dailyReady) out.push({ key: DAILY, kind: 'look', number: ++n, label: t('Сегодня'), items: daily.selection!, name: daily.info!.title });
    else if (daily.state === 'waiting') out.push({ key: SEARCH, kind: 'search', number: n + 1, label: t('Сегодня'), note: t('Смотрим, что у тебя есть…') });
    if (thinking) {
      if (daily.state !== 'waiting') out.push({ key: SEARCH, kind: 'search', number: n + 1, label: t(event), note: t('Стилист подбирает образы…') });
    } else {
      ideas.forEach((idea, at) => {
        const { selection, title } = lookOf(idea, swapped[idea.id] || idea.itemIds, at, items, t);
        out.push({ key: idea.id, kind: 'look', number: ++n, label: leadLabel(selection, t) || t(event), items: selection, name: title });
      });
    }
    if (endKind && !searching && n > 0) out.push({ key: END, kind: 'end', number: n + 1, label: t(endKind === 'gaps' ? 'Не хватает' : 'Отложенные') });
    return out;
  }, [dailyReady, daily.selection, daily.info?.title, daily.state, thinking, ideas, swapped, items, t, event, endKind, searching]);
  const total = exits.length;
  // The exit in the light gone (put aside, the ideas arrived): the one now in its place steps into the light.
  const lastFocus = useRef(0);
  const found = exits.findIndex(exit => exit.key === focusKey);
  const focusIndex = found >= 0 ? found : Math.max(0, Math.min(exits.length - 1, focusKey ? lastFocus.current : 0));
  lastFocus.current = focusIndex;
  const focused = exits[focusIndex];
  const focusedIdea = focused && focused.key !== DAILY ? ideas.find(idea => idea.id === focused.key) : undefined;
  const focusedIdeaIndex = focusedIdea ? ideas.indexOf(focusedIdea) : -1;
  // What is said and done about the exit in the light.
  const focusedAbout: About | null = useMemo(() => {
    if (focused?.key === DAILY && daily.look) return describeLook(daily.look, daily.look.itemIds, 0, items, undefined, heroPrecipitation, t);
    if (focusedIdea) return describeLook(focusedIdea, swapped[focusedIdea.id] || focusedIdea.itemIds, focusedIdeaIndex, items, anchor?.id, precipitation, t);
    return null;
  }, [focused?.key, daily.look, focusedIdea, focusedIdeaIndex, swapped, items, anchor?.id, precipitation, heroPrecipitation, t]);

  // --- The card of an exit (its sheet): the look of the day, or an idea with its pieces to swap. ---
  const openIndex = ideas.findIndex(look => look.id === openId);
  const currentIdea = openIndex >= 0 ? ideas[openIndex] : undefined;
  const dailyOpen = openId === DAILY && Boolean(dailyReady && daily.look);
  const lastOpen = useRef<{ look: GeneratedLook; index: number; daily: boolean } | null>(null);
  if (currentIdea) lastOpen.current = { look: currentIdea, index: openIndex, daily: false };
  else if (dailyOpen && daily.look) lastOpen.current = { look: daily.look, index: 0, daily: true };
  const cardOpen = Boolean(currentIdea || dailyOpen);
  const look = cardOpen ? (currentIdea || daily.look!) : lastOpen.current?.look;
  const cardDaily = cardOpen ? dailyOpen : lastOpen.current?.daily ?? false;
  const index = currentIdea ? openIndex : lastOpen.current?.index ?? 0;
  const ids = look ? (cardDaily ? look.itemIds : swapped[look.id] || look.itemIds) : [];
  const about = look ? describeLook(look, ids, index, items, cardDaily ? undefined : anchor?.id, cardDaily ? heroPrecipitation : precipitation, t) : null;
  const cardNumber = cardDaily ? 1 : (exits.find(exit => exit.key === look?.id)?.number ?? index + 1);

  // A new occasion, style, weather or anchor starts again from the first look.
  const fresh = () => { Keyboard.dismiss(); setHidden([]); setOpenId(null); setFocusKey(null); };
  // What is done with an idea teaches the ideas' order; only with the AI consent given.
  const tell = (action: LookAction, idea: GeneratedLook, selection: WardrobeItem[], shownAt: number) => {
    if (login) void hasAiConsent(login).then(ok => { if (ok) sendLookFeedback(action, idea, selection, shownAt, precipitation); });
  };
  const told = (action: LookAction) => {
    if (cardDaily) { daily.info?.told(action); return; }
    if (look && about) tell(action, look, about.selection, index);
  };
  const replace = (from: string, to: string) => { if (look && !cardDaily) setSwapped(previous => ({ ...previous, [look.id]: ids.map(id => id === from ? to : id) })); setReplaceId(null); };
  const close = () => { setOpenId(null); setReplaceId(null); setExpanded(false); };
  const hide = () => {
    if (!look || !about) return;
    if (cardDaily) { close(); daily.skip(); return; }
    told('dismiss');
    close();
    setHidden(previous => [...previous, look.id]);
    onDismiss?.(lookCore(about.selection));
  };
  // From the sheet: it slides away first, as iOS drops a window opened meanwhile.
  const tryOnIdea = () => {
    if (!about) return;
    if (cardDaily) { close(); setTimeout(() => daily.tryOn(), SHEET_CLOSE_MS); return; }
    told('tryon');
    const pieces = about.selection;
    close();
    setTimeout(() => tryOn(pieces), SHEET_CLOSE_MS);
  };
  const toSave: GeneratedLook | null = cardDaily ? daily.info?.look ?? null
    : look && about ? { ...look, title: about.title, id: about.savedId, itemIds: ids, fitReasons: about.advice.reasons, stylingTips: about.tips, warnings: about.advice.warnings, tuckMode: about.advice.tuckMode } : null;
  // The heart keeps the look and counts as a like.
  const saved = () => { if (cardDaily) { daily.saved(); return; } told('favorite'); if (about) onVote?.(about.selection, 'like'); };

  // The same three choices for the exit in the light, from the stage itself.
  const focusedSave: GeneratedLook | null = focused?.key === DAILY ? daily.info?.look ?? null
    : focusedIdea && focusedAbout ? { ...focusedIdea, title: focusedAbout.title, id: focusedAbout.savedId, itemIds: swapped[focusedIdea.id] || focusedIdea.itemIds,
      fitReasons: focusedAbout.advice.reasons, stylingTips: focusedAbout.tips, warnings: focusedAbout.advice.warnings, tuckMode: focusedAbout.advice.tuckMode } : null;
  const tryFocused = () => {
    if (focused?.key === DAILY) { daily.tryOn(); return; }
    if (!focusedIdea || !focusedAbout) return;
    tell('tryon', focusedIdea, focusedAbout.selection, focusedIdeaIndex);
    tryOn(focusedAbout.selection);
  };
  const saveFocused = () => {
    if (focused?.key === DAILY) { daily.saved(); return; }
    if (!focusedIdea || !focusedAbout) return;
    tell('favorite', focusedIdea, focusedAbout.selection, focusedIdeaIndex);
    onVote?.(focusedAbout.selection, 'like');
  };
  const skipFocused = () => {
    if (focused?.key === DAILY) { daily.skip(); return; }
    if (!focusedIdea || !focusedAbout) return;
    tell('dismiss', focusedIdea, focusedAbout.selection, focusedIdeaIndex);
    setHidden(previous => [...previous, focusedIdea.id]);
    onDismiss?.(lookCore(focusedAbout.selection));
  };
  const openExit = (key: string, item?: WardrobeItem) => {
    if (key === SEARCH || key === END) return;
    setExpanded(false);
    // A piece tapped in the figure: the card opens on it, ready to be swapped (the look of the day keeps its pieces).
    setReplaceId(item && key !== DAILY && item.id !== anchor?.id ? item.id : null);
    setOpenId(key);
  };

  const why = about ? (look?.source === 'stylist' && look.why ? look.why : about.tips[0]) || '' : '';
  const otherTips = about ? about.tips.filter(tip => tip !== why) : [];
  const selectedForSwap = !cardDaily ? about?.selection.find(item => item.id === replaceId) : undefined;
  const alternatives = selectedForSwap ? items.filter(item => item.section === selectedForSwap.section && !ids.includes(item.id) && onePiece(item) === onePiece(selectedForSwap)) : [];

  // --- What the screen says. ---
  const locale = localeFor(lang);
  const [now] = useState(() => new Date());
  const date = (daily.now || now).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'long' });
  const degrees = temperature === null ? '' : formatDegrees(temperature);
  const sky = precipitationChoice === 'rain' ? t('Дождь') : precipitationChoice === 'snow' ? t('Снег') : precipitationChoice === 'none' ? t('Без осадков')
    : manualTemperature === null && live ? t(describeWeatherCode(live.code)) : '';
  const weatherNote = degrees ? noteJoin(degrees, sky) : weatherLoading ? t('Определяем погоду…')
    : weatherError === 'permission' ? t('Разрешить геолокацию') : weatherError ? t('Погода недоступна') : '';
  const pressWeather = () => {
    if (!degrees && weatherError === 'permission') { void Linking.openSettings().catch(() => {}); return; }
    if (!degrees && weatherError) { void reload(); return; }
    Keyboard.dismiss(); setTuning(true);
  };
  const headlineSize = narrow ? (short ? 30 : 34) : short ? 36 : 44;
  // The count once it is known; while the stylist still picks, the exits without a number. The number stands a little
  // apart from its word (the display face's tight space would glue them).
  const headline = (searching ? [t('Выходы'), t('на сегодня')] : [t(exitsKey(lookCount, lang), { count: lookCount }), t('на сегодня')])
    .map(line => line.replace(/^(\d+) /, '$1\u2004'));
  const focusedLine = !focused ? ''
    : focused.kind === 'search' ? focused.note
    : focused.kind === 'end' ? (endKind === 'gaps' ? t('Для точного подбора под «{event}» не хватает: {items}.', { event: t(event).toLocaleLowerCase(), items: gaps.slice(0, 4).join(', ') })
      : t('Верни отложенные варианты или выбери другой повод.'))
    : focused.key === DAILY && daily.info ? stylistLine(daily.info.title, !live && daily.settled ? t('Погоду пока не вижу, так что образ на любой день') : focusedAbout?.tips[0] || '')
    : focusedAbout ? stylistLine(focusedAbout.title, (focusedIdea?.source === 'stylist' && focusedIdea.why ? focusedIdea.why : focusedAbout.tips[0]) || '') : '';
  const lineTitle = focused?.kind === 'look' ? focused.name : '';
  // Today's line-up numbers its own exits (01…N of today's looks, «Примерить выход 02»): a different counter from the
  // journal's exits (stage/exits), on purpose. It is a programme for today, not the try-ons made.
  const exitNumber = focused ? formatExit(focused.number, total) : '';
  const emptyWardrobe = !items.length;
  const nothing = !emptyWardrobe && !lookCount && !searching;

  return <View style={styles.screen}>
    {/* The show note: the day, and the weather the exits are chosen for (or the way to let the app see it). */}
    <View style={styles.noteRow}>
      <ShowNote tone="ink" style={styles.noteLeft}>{date}</ShowNote>
      {weatherNote ? <AppPressable haptics="selection" accessibilityRole="button" hitSlop={12} onPress={pressWeather} style={styles.noteRight}
        accessibilityLabel={degrees ? `${t('Погода и основа образа')}: ${degrees}` : weatherNote}>
        <ShowNote tally={Boolean(!degrees && weatherError && weatherError !== 'permission')} tone={degrees ? 'soft' : 'ink'}>{weatherNote}</ShowNote>
      </AppPressable> : null}
    </View>

    {emptyWardrobe ? (
      <View style={styles.emptyWrap}>
        <EmptyLight />
        <StageEmpty number="01" title={t('Начнём с гардероба')} hint={t('Добавь вещи в гардероб, чтобы подобрать сочетания.')} actionLabel={t('К гардеробу')} onAction={onWardrobe} />
      </View>
    ) : <>
      {/* «4 выхода на сегодня»: two display lines, each fitted to its line; the weather and the base of the look at the right. */}
      <View style={styles.headRow}>
        <View style={styles.headText} accessible accessibilityRole="header" accessibilityLabel={headline.join(' ')}>
          {headline.map((line, n) => (
            <Text key={n} allowFontScaling={false} style={[display(900, line), styles.headline, titleBox(headlineSize, isCJK(line)), { color: c.ink }, n > 0 && !isCJK(line) && { marginTop: -Math.round(headlineSize * 0.2) }]}
              numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{line}</Text>
          ))}
        </View>
        <SquareButton icon={SlidersHorizontal} size={40} label={t('Погода и основа образа')} onPress={() => { Keyboard.dismiss(); setTuning(true); }} style={styles.tune} />
      </View>

      {/* The occasions: a quiet line of words, the chosen one with the red dot; the piece the looks are built around first. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.occasions} contentContainerStyle={styles.occasionRow} keyboardShouldPersistTaps="handled">
        {anchor ? <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={`${t('Образы вокруг «{name}»', { name: anchor.name })}. ${t('Без привязки к вещи')}`}
          hitSlop={10} onPress={() => { setAnchorId('any'); fresh(); }} style={[styles.anchor, { borderColor: c.edge }]}>
          <Text style={[mono(500), styles.word, { color: c.ink }]} numberOfLines={1}>{t('Вокруг: {name}', { name: anchor.name })}</Text>
          <X size={12} strokeWidth={1.8} color={c.ink} />
        </AppPressable> : null}
        {EVENTS.map(value => {
          const on = event === value;
          return <AppPressable key={value} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={t(value)} hitSlop={10}
            onPress={() => { setEvent(value); fresh(); }} style={styles.wordPress}>
            {on ? <View style={[styles.wordDot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
            <Text style={[mono(500), styles.word, { color: on ? c.ink : c.soft }]}>{t(value)}</Text>
          </AppPressable>;
        })}
      </ScrollView>

      {nothing ? (
        <View style={styles.emptyWrap}>
          <EmptyLight />
          <StageEmpty number={formatExit(1)} title={t(hidden.length ? 'Все варианты просмотрены' : 'Пока нет подходящих вещей')}
            hint={[t(hidden.length ? 'Верни отложенные варианты или выбери другой повод.' : 'Добавь вещи или выбери другой повод и стиль.'),
              gaps.length ? t('Для точного подбора под «{event}» не хватает: {items}.', { event: t(event).toLocaleLowerCase(), items: gaps.slice(0, 4).join(', ') }) : ''].filter(Boolean).join(' ')}
            actionLabel={t(hidden.length ? 'Вернуть варианты' : 'К гардеробу')} onAction={hidden.length ? () => { setHidden([]); setOpenId(null); } : onWardrobe} />
        </View>
      ) : <>
        <LineUp exits={exits} index={focusIndex} total={total} paused={tuning || cardOpen}
          onFocus={key => setFocusKey(key)} onOpen={openExit} />

        {/* One stylist line: the name of the exit, why it works. Tapping it opens the exit's card. */}
        <AppPressable accessibilityRole={focused?.kind === 'look' ? 'button' : 'text'} disabled={focused?.kind !== 'look'} feedback={false}
          accessibilityHint={focused?.kind === 'look' ? t('Почему сочетается') : undefined} onPress={() => focused && openExit(focused.key)}
          style={[styles.line, { height: (short ? 2 : 3) * 21 + 6 }]}>
          <Text style={[font('regular'), styles.lineText, { color: c.soft }]} numberOfLines={short ? 2 : 3}>
            {lineTitle && focusedLine.startsWith(lineTitle) ? <><Text style={[font('semibold'), { color: c.ink }]}>{focusedLine.slice(0, lineTitle.length + 1)}</Text>{focusedLine.slice(lineTitle.length + 1)}</> : focusedLine}
          </Text>
        </AppPressable>

        {/* What to do with it: try this exit on, keep it, put it aside; at the end, what the wardrobe needs. */}
        <View style={styles.actions}>
          {focused?.kind === 'look' && focusedSave ? (
            <LookActionRow look={focusedSave} onAdded={saveFocused} skipLabel={t(focused.key === DAILY ? 'Не сегодня' : 'Не сейчас')} onSkip={skipFocused}>
              <StageButton label={t('Примерить выход {n}', { n: exitNumber })} onPress={tryFocused} compact={narrow} />
            </LookActionRow>
          ) : focused?.kind === 'end' ? (
            <View style={styles.endActions}>
              {endKind === 'gaps' ? <StageButton label={t('Добавить вещи')} onPress={onWardrobe} style={styles.grow} compact={narrow} /> : null}
              {hidden.length ? <StageButton variant={endKind === 'gaps' ? 'secondary' : 'primary'} label={t('Вернуть варианты')} compact={narrow}
                onPress={() => { setHidden([]); setOpenId(null); setFocusKey(null); }} style={styles.grow} /> : null}
            </View>
          ) : <View style={styles.actionsPlaceholder} />}
        </View>
      </>}
    </>}

    {/* Weather, precipitation, the style and the piece to build around, from the button by the headline. */}
    <StudioSheet visible={tuning} title={t('Погода и основа образа')} onClose={() => { Keyboard.dismiss(); setTuning(false); }}>
      <View style={styles.group}>
        <ShowNote>{t('Погода рядом с тобой')}</ShowNote>
        <View style={styles.liveRow}>
          <MapPin size={16} strokeWidth={1.6} color={c.soft} style={{ marginTop: 3 }} />
          <Text style={[font('regular'), styles.body, { color: c.ink, flex: 1 }]}>{liveText}</Text>
          {weatherError === 'permission' ? <StageButton variant="secondary" size="sm" label={t('Открыть настройки')} onPress={() => { void Linking.openSettings().catch(() => {}); }} />
            : !weatherLoading ? <SquareButton icon={RefreshCw} size={40} label={t('Обновить погоду')} onPress={() => { void reload(); }} /> : null}
        </View>
      </View>
      <View style={[styles.rule, { backgroundColor: c.line }]} />
      <View style={styles.group}>
        <ShowNote>{t('Температура')}</ShowNote>
        <View style={styles.controlRow}>
          <View style={[styles.field, { borderColor: c.edge }]}>
            <TextInput value={weather} onChangeText={value => { setWeather(value); setHidden([]); setOpenId(null); }}
              accessibilityLabel={t('Температура')} placeholder={live ? String(Math.round(live.temperature)) : '—'} placeholderTextColor={c.faint} keyboardType="numbers-and-punctuation" returnKeyType="done" onSubmitEditing={Keyboard.dismiss} maxLength={5}
              style={[font('semibold'), styles.fieldInput, { color: c.ink }]} />
            <Text style={[mono(500), styles.unit, { color: c.soft }]}>°C</Text>
          </View>
          <Text style={[font('regular'), styles.muted, { color: c.soft, flex: 1, alignSelf: 'center' }]}>{t(weather.trim() ? 'Своя температура вместо текущей' : 'Температура подставлена автоматически; можно ввести свою')}</Text>
        </View>
        {weather.trim() && temperature === null ? <View style={styles.errorRow}><View style={[styles.errorDot, { backgroundColor: c.tally }]} />
          <Text style={[font('regular'), styles.muted, { color: c.ink }]}>{t('Температура от −60 до +60 °C')}</Text></View> : null}
      </View>
      <View style={styles.group}>
        <ShowNote>{t('Осадки')}</ShowNote>
        <Words value={precipitationChoice} onChange={value => { setPrecipitationChoice(value as PrecipitationChoice); fresh(); }}
          options={[['auto', live ? t('По погоде: {value}', { value: t(live.precipitation === 'rain' ? 'дождь' : live.precipitation === 'snow' ? 'снег' : 'без осадков') }) : t('По погоде')],
            ['none', t('Без осадков')], ['rain', t('Дождь')], ['snow', t('Снег')]]} />
      </View>
      <View style={styles.group}>
        <ShowNote>{t('Стиль')}</ShowNote>
        <Words value={style} onChange={value => { setStyle(value); fresh(); }} options={STYLES.map(value => [value, t(value)])} />
      </View>
      <View style={styles.group}>
        <ShowNote>{t('Вокруг какой вещи')}</ShowNote>
        <OptionPicker options={['any', ...items.map(item => item.id)]} value={anchor?.id || 'any'} labels={Object.fromEntries([['any', t('Без привязки к вещи')], ...items.map(item => [item.id, item.name])])}
          onChange={value => { setAnchorId(value); fresh(); }} label={t('Основа образа')} />
      </View>
    </StudioSheet>

    {/* The card of an exit, opened from the stage: the figure, the row Примерить / ♡ / ✕, why it works, its pieces (each
        can be swapped), how well it fits and the advice. */}
    <StudioSheet visible={cardOpen} title={about ? noteJoin(t('Выход {n}', { n: formatExit(cardNumber, total) }), about.title) : ''} onClose={close}>
      {look && about && toSave ? <>
        <CardFigure items={about.selection} />
        <LookActionRow look={toSave} onAdded={saved} skipLabel={t(cardDaily ? 'Не сегодня' : 'Не сейчас')} onSkip={hide}>
          <StageButton label={t('Примерить')} onPress={tryOnIdea} />
        </LookActionRow>
        {why ? <Text style={[font('regular'), styles.body, { color: c.ink }]}>{why}</Text> : null}
        {/* The pieces; tapping one offers what could replace it (the anchor piece, and the look of the day, stay as they are). */}
        <SheetStrip showsHorizontalScrollIndicator={false} style={styles.stripBleed} contentContainerStyle={styles.pieces}>
          {about.selection.map(item => {
            const swappable = !cardDaily && item.id !== anchor?.id;
            const on = replaceId === item.id;
            return <AppPressable key={item.id} haptics="selection" disabled={!swappable} accessibilityRole="button" accessibilityLabel={swappable ? t('Заменить {name}', { name: item.name }) : item.name}
              accessibilityState={{ selected: on }} onPress={() => setReplaceId(on ? null : item.id)} style={styles.piece}>
              <Tile item={item} selected={on} badge={swappable} />
              <Text style={[font('regular'), styles.pieceName, { color: on ? c.ink : c.soft }]} numberOfLines={2}>{item.name}</Text>
            </AppPressable>;
          })}
        </SheetStrip>
        {selectedForSwap ? <View style={styles.group}>
          <ShowNote tally>{t('Вместо «{name}»', { name: selectedForSwap.name })}</ShowNote>
          {alternatives.length ? <SheetStrip showsHorizontalScrollIndicator={false} style={styles.stripBleed} contentContainerStyle={styles.pieces}>
            {alternatives.map(item => <AppPressable key={item.id} haptics="selection" accessibilityRole="button" accessibilityLabel={t('Выбрать замену') + `: ${item.name}`}
              onPress={() => replace(selectedForSwap.id, item.id)} style={styles.piece}>
              <Tile item={item} />
              <Text style={[font('regular'), styles.pieceName, { color: c.soft }]} numberOfLines={2}>{item.name}</Text>
            </AppPressable>)}
          </SheetStrip> : <Text style={[font('regular'), styles.muted, { color: c.soft }]}>{t('Других вещей в этой категории нет.')}</Text>}
        </View> : null}
        <MatchSummary percent={about.match.percent} criteria={about.match.criteria} detailed={expanded} />
        {about.palette.length ? <ShowNote>{about.palette.map(color => t(color)).join(' · ')}</ShowNote> : null}
        {about.advice.warnings.slice(0, expanded ? undefined : 1).map(warning => <View key={warning} style={styles.warning}>
          <View style={[styles.errorDot, { backgroundColor: c.tally }]} />
          <Text style={[font('regular'), styles.body, { color: c.ink }]}>{warning}</Text>
        </View>)}
        {!cardDaily && about.swaps.length ? <View>{about.swaps.map((swap, n) => <AppPressable key={swap.from.id} accessibilityRole="button" onPress={() => replace(swap.from.id, swap.to.id)}
          style={[styles.swap, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
          <ArrowRightLeft size={18} strokeWidth={1.6} color={c.ink} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[font('semibold'), styles.swapName, { color: c.ink }]}>{swap.to.name}</Text>
            <Text style={[font('regular'), styles.muted, { color: c.soft }]}>{swap.reason}</Text>
            <Text style={[font('regular'), styles.muted, { color: c.soft }]}>{t('Вместо «{name}»', { name: swap.from.name })}</Text>
          </View>
        </AppPressable>)}</View> : null}
        {expanded ? <View style={{ gap: 10 }}>{otherTips.map(text => <Text key={text} style={[font('regular'), styles.body, { color: c.ink }]}>{text}</Text>)}
          {beautyAdvice ? <Text style={[font('regular'), styles.body, { color: c.ink }]}>{[look.makeup, look.hair].filter(Boolean).map(text => t(text)).join('\n')}</Text> : null}
        </View> : null}
        <AppPressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.details}>
          <Text style={[font('medium'), styles.link, { color: c.ink }]}>{t(expanded ? 'Свернуть' : 'Почему сочетается')}</Text>
          {expanded ? <ChevronUp size={16} color={c.ink} /> : <ChevronDown size={16} color={c.ink} />}
        </AppPressable>
      </> : null}
    </StudioSheet>
  </View>;
}

/** An empty stage: no cone onto a floor line, only the empty spot's own pool. */
function EmptyLight() {
  useStageScene({ light: 'none' });
  return null;
}

/** The figure at the top of an exit's card, standing on the sheet's floor. */
function CardFigure({ items }: { items: WardrobeItem[] }) {
  const [width, setWidth] = useState(0);
  return (
    <View style={styles.cardStage} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width ? <Figure items={items} width={Math.min(width, 300)} height={CARD_FIGURE} lit /> : null}
    </View>
  );
}

/** A piece's tile in the card: the garment on a raised square (a photograph as a print), its frame red when chosen. */
function Tile({ item, selected, badge }: { item: WardrobeItem; selected?: boolean; badge?: boolean }) {
  const c = useStageColors();
  return (
    <View style={[styles.tile, { backgroundColor: c.raised, borderColor: selected ? c.tally : 'transparent' }]}>
      <GarmentImage item={item} print printRadius={1} style={styles.tileImage} />
      {badge ? <View style={[styles.swapBadge, { backgroundColor: c.surface, borderColor: c.edge }]}><ArrowRightLeft size={11} strokeWidth={1.8} color={c.ink} /></View> : null}
    </View>
  );
}

/** A choice among a few: a quiet line of mono words, the chosen one with the red dot (no chips). */
function Words({ value, options, onChange }: { value: string; options: string[][]; onChange: (value: string) => void }) {
  const c = useStageColors();
  return (
    <View style={styles.words}>
      {options.map(([key, label]) => {
        const on = key === value;
        return <AppPressable key={key} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label}
          onPress={() => onChange(key)} style={styles.wordChoice}>
          {on ? <View style={[styles.wordDot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
          <Text style={[mono(500), styles.word, { color: on ? c.ink : c.soft }]} {...fitLines(label, 2)}>{label}</Text>
        </AppPressable>;
      })}
    </View>
  );
}

// The figure at the top of an exit's card.
const CARD_FIGURE = 230;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 22 },
  noteLeft: { flexShrink: 0 },
  noteRight: { flexShrink: 1, minWidth: 0, alignItems: 'flex-end' },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 4 },
  headText: { flex: 1, minWidth: 0 },
  headline: { textTransform: 'uppercase' },
  tune: { marginTop: 8 },
  occasions: { flexGrow: 0, marginHorizontal: -16, marginTop: 2 },
  occasionRow: { gap: 18, paddingHorizontal: 16, alignItems: 'center', minHeight: 32 },
  anchor: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 2, paddingHorizontal: 8, height: 26, maxWidth: 220 },
  wordPress: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 },
  wordDot: { width: 5, height: 5, borderRadius: 2.5, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  word: { flexShrink: 1, fontSize: 10, lineHeight: 14, letterSpacing: 1.3, textTransform: 'uppercase' },
  // A fixed height: the stage above never moves when the next exit's line is shorter.
  line: { justifyContent: 'center', marginTop: 2 },
  lineText: { fontSize: 15, lineHeight: 21 },
  actions: { marginTop: 8, marginBottom: 6 },
  actionsPlaceholder: { height: 52 },
  endActions: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
  emptyWrap: { flex: 1, justifyContent: 'center' },
  group: { gap: 10 },
  body: { fontSize: 15, lineHeight: 22, flexShrink: 1 },
  muted: { fontSize: 13, lineHeight: 18 },
  link: { fontSize: 14, lineHeight: 20 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rule: { height: StyleSheet.hairlineWidth },
  controlRow: { flexDirection: 'row', gap: 12 },
  field: { width: 112, height: 48, borderRadius: 2, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14 },
  fieldInput: { flex: 1, minWidth: 0, fontSize: 20, fontVariant: ['lining-nums'] },
  unit: { fontSize: 11, letterSpacing: 1.2 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  errorDot: { width: 6, height: 6, borderRadius: 3, marginTop: 1 },
  words: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 4 },
  wordChoice: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, maxWidth: '100%' },
  warning: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  swap: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  swapName: { fontSize: 17, lineHeight: 22 },
  details: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  cardStage: { height: CARD_FIGURE + 26, alignItems: 'center', justifyContent: 'flex-start', overflow: 'hidden' },
  stripBleed: { marginHorizontal: -20, flexGrow: 0 },
  pieces: { gap: 10, paddingHorizontal: 20 },
  piece: { width: 84, gap: 6 },
  tile: { width: 84, height: 100, borderRadius: 2, borderWidth: 1, overflow: 'hidden' },
  tileImage: { position: 'absolute', left: 9, top: 9, width: 64, height: 80 },
  pieceName: { fontSize: 12, lineHeight: 16 },
  swapBadge: { position: 'absolute', top: 5, right: 5, width: 22, height: 22, borderRadius: 2, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' }
});
