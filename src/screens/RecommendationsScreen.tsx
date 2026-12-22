import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Linking, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { ArrowRightLeft, ChevronDown, ChevronUp, MapPin, SlidersHorizontal, X } from 'lucide-react-native';
import { useFavorites } from '../components/SaveLook';
import { SheetStrip } from '../components/ui/FormScrollView';
import { useFavoriteColors } from '../components/useFavoriteColors';
import { OptionPicker } from '../components/ui/OptionPicker';
import { AppPressable } from '../components/AppPressable';
import { GarmentImage } from '../components/studio/Garment';
import { StudioSheet } from '../components/studio/StudioSheet';
import { display, fitLines, font, SHEET_CLOSE_MS } from '../components/studio/studio';
import { LookActionRow, VoteHandler } from '../components/LookVote';
import { StageButton, StageEmpty, useStageColors, useStageScene } from '../components/stage';
import { Board } from '../components/lineup/Board';
import { LineUp, LineupExit } from '../components/lineup/LineUp';
import { SquareButton } from '../components/stage/SquareButton';
import { useHelpRoom } from '../components/beta/HelpPill';
import { boardRole } from '../components/lineup/board';
import { namedPiece } from '../domain/namedPiece';
import { useLanguage, useT } from '../constants/i18n';
import { GeneratedLook } from '../types/looks';
import { WardrobeItem } from '../data/mock';
import { Gender } from '../types/profile';
import { assessLook, buildLooks, closestFix, EVENTS, getOutfitSwaps, lookCore, lookHoldsTogether, OutfitContext, Precipitation, STYLES, VERDICT_TEXT, wardrobeCanDress, wardrobeFix, wardrobeGaps } from '../domain/outfits';
import { MatchSummary } from '../components/MatchSummary';
import { useWeather } from '../components/useWeather';
import { describeWeatherCode } from '../services/weather';
import { useOccasionLooks } from '../components/lineup/useOccasionLooks';
import { DailyCard } from '../components/lineup/DailyCard';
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
/** An idea scored below this is not shown at all: a summer dress in the snow is no idea for today, whoever proposed it. */
const MIN_IDEA_PERCENT = 45;
/** The styles as the Russian screen names them (the keys stay as the server and the saved choices know them). */
const RU_STYLE_NAMES: Record<string, string> = { 'Old money': 'Олд мани', 'Смарт-кэжуал': 'Смарт кэжуал' };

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
  // One judgement: the score, the verdict and the red dots come from it together (domain/outfits assessLook).
  const match = assessLook(selection, context, t);
  const advice = { reasons: match.reasons, tips: match.tips, warnings: match.problems, tuckMode: match.tuckMode };
  const swaps = getOutfitSwaps(selection, items, context, anchorId, t);
  const savedId = `${look.id}:${ids.join(',')}`;
  const palette = [...new Set(selection.map(item => item.color))].filter(color => color && color !== 'Не определено');
  const tips = asComposed ? [...(look.why ? [look.why] : []), ...(look.stylingTips || [])] : advice.tips;
  return { selection, advice, match, swaps, savedId, palette, tips, title };
}
type About = ReturnType<typeof describeLook>;

/** The word under an exit's number: the look of the day, else the category of the piece that leads the look. */
function leadLabel(selection: WardrobeItem[], t: T) {
  const rank = (item: WardrobeItem) => { const role = boardRole(item); return role === 'top' ? 0 : role === 'layer' ? 1 : role === 'outer' ? 2 : role === 'bottom' ? 3 : 4; };
  const lead = [...selection].sort((a, b) => rank(a) - rank(b))[0];
  return lead?.category && lead.category !== 'Не определено' ? t(lead.category) : '';
}

/** The piece a stylist's look names in its title or why (the board's red dot); none for a rule-made or swapped look. */
function namedOf(look: GeneratedLook | null | undefined, selection: WardrobeItem[], asComposed: boolean, t: T) {
  if (!look || look.source !== 'stylist' || !asComposed) return null;
  return namedPiece(selection, look.title, look.why, piece => [piece.category || '', t(piece.category || '')]);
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
  const { width: windowWidth } = useWindowDimensions();
  const narrow = windowWidth < 360;
  // The «Помощь» tag takes the title row's right end: the title steps down to 26 pt, and on a narrow phone to «Идеи».
  const helpRoom = useHelpRoom();
  const ideasTitle = helpRoom && windowWidth < 430 ? t('Идеи') : t('Идеи на сегодня');
  const { height: windowHeight } = useWindowDimensions();
  // The card's figure: large, yet the name and Примерить still show under it on a small phone.
  const cardFigure = Math.round(Math.max(220, Math.min(360, windowHeight * 0.4)));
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
  // Asked per occasion and kept for the day: the chosen occasion drives the ideas, and going back to one is instant.
  const stylist = useOccasionLooks(items, { style, event, gender, temperature, precipitation, anchorId: anchor?.id, avoid: avoidAtStart,
    language: lang, count: 4 }, login);
  const looks = useMemo(() => {
    const known = new Map(items.map(item => [item.id, item]));
    const dismissedCores = new Set(dismissedAtStart);
    const fromStylist: GeneratedLook[] = [];
    const context: OutfitContext = { style, event, temperature, precipitation };
    for (const look of stylist.looks) {
      const selection = look.itemIds.map(id => known.get(id)).filter(Boolean) as WardrobeItem[];
      const core = lookCore(selection);
      if (!core || dismissedCores.has(core) || fromStylist.some(other => other.id === `ai:${core}`)) continue;
      // What the server's check would refuse (a deploy behind): never a second piece of the anchor's kind.
      if (!lookHoldsTogether(selection, anchor?.id)) continue;
      // Judged as the rule-made ideas are: a look off the weather or the occasion is not offered, whoever put it together.
      if (assessLook(selection, context).percent < MIN_IDEA_PERCENT) continue;
      fromStylist.push({ id: `ai:${core}`, title: look.title, why: look.why, stylingTips: look.tips, source: 'stylist', itemIds: selection.map(item => item.id),
        weather: temperature === null ? '' : `${temperature}°C`, temperature, style, event, makeup: ruleLooks[0]?.makeup || '', hair: ruleLooks[0]?.hair || '' });
    }
    const taken = new Set(fromStylist.map(look => look.id.slice(3)));
    const rest = ruleLooks.filter(look => (look.matchPercent ?? 0) >= MIN_IDEA_PERCENT && !taken.has(lookCore(look.itemIds.map(id => known.get(id)).filter(Boolean) as WardrobeItem[])));
    return [...fromStylist, ...rest].slice(0, Math.max(ruleLooks.length, fromStylist.length));
  }, [stylist.looks, ruleLooks, items, dismissedAtStart, anchor?.id, style, event, temperature, precipitation]);
  const thinking = stylist.status === 'loading';
  // The stylist failed (an error, the server busy, no answer in time): the rule-based ideas stand in, said in one quiet line.
  const stylistDown = stylist.status === 'failed';
  const dislikedNow = useMemo(() => new Set(votes.filter(entry => entry.vote === 'dislike').map(entry => entry.exact)), [votes]);
  const piecesOf = (other: GeneratedLook) => (swapped[other.id] || other.itemIds).map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[];
  const exactOf = (other: GeneratedLook) => lookExact(piecesOf(other));

  // The look of the day: the best of these same ideas for this occasion and today's weather (never below 60%), with the
  // same saved form and the same teaching as the ideas.
  const heroPrecipitation: Precipitation = precipitation;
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
  const daily = useDailyLook({ items, gender, beautyAdvice, favoriteItemIds, dismissed: dismissedAtStart, login, event, style, temperature, t,
    precipitation, wind: manualTemperature === null ? live?.wind ?? null : null,
    weatherSettled: Boolean((live && !weatherLoading) || weatherError || manualTemperature !== null), about: dailyAbout,
    onTryOn: heroIds => tryOn(heroIds.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[]), taste, votes, onVote: onVote || (() => {}), onSkip: skipDaily });
  const heroExact = daily.selection ? lookExact(daily.selection) : '';
  // Kept stable between renders: the line-up redraws its exits only when they change. The look of the day is the best of
  // these ideas and has its own window: the line-up shows the others, or it too when it is the only one.
  const visible = useMemo(() => thinking ? [] : looks.filter(look => !hidden.includes(look.id) && !dislikedNow.has(exactOf(look))), [thinking, looks, hidden, dislikedNow, swapped, items]);
  const ideas = useMemo(() => {
    const others = visible.filter(look => !heroExact || exactOf(look) !== heroExact);
    return others.length ? others : visible;
  }, [visible, heroExact, swapped, items]);

  // --- The line-up: the ideas for the chosen occasion, the light still searching, the place after. The look of the day
  // has its own small window above it. ---
  const dailyReady = daily.state === 'ready' && daily.selection && daily.info;
  const lookCount = ideas.length;
  const searching = thinking;
  // The looks put aside here that are still among this occasion's ideas.
  const hiddenHere = looks.filter(look => hidden.includes(look.id)).length;
  const endKind: 'gaps' | 'hidden' | null = !items.length ? null : gaps.length ? 'gaps' : hiddenHere ? 'hidden' : null;
  const exits: LineupExit[] = useMemo(() => {
    const out: LineupExit[] = [];
    let n = 0;
    if (thinking) out.push({ key: SEARCH, kind: 'search', number: 1, label: t(event), note: t('Стилист подбирает образы для «{event}»…', { event: t(event).toLocaleLowerCase() }) });
    else ideas.forEach((idea, at) => {
      const { selection, title, asComposed } = lookOf(idea, swapped[idea.id] || idea.itemIds, at, items, t);
      out.push({ key: idea.id, kind: 'look', number: ++n, label: leadLabel(selection, t) || t(event), items: selection, name: title, named: namedOf(idea, selection, asComposed, t) });
    });
    if (endKind && !searching && n > 0) out.push({ key: END, kind: 'end', number: n + 1, label: t(endKind === 'gaps' ? 'Не хватает' : 'Отложенные') });
    return out;
  }, [thinking, ideas, swapped, items, t, event, endKind, searching]);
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
  // «Следующий»: the next idea comes into the light, nothing is hidden; after the last, the first again.
  const showNext = () => {
    const stops = exits.filter(exit => exit.kind !== 'search');
    if (stops.length < 2) return;
    const at = stops.findIndex(exit => exit.key === focused?.key);
    setFocusKey(stops[(at + 1) % stops.length].key);
  };
  const openExit = (key: string, item?: WardrobeItem) => {
    if (key === SEARCH || key === END) return;
    if (key === DAILY && !dailyReady) return;
    setExpanded(false);
    // A piece tapped in the figure: the card opens on it, ready to be swapped (the look of the day keeps its pieces).
    setReplaceId(item && key !== DAILY && item.id !== anchor?.id ? item.id : null);
    setOpenId(key);
  };

  const why = about ? (look?.source === 'stylist' && look.why ? look.why : about.tips[0]) || '' : '';
  const otherTips = about ? about.tips.filter(tip => tip !== why) : [];
  const selectedForSwap = !cardDaily ? about?.selection.find(item => item.id === replaceId) : undefined;
  // What could replace a piece: of its section, and never making a second piece of the anchor's kind (or two T-shirts).
  const alternatives = selectedForSwap && about ? items.filter(item => item.section === selectedForSwap.section && !ids.includes(item.id) && onePiece(item) === onePiece(selectedForSwap)
    && lookHoldsTogether(about.selection.map(piece => piece.id === selectedForSwap.id ? item : piece), anchor && about.selection.some(piece => piece.id === anchor.id) ? anchor.id : undefined)) : [];

  // --- What the screen says. ---
  const degrees = temperature === null ? '' : formatDegrees(temperature);
  const sky = precipitationChoice === 'rain' ? t('дождь') : precipitationChoice === 'snow' ? t('снег') : precipitationChoice === 'none' ? t('без осадков')
    : manualTemperature === null && live ? t(describeWeatherCode(live.code)) : '';
  // «+7°, пасмурно» when the weather is known; else a plain way to let the app see it.
  const weatherLine = degrees ? (sky ? `${degrees}, ${sky}` : degrees) : '';
  const enableWeather = () => {
    if (weatherError === 'permission') { void Linking.openSettings().catch(() => {}); return; }
    void reload();
  };
  const openTuning = () => { Keyboard.dismiss(); setTuning(true); };
  const lookExits = exits.filter(exit => exit.kind === 'look');
  const focusedLook = focused?.kind === 'look' ? lookExits.indexOf(focused) + 1 : 0;
  // Under the stage, in plain words: where we are in today's looks.
  // The occasion named in the caption: the ideas are for it.
  const caption = !focused ? ''
    : focused.kind === 'search' ? t('Подбираем образы…')
    : focused.kind === 'end' ? t(endKind === 'gaps' ? 'Не хватает вещей' : 'Скрытые образы')
    : `${anchor ? t('Вокруг: {name}', { name: anchor.name }) : t(event)} · ${t('{n} из {count}', { n: focusedLook, count: lookExits.length })}`;
  const focusedLine = !focused ? ''
    : focused.kind === 'search' ? focused.note
    : focused.kind === 'end' ? (endKind === 'gaps' ? t('Для точного подбора под «{event}» не хватает: {items}.', { event: t(event).toLocaleLowerCase(), items: gaps.slice(0, 4).join(', ') })
      : t('Скрыто образов: {n}. Их можно вернуть.', { n: hiddenHere }))
    : focused.key === DAILY && daily.info ? stylistLine(daily.info.title, !live && daily.settled ? t('Погоду пока не вижу, так что образ на любой день') : focusedAbout?.tips[0] || '')
    : focusedAbout ? stylistLine(focusedAbout.title, (focusedIdea?.source === 'stylist' && focusedIdea.why ? focusedIdea.why : focusedAbout.tips[0]) || '') : '';
  const lineTitle = focused?.kind === 'look' ? focused.name : '';
  const emptyWardrobe = !items.length;
  const nothing = !emptyWardrobe && !lookCount && !searching;
  // Why the stage is empty, honestly: clothes missing (a top, a bottom), every look put aside, or nothing fit for today.
  const canDress = wardrobeCanDress(items);
  const allHidden = hidden.length > 0 && looks.some(look => hidden.includes(look.id));
  // What one piece would give an idea at all here (only asked when the stage is empty: it scores the ideas piece by piece).
  const fix = useMemo(() => nothing && canDress && !allHidden ? closestFix(items, { style, event, temperature, precipitation }, MIN_IDEA_PERCENT, gender, t)
    || wardrobeFix(items, { style, event, temperature, precipitation }, t) : null, [nothing, canDress, allHidden, items, style, event, temperature, precipitation, gender, t]);
  const occasionWord = t(event).toLocaleLowerCase();
  const styleName = (value: string) => lang === 'ru' ? RU_STYLE_NAMES[value] ?? value : t(value);

  return <View style={styles.screen}>
    {/* One calm title, the weather in plain words under it (or the way to turn it on); the settings at the right. */}
    <View style={[styles.head, { paddingRight: helpRoom }]}>
      <View style={styles.headText}>
        <Text accessibilityRole="header" allowFontScaling={false} style={[display(800, ideasTitle), styles.title, (narrow || helpRoom > 0) && styles.titleNarrow, { color: c.ink }]}
          numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{ideasTitle}</Text>
        {weatherLine ? (
          <AppPressable accessibilityRole="button" accessibilityLabel={`${t('Погода и стиль')}: ${weatherLine}`} hitSlop={10} onPress={openTuning} style={styles.subPress}>
            <Text style={[font('regular'), styles.sub, { color: c.soft }]} numberOfLines={1}>{weatherLine}</Text>
          </AppPressable>
        ) : weatherLoading ? (
          <Text style={[font('regular'), styles.sub, { color: c.soft }]} numberOfLines={1}>{t('Определяем погоду…')}</Text>
        ) : (
          <AppPressable accessibilityRole="button" hitSlop={10} onPress={enableWeather} style={styles.subPress}>
            <Text style={[font('medium'), styles.sub, styles.link, { color: c.ink }]} numberOfLines={1}>{t('Включить погоду')}</Text>
          </AppPressable>
        )}
      </View>
      {!emptyWardrobe ? <SquareButton icon={SlidersHorizontal} size={44} label={t('Погода и стиль')} onPress={openTuning} /> : null}
    </View>

    {emptyWardrobe ? (
      <View style={styles.emptyWrap}>
        <EmptyLight />
        <StageEmpty title={t('Добавь вещи в гардероб, чтобы подобрать сочетания.')} actionLabel={t('К гардеробу')} onAction={onWardrobe} />
      </View>
    ) : <>
      {/* The occasions: plain words, the chosen one with the red dot; the piece the looks are built around first. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.occasions} contentContainerStyle={styles.occasionRow} keyboardShouldPersistTaps="handled">
        {anchor ? <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={`${t('Образы вокруг «{name}»', { name: anchor.name })}. ${t('Без привязки к вещи')}`}
          hitSlop={10} onPress={() => { setAnchorId('any'); fresh(); }} style={[styles.anchor, { borderColor: c.edge }]}>
          <Text style={[font('medium'), styles.word, { color: c.ink }]} numberOfLines={1}>{t('Вокруг: {name}', { name: anchor.name })}</Text>
          <X size={14} strokeWidth={1.8} color={c.ink} />
        </AppPressable> : null}
        {EVENTS.map(value => {
          const on = event === value;
          return <AppPressable key={value} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={t(value)} hitSlop={10}
            onPress={() => { setEvent(value); fresh(); }} style={styles.wordPress}>
            {on ? <View style={[styles.wordDot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
            <Text style={[font(on ? 'medium' : 'regular'), styles.word, { color: on ? c.ink : c.soft }]}>{t(value)}</Text>
          </AppPressable>;
        })}
      </ScrollView>

      {/* The look of the day, in a small window: its card opens from here. */}
      {/* The stylist could not answer: the ideas below are the app's own, said in one quiet line, with a way to ask again. */}
      {stylistDown ? (
        <View style={styles.note}>
          <Text style={[font('regular'), styles.noteText, { color: c.soft }]}>
            {`${t('Стилист сейчас недоступен — это подбор по правилам')}  `}
            <Text accessibilityRole="button" suppressHighlighting onPress={stylist.retry} style={[font('medium'), styles.link, { color: c.ink }]}>{t('Повторить')}</Text>
          </Text>
        </View>
      ) : null}
      {daily.state === 'ready' || daily.state === 'waiting' ? (
        <View style={styles.daily}>
          <DailyCard items={dailyReady ? daily.selection! : null} title={daily.info?.title || ''} waiting={!dailyReady}
            onOpen={() => openExit(DAILY)} onTryOn={() => daily.tryOn()} />
        </View>
      ) : (daily.state === 'miss' || daily.state === 'exhausted') && !nothing ? (
        // (With no idea at all the stage below says why itself: one reason on the screen, not two.)
        <View style={styles.daily}>
          {/* No look fits well enough today: why, in one line, and the closest fix. */}
          <DailyCard items={null} title="" onOpen={() => {}} onTryOn={() => {}}
            miss={daily.state === 'miss' ? { label: t('Сегодня без образа дня'), line: daily.fix, actionLabel: daily.fixAdds ? t('Добавить') : undefined, onAction: onWardrobe }
              : { label: t('Образ дня'), line: t('Все образы дня скрыты'), actionLabel: t('Вернуть'), onAction: daily.restore }} />
        </View>
      ) : null}
      {nothing ? (
        <View style={styles.emptyWrap}>
          <EmptyLight />
          {!canDress ? <StageEmpty title={t('Чтобы собрать образ, добавь верх и низ — или платье.')} actionLabel={t('К гардеробу')} onAction={onWardrobe} />
            : allHidden ? <StageEmpty title={t('Все варианты просмотрены')} hint={t('Все образы для повода «{event}» скрыты.', { event: occasionWord })}
              actionLabel={t('Вернуть скрытые')} onAction={() => { setHidden([]); setOpenId(null); setFocusKey(null); }} />
            : <StageEmpty title={t('Для повода «{event}» сегодня ничего не подходит', { event: occasionWord })} hint={fix || t('Выбери другой повод или стиль')}
              actionLabel={fix ? t('К гардеробу') : t('Погода и стиль')} onAction={fix ? onWardrobe : openTuning} />}
        </View>
      ) : <>
        <LineUp exits={exits} index={focusIndex} caption={caption} paused={tuning || cardOpen}
          onFocus={key => setFocusKey(key)} onOpen={openExit} />

        {/* The stylist's line, two lines at most: the look's name, why it works. Tapping it opens the whole card. */}
        <AppPressable accessibilityRole={focused?.kind === 'look' ? 'button' : 'text'} disabled={focused?.kind !== 'look'} feedback={false}
          accessibilityHint={focused?.kind === 'look' ? t('Почему сочетается') : undefined} onPress={() => focused && openExit(focused.key)} style={styles.line}>
          <Text style={[font('regular'), styles.lineText, { color: c.soft }]} numberOfLines={2}>
            {lineTitle && focusedLine.startsWith(lineTitle) ? <><Text style={[font('semibold'), { color: c.ink }]}>{focusedLine.slice(0, lineTitle.length + 1)}</Text>{focusedLine.slice(lineTitle.length + 1)}</> : focusedLine}
          </Text>
        </AppPressable>

        {/* Try it on, keep it, or another one; at the end, what the wardrobe needs. */}
        <View style={styles.actions}>
          {focused?.kind === 'look' && focusedSave ? (
            <LookActionRow look={focusedSave} onAdded={saveFocused} skipLabel={exits.length > 1 ? t('Следующий') : undefined} skipHint={t('Показать следующий образ')} onSkip={showNext}>
              <StageButton label={t('Примерить')} onPress={tryFocused} compact={narrow} />
            </LookActionRow>
          ) : focused?.kind === 'end' ? (
            <View style={styles.endActions}>
              {endKind === 'gaps' ? <StageButton label={t('Добавить вещи')} onPress={onWardrobe} style={styles.grow} compact={narrow} /> : null}
              {hiddenHere ? <StageButton variant={endKind === 'gaps' ? 'secondary' : 'primary'} label={t('Вернуть скрытые')} compact={narrow}
                onPress={() => { setHidden([]); setOpenId(null); setFocusKey(null); }} style={styles.grow} /> : null}
            </View>
          ) : <View style={styles.actionsPlaceholder} />}
        </View>
      </>}
    </>}

    {/* Weather, precipitation, the style and the piece to build around, from the settings button. */}
    <StudioSheet visible={tuning} title={t('Погода и стиль')} onClose={() => { Keyboard.dismiss(); setTuning(false); }}>
      <View style={styles.group}>
        <Heading>{t('Погода рядом с тобой')}</Heading>
        <View style={styles.liveRow}>
          <MapPin size={16} strokeWidth={1.6} color={c.soft} style={{ marginTop: 3 }} />
          <Text style={[font('regular'), styles.body, { color: c.ink, flex: 1 }]}>{liveText}</Text>
          {weatherError === 'permission' ? <StageButton variant="secondary" size="sm" label={t('Открыть настройки')} onPress={() => { void Linking.openSettings().catch(() => {}); }} />
            : !weatherLoading ? <StageButton variant="secondary" size="sm" label={t('Обновить')} accessibilityLabel={t('Обновить погоду')} onPress={() => { void reload(); }} /> : null}
        </View>
      </View>
      <View style={styles.group}>
        <Heading>{t('Температура')}</Heading>
        <View style={styles.controlRow}>
          <View style={[styles.field, { borderColor: c.edge }]}>
            <TextInput value={weather} onChangeText={value => { setWeather(value); setHidden([]); setOpenId(null); }}
              accessibilityLabel={t('Температура')} placeholder={live ? String(Math.round(live.temperature)) : '—'} placeholderTextColor={c.faint} keyboardType="numbers-and-punctuation" returnKeyType="done" onSubmitEditing={Keyboard.dismiss} maxLength={5}
              style={[font('semibold'), styles.fieldInput, { color: c.ink }]} />
            <Text style={[font('regular'), styles.unit, { color: c.soft }]}>°C</Text>
          </View>
          <Text style={[font('regular'), styles.muted, { color: c.soft, flex: 1, alignSelf: 'center' }]}>{weather.trim() ? t('Своя температура вместо текущей')
            : live ? t('По погоде рядом сейчас {temp}. Можно ввести свою.', { temp: formatDegrees(Math.round(live.temperature)) }) : t('Введи температуру, и образы учтут погоду')}</Text>
        </View>
        {weather.trim() && temperature === null ? <View style={styles.errorRow}><View style={[styles.errorDot, { backgroundColor: c.tally }]} />
          <Text style={[font('regular'), styles.muted, { color: c.ink }]}>{t('Температура от −60 до +60 °C')}</Text></View> : null}
      </View>
      <View style={styles.group}>
        <Heading>{t('Осадки')}</Heading>
        <Words value={precipitationChoice} onChange={value => { setPrecipitationChoice(value as PrecipitationChoice); fresh(); }}
          options={[['auto', live ? t('По погоде: {value}', { value: t(live.precipitation === 'rain' ? 'дождь' : live.precipitation === 'snow' ? 'снег' : 'без осадков') }) : t('По погоде')],
            ['none', t('Без осадков')], ['rain', t('Дождь')], ['snow', t('Снег')]]} />
      </View>
      <View style={styles.group}>
        <Heading>{t('Стиль')}</Heading>
        <Words value={style} onChange={value => { setStyle(value); fresh(); }} options={STYLES.map(value => [value, styleName(value)])} />
      </View>
      <View style={styles.group}>
        <Heading>{t('Вокруг какой вещи')}</Heading>
        <OptionPicker options={['any', ...items.map(item => item.id)]} value={anchor?.id || 'any'} labels={Object.fromEntries([['any', t('Без привязки к вещи')], ...items.map(item => [item.id, item.name])])}
          onChange={value => { setAnchorId(value); fresh(); }} label={t('Основа образа')} />
      </View>
      {/* Every choice applies at once; the button says so and closes the sheet. */}
      <StageButton label={t('Применить')} onPress={() => { Keyboard.dismiss(); setTuning(false); }} style={styles.apply} />
    </StudioSheet>

    {/* The card of a look, opened from the stage or the look of the day's window: the figure large on the stage, its
        name, the stylist's why, Примерить / ♡ / Другой; then its pieces in one row of squares (tap one to swap it), how
        well it fits in one line, and the rest of the advice folded under «Советы». */}
    <StudioSheet visible={cardOpen} title={cardDaily ? t('Образ дня') : look ? t(look.event || event) : ''} onClose={close}>
      {look && about && toSave ? <>
        <CardBoard items={about.selection} height={cardFigure} named={namedOf(look, about.selection, (cardDaily ? look.itemIds : ids).join(',') === look.itemIds.join(','), t)}
          onPiece={cardDaily ? undefined : item => { if (item.id !== anchor?.id) setReplaceId(current => current === item.id ? null : item.id); }} />
        <View style={styles.cardHead}>
          <Text accessibilityRole="header" style={[font('semibold'), styles.cardTitle, { color: c.ink }]} {...fitLines(about.title, 2)}>{about.title}</Text>
          {why ? <Text style={[font('regular'), styles.cardWhy, { color: c.soft }]} numberOfLines={expanded ? undefined : 3}>{why}</Text> : null}
        </View>
        <LookActionRow look={toSave} onAdded={saved}>
          <StageButton label={t('Примерить')} onPress={tryOnIdea} />
        </LookActionRow>
        {/* Hides this look for good (it sinks in the ideas from now on); «Следующий» on the stage only moves on. */}
        <AppPressable haptics="selection" accessibilityRole="button" accessibilityHint={t('Этот образ больше не будет в идеях')} hitSlop={12} onPress={hide} style={styles.never}>
          <Text style={[font('medium'), styles.neverText, styles.link, { color: c.soft }]}>{t('Не предлагать')}</Text>
        </AppPressable>
        {/* The pieces; tapping one offers what could replace it (the anchor piece, and the look of the day, stay as they are). */}
        <View style={styles.section}>
          <Heading>{t('Вещи в образе')}</Heading>
          <SheetStrip showsHorizontalScrollIndicator={false} style={styles.stripBleed} contentContainerStyle={styles.pieces}>
            {about.selection.map(item => {
              const swappable = !cardDaily && item.id !== anchor?.id;
              const on = replaceId === item.id;
              return <AppPressable key={item.id} haptics="selection" disabled={!swappable} accessibilityRole="button" accessibilityLabel={swappable ? t('Заменить {name}', { name: item.name }) : item.name}
                accessibilityState={{ selected: on }} onPress={() => setReplaceId(on ? null : item.id)} style={styles.piece}>
                <Tile item={item} selected={on} />
                <Text style={[font(on ? 'medium' : 'regular'), styles.pieceName, { color: on ? c.ink : c.soft }]} numberOfLines={2}>{item.name}</Text>
              </AppPressable>;
            })}
          </SheetStrip>
          {!cardDaily && !selectedForSwap && about.selection.some(item => item.id !== anchor?.id) ? <Text style={[font('regular'), styles.muted, { color: c.soft }]}>{t('Нажми на вещь, чтобы заменить её.')}</Text> : null}
        </View>
        {selectedForSwap ? <View style={styles.section}>
          <Heading>{t('Вместо «{name}»', { name: selectedForSwap.name })}</Heading>
          {alternatives.length ? <SheetStrip showsHorizontalScrollIndicator={false} style={styles.stripBleed} contentContainerStyle={styles.pieces}>
            {alternatives.map(item => <AppPressable key={item.id} haptics="selection" accessibilityRole="button" accessibilityLabel={t('Выбрать замену') + `: ${item.name}`}
              onPress={() => replace(selectedForSwap.id, item.id)} style={styles.piece}>
              <Tile item={item} />
              <Text style={[font('regular'), styles.pieceName, { color: c.soft }]} numberOfLines={2}>{item.name}</Text>
            </AppPressable>)}
          </SheetStrip> : <Text style={[font('regular'), styles.muted, { color: c.soft }]}>{t('Других вещей в этой категории нет.')}</Text>}
        </View> : null}
        {/* How well it fits, in one calm line; a warning, if any, in words with the red dot. */}
        <View style={[styles.matchRow, { borderTopColor: c.line }]}>
          <Text style={[font('regular'), styles.body, { color: c.soft }]} numberOfLines={2}>
            <Text style={[font('semibold'), { color: c.ink }]}>{`${about.match.percent}%`}</Text>
            {`  ${t(VERDICT_TEXT[about.match.verdict])}${about.palette.length ? ` · ${about.palette.slice(0, 3).map(color => t(color).toLocaleLowerCase()).join(', ')}` : ''}`}
          </Text>
          {about.match.problems.slice(0, 1).map(warning => <View key={warning} style={styles.warning}>
            <View style={[styles.errorDot, { backgroundColor: c.tally }]} />
            <Text style={[font('regular'), styles.body, { color: c.ink }]}>{warning}</Text>
          </View>)}
          {about.match.notices.map(notice => <Text key={notice} style={[font('regular'), styles.muted, { color: c.soft }]}>{notice}</Text>)}
        </View>
        {/* «Советы», folded: the checks one by one, swaps worth making, the stylist's other tips, makeup and hair. */}
        <AppPressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={[styles.details, { borderTopColor: c.line }]}>
          <Text style={[font('semibold'), styles.heading, { color: c.ink, flex: 1 }]}>{t('Советы')}</Text>
          {expanded ? <ChevronUp size={18} color={c.ink} /> : <ChevronDown size={18} color={c.ink} />}
        </AppPressable>
        {expanded ? <View style={styles.tips}>
          <MatchSummary percent={about.match.percent} criteria={about.match.criteria} detailed />
          {about.match.problems.slice(1).map(warning => <View key={warning} style={styles.warning}>
            <View style={[styles.errorDot, { backgroundColor: c.tally }]} />
            <Text style={[font('regular'), styles.body, { color: c.ink }]}>{warning}</Text>
          </View>)}
          {otherTips.map(text => <Text key={text} style={[font('regular'), styles.body, { color: c.ink }]}>{text}</Text>)}
          {!cardDaily && about.swaps.length ? <View>{about.swaps.map((swap, n) => <AppPressable key={swap.from.id} accessibilityRole="button" onPress={() => replace(swap.from.id, swap.to.id)}
            style={[styles.swap, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
            <ArrowRightLeft size={18} strokeWidth={1.6} color={c.ink} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[font('semibold'), styles.swapName, { color: c.ink }]}>{t('Вместо «{name}»', { name: swap.from.name })}: {swap.to.name}</Text>
              <Text style={[font('regular'), styles.muted, { color: c.soft }]}>{swap.reason}</Text>
            </View>
          </AppPressable>)}</View> : null}
          {beautyAdvice && (look.makeup || look.hair) ? <Text style={[font('regular'), styles.body, { color: c.ink }]}>{[look.makeup, look.hair].filter(Boolean).map(text => t(text)).join('\n')}</Text> : null}
        </View> : null}
      </> : null}
    </StudioSheet>
  </View>;
}

/** An empty stage: no cone onto a floor line, only the empty spot's own pool. */
function EmptyLight() {
  useStageScene({ light: 'none' });
  return null;
}

/** A section's heading inside a sheet: plain Golos, sentence case. */
function Heading({ children }: { children: string }) {
  const c = useStageColors();
  return <Text accessibilityRole="header" style={[font('semibold'), styles.heading, { color: c.ink }]}>{children}</Text>;
}

/** The look's board at the top of its card, large: a tapped cell offers what could replace that piece. */
function CardBoard({ items, height, named, onPiece }: { items: WardrobeItem[]; height: number; named?: string | null; onPiece?: (item: WardrobeItem) => void }) {
  const [width, setWidth] = useState(0);
  return (
    <View style={[styles.cardStage, { height }]} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width ? <Board items={items} width={width} height={height} named={named} onPiece={onPiece} /> : null}
    </View>
  );
}


/** A piece's tile in the card: a square, the garment whole on the raised ground (a photograph as a print), its frame red when chosen. */
function Tile({ item, selected }: { item: WardrobeItem; selected?: boolean }) {
  const c = useStageColors();
  return (
    <View style={[styles.tile, { backgroundColor: c.raised, borderColor: selected ? c.tally : c.line }]}>
      <GarmentImage item={item} print printRadius={1} style={styles.tileImage} />
    </View>
  );
}

/** A choice among a few: a row of plain words, the chosen one with the red dot (no chips). */
function Words({ value, options, onChange }: { value: string; options: string[][]; onChange: (value: string) => void }) {
  const c = useStageColors();
  return (
    <View style={styles.words}>
      {options.map(([key, label]) => {
        const on = key === value;
        return <AppPressable key={key} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label}
          onPress={() => onChange(key)} style={styles.wordChoice}>
          {on ? <View style={[styles.wordDot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
          <Text style={[font(on ? 'medium' : 'regular'), styles.word, { color: on ? c.ink : c.soft }]} {...fitLines(label, 2)}>{label}</Text>
        </AppPressable>;
      })}
    </View>
  );
}


const styles = StyleSheet.create({
  // 20 pt gutters: the shell gives 16, the screen 4 more (the stage still runs edge to edge).
  screen: { flex: 1, marginHorizontal: 4 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 2 },
  headText: { flex: 1, minWidth: 0 },
  title: { fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  titleNarrow: { fontSize: 26, lineHeight: 32 },
  subPress: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 24, justifyContent: 'center' },
  sub: { fontSize: 15, lineHeight: 21 },
  link: { textDecorationLine: 'underline' },
  occasions: { flexGrow: 0, marginHorizontal: -20, marginTop: 14 },
  occasionRow: { gap: 20, paddingHorizontal: 20, alignItems: 'center', minHeight: 36 },
  daily: { marginTop: 10 },
  anchor: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 2, paddingHorizontal: 10, height: 32, maxWidth: 240 },
  wordPress: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  wordDot: { width: 5, height: 5, borderRadius: 2.5, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  word: { flexShrink: 1, fontSize: 15, lineHeight: 20 },
  // Two lines, always the same height: the stage above never moves when the next look's line is shorter.
  line: { height: 2 * 21 + 6, justifyContent: 'center', marginTop: 4 },
  lineText: { fontSize: 15, lineHeight: 21 },
  actions: { marginTop: 12, marginBottom: 8 },
  actionsPlaceholder: { height: 52 },
  endActions: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
  emptyWrap: { flex: 1, justifyContent: 'center' },
  note: { marginTop: 8 },
  noteText: { fontSize: 13, lineHeight: 18, flexShrink: 1 },
  never: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', marginTop: -6 },
  neverText: { fontSize: 14, lineHeight: 20 },
  apply: { marginTop: 8 },
  group: { gap: 10 },
  section: { gap: 10, marginTop: 6 },
  heading: { fontSize: 16, lineHeight: 21 },
  body: { fontSize: 15, lineHeight: 22, flexShrink: 1 },
  muted: { fontSize: 14, lineHeight: 19 },
  linkText: { fontSize: 15, lineHeight: 20 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  controlRow: { flexDirection: 'row', gap: 12 },
  field: { width: 112, height: 48, borderRadius: 2, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14 },
  fieldInput: { flex: 1, minWidth: 0, fontSize: 20, fontVariant: ['lining-nums'] },
  unit: { fontSize: 15 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  errorDot: { width: 6, height: 6, borderRadius: 3, marginTop: 1 },
  words: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 2 },
  wordChoice: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, maxWidth: '100%' },
  warning: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  swap: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  swapName: { fontSize: 17, lineHeight: 22 },
  details: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth },
  cardStage: { overflow: 'hidden' },
  cardHead: { gap: 8, marginTop: 4 },
  cardTitle: { fontSize: 22, lineHeight: 28, letterSpacing: -0.3, flexShrink: 1 },
  cardWhy: { fontSize: 15, lineHeight: 22, flexShrink: 1 },
  matchRow: { gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, marginTop: 4 },
  tips: { gap: 14 },
  stripBleed: { marginHorizontal: -20, flexGrow: 0 },
  pieces: { gap: 12, paddingHorizontal: 20 },
  piece: { width: 88, gap: 8 },
  tile: { width: 88, height: 88, borderRadius: 2, borderWidth: 1, overflow: 'hidden' },
  tileImage: { position: 'absolute', left: 8, top: 8, width: 70, height: 70 },
  pieceName: { fontSize: 13, lineHeight: 17, flexShrink: 1 }
});
