import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RADIUS, TYPE } from '../../constants/theme';
import { ChoiceRow } from '../kit/ChoiceRow';
import { display, fitLines, font } from '../kit/text';
import { SHEET_CLOSE_MS, useReducedMotion } from '../kit/motion';
import { Scrubber } from '../kit/Scrubber';
import { Spot } from '../kit/Spot';
import { Button } from '../kit/Button';
import { IconButton } from '../kit/IconButton';
import { ScreenTitle } from '../kit/ScreenTitle';
import { usePalette } from '../kit/palette';
import { Animated, Easing, Image, PanResponder, Platform, ScrollView, StyleSheet, Text, View, ViewStyle, useWindowDimensions } from 'react-native';
import { Check, LayoutGrid, Plus, Trash2 } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useLanguage, useT } from '../../constants/i18n';
import { selectionHaptic } from '../../services/haptics';
import { AppPressable } from '../AppPressable';
import { usePieceAspect, SHAPE_WAIT_MS } from '../studio/Garment';
import { centreTick, ECHO_DISCARD_MS, echoCounts, nearestPlace, neighbourIndex, rubberBand, snapTarget } from '../studio/railMotion';
import { canTryOn } from '../onboarding/firstLookLogic';
import { categoryWords, collectionBands, collectionBounds, collectionGeometry, collectionKeyframes, collectionOrder, collectionWindow, factsLine, GUTTER, sectionRuns } from './collection';
import { plural } from '../../domain/plural';
import { AllItemsSheet } from './AllItemsSheet';
import { useHelpRoom } from '../beta/HelpPill';
import { ReadyMade } from '../start/ReadyMade';
import { useStart } from '../start/StartContext';
import { useAppDialog } from '../AppDialog';
import { isSample, samplesDone } from '../../domain/samples';

const NATIVE = Platform.OS !== 'web';
const TICK_GAP_MS = 40;
/** On the web `hidden` is still a scroll container: a click on a garment half off the stage would scroll the stage. */
const WEB_CLIP = Platform.OS === 'web' ? ({ overflow: 'clip' } as unknown as ViewStyle) : null;
/** A tap band is not a focus stop (the stage is): no focus ring around it on the web. */
const NO_RING = Platform.OS === 'web' ? ({ outlineWidth: 0, outlineStyle: 'none' } as unknown as ViewStyle) : null;
/** The empty place after the last garment, where a new one goes. */
const ADD_ID = '__add__';
type Entry = WardrobeItem | { id: typeof ADD_ID };
const isAdd = (entry?: Entry): entry is { id: typeof ADD_ID } => entry?.id === ADD_ID;
const ADD_ENTRY: Entry = { id: ADD_ID };

type Geometry = ReturnType<typeof collectionGeometry>;

/**
 * One place on the stage: a garment in the light (a cut-out with its reflection or contact shadow, a photograph as a
 * framed print), or the empty spot after the last one. All of its motion is an interpolation of the stage's position on
 * the native side: it slides one pitch a place, the neighbours dimmed and a little smaller at the edges.
 */
const Place = memo(function Place({ at, entry, geometry, position, dim, reduced, depth, focused, addLabel, chosen }: {
  at: number; entry?: Entry; geometry: Geometry; position: Animated.Value; dim: number; reduced: boolean; depth: number;
  /** In the choice for a try-on («Примерить N вещи»): a small check at the garment's shoulder. */
  chosen?: boolean;
  /** In the light: only this one is mirrored in the floor (the neighbours draw no reflection). */
  focused: boolean;
  /** The words of the add place after the last garment («＋ Добавить вещь»); none for an empty wardrobe's bare spot. */
  addLabel?: string;
}) {
  const c = usePalette();
  const item = entry && !isAdd(entry) ? entry : undefined;
  const aspect = usePieceAspect(item);
  // A piece whose shape is not known yet waits out of sight rather than standing square and then jumping.
  const pending = Boolean(item?.imageUri && aspect === undefined);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setWaited(true), SHAPE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [pending]);
  const motion = useMemo(() => {
    const frames = collectionKeyframes(at, geometry.pitch, dim, reduced);
    return {
      translateX: position.interpolate({ ...frames.translateX, extrapolate: 'clamp' }),
      opacity: position.interpolate({ ...frames.opacity, extrapolate: 'clamp' }),
      scale: frames.scale ? position.interpolate({ ...frames.scale, extrapolate: 'clamp' }) : null
    };
  }, [at, geometry.pitch, dim, reduced, position]);
  const { subjectWidth, subjectHeight, subjectLeft, subjectTop, height } = geometry;
  // Scaled about the floor line: the garment stays standing on it.
  const pivot = subjectHeight / 2;
  const transform = motion.scale
    ? [{ translateX: motion.translateX }, { translateY: pivot }, { scale: motion.scale }, { translateY: -pivot }]
    : [{ translateX: motion.translateX }];
  return (
    <View pointerEvents="none" style={[styles.plane, WEB_CLIP, { zIndex: depth, height }]}>
      <Animated.View style={{ position: 'absolute', left: subjectLeft, top: subjectTop, width: subjectWidth, height: subjectHeight,
        opacity: pending && !waited ? 0 : motion.opacity, transform }}>
        <Spot uri={item?.imageUri} aspect={aspect ?? null} width={subjectWidth} height={subjectHeight} />
        {chosen ? <View style={[styles.check, { backgroundColor: c.primary }]}><Check size={15} strokeWidth={2.4} color={c.onPrimary} /></View> : null}
        {!item && addLabel ? (
          <View style={[styles.addPlace, { backgroundColor: c.fill }]}>
            <Plus size={30} strokeWidth={1.75} color={c.ink} />
            {/* On a small phone the place is too narrow for the words: the button under the stage says them. */}
            {subjectWidth >= 180 ? <Text style={[font('medium'), styles.addText, { color: c.ink }]} numberOfLines={2}>{addLabel}</Text> : null}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
});

/** How much of a garment beside the one in the middle still shows. */
const NEIGHBOUR = 0.3;

type Props = {
  items: WardrobeItem[];
  sections: string[];
  onOpen: (item: WardrobeItem) => void;
  onAdd: () => void;
  onTryOn: (item: WardrobeItem) => void;
  onStyleWith?: (item: WardrobeItem) => void;
  addDisabled?: boolean;
  /** A piece just added (the add queue): it comes into the light, as one picked from the line-up does. */
  focusItemId?: string;
  /** Something covers the stage (the piece's card). */
  paused?: boolean;
  /**
   * The choice for one try-on (B): a long press on the garment in the light, or its check in «Все вещи», puts it in; while
   * anything is chosen a tap does too, and the bar «Сбросить» · «Примерить N вещи» stands in place of the buttons.
   */
  chosenIds?: string[];
  onChoose?: (item: WardrobeItem) => void;
  onClearChoice?: () => void;
  /** «Примерить N вещи»: the choice goes to the try-on sheet. */
  onTryOnChoice?: () => void;
  /** Deleting garments, asked first by the screen; `after` runs once they are gone. */
  onDelete: (ids: string[], after?: () => void) => void;
};

/**
 * Гардероб, the collection: the title with how many, «Все вещи» and ＋; the categories as a row of plain words; one
 * garment large in the light (no number behind it any more), the neighbours dimmed at both edges; a
 * horizontal swipe moves along the collection with inertia and snaps (it has ends: after the last garment comes the
 * place «＋ Добавить вещь»). Under it three things: the name, one plain line with «1 из 6», «Примерить» and «С чем
 * носить», and beside the name the bin (asked first). Between the stage and the name, the ruler (the owner's «крутилка»): the current list as thin ticks, a drag or a
 * tap along it brings that garment into the light at once, and the mark follows a swipe live. «Все вещи» opens the grid; ＋ adds.
 *
 * The stage's position is one number in places on the native side; `rail.center` is the whole place nearest to it, moved
 * on only when another garment becomes nearest: that and nothing else re-renders this screen in motion.
 */
export function Collection({ items, sections, onOpen, onAdd, onTryOn, onStyleWith, addDisabled, paused, focusItemId, chosenIds = [], onChoose, onClearChoice, onTryOnChoice, onDelete }: Props) {
  const t = useT();
  const { lang } = useLanguage();
  const c = usePalette();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const start = useStart();
  const [section, setSection] = useState('Все');
  const [rail, setRail] = useState<{ id: string | null; center: number }>({ id: null, center: 0 });
  const [lineupOpen, setLineupOpen] = useState(false);
  const [stage, setStage] = useState<{ width: number; height: number } | null>(null);

  // The collection in show order.
  const collection = useMemo(() => collectionOrder(items, sections), [items, sections]);
  const total = collection.length;
  const empty = total === 0;
  const list = useMemo(() => (section === 'Все' ? collection : collection.filter(item => item.section === section)), [collection, section]);
  const entries = useMemo<Entry[]>(() => [...list, ADD_ENTRY], [list]);
  const count = entries.length;
  const center = rail.center;
  // The focused piece gone from the same list: its neighbour steps in (a garment, while there is one: not the add place).
  const place = useRef({ section, index: 0 });
  const focused = entries.findIndex(entry => entry.id === rail.id);
  const index = focused >= 0 ? focused : place.current.section === section ? neighbourIndex(place.current.index, list.length || count) : 0;
  place.current = { section, index };
  const entry = entries[index];
  const item = entry && !isAdd(entry) ? entry : undefined;
  const focusId = entry?.id ?? null;
  useEffect(() => { if (focusId !== rail.id) setRail(current => ({ ...current, id: focusId })); }, [focusId, rail.id]);
  // The last piece of a section gone: back to the whole collection.
  const present = useMemo(() => new Set(collection.map(one => one.section || '')), [collection]);
  useEffect(() => { if (section !== 'Все' && !present.has(section)) setSection('Все'); }, [present, section]);

  const geometry = useMemo(() => collectionGeometry(stage?.width ?? width, stage?.height ?? 0), [stage, width]);

  const position = useRef(new Animated.Value(0)).current;
  const textFade = useRef(new Animated.Value(1)).current;
  const live = useRef({
    entries, index, center, reduced, pitch: geometry.pitch, onOpen, onAdd, choosing: false, onChoose: onChoose as ((item: WardrobeItem) => void) | undefined,
    now: 0, staleUntil: 0, target: 0, lastTick: 0, lastTickAt: 0,
    drag: null as null | { base: number; grab: number; dx: number; origin: number }
  }).current;
  live.entries = entries;
  live.index = index;
  live.center = center;
  live.reduced = reduced;
  live.pitch = Math.max(1, geometry.pitch);
  live.onOpen = onOpen;
  live.onAdd = onAdd;
  live.choosing = chosenIds.length > 0;
  live.onChoose = onChoose;
  const bounds = () => collectionBounds(live.center, live.index, live.entries.length);

  // Whichever garment is nearest comes into the light, and a garment arriving there ticks.
  const arrive = (value: number) => {
    live.now = value;
    if (!live.entries.length) return;
    const { min, max } = bounds();
    const nearest = nearestPlace(value, min, max);
    if (nearest !== live.center) {
      const nextIndex = Math.max(0, Math.min(live.entries.length - 1, live.index + nearest - live.center));
      live.index = nextIndex;
      live.center = nearest;
      setRail({ id: live.entries[nextIndex].id, center: nearest });
    }
    const tick = centreTick(Math.min(max, Math.max(min, value)), live.lastTick);
    if (tick !== null) {
      live.lastTick = tick;
      const time = Date.now();
      if (time - live.lastTickAt >= TICK_GAP_MS) { live.lastTickAt = time; selectionHaptic(); }
    }
  };
  const discardEchoes = () => { live.staleUntil = Date.now() + ECHO_DISCARD_MS; };
  useEffect(() => {
    const id = position.addListener(({ value }) => {
      if (echoCounts({ dragging: live.drag !== null, now: Date.now(), staleUntil: live.staleUntil })) arrive(value);
    });
    return () => position.removeListener(id);
  }, []);
  // Hand the value to the native side at once, so the very first drag frame is already drawn there.
  useEffect(() => { if (NATIVE) Animated.timing(position, { toValue: 0, duration: 0, useNativeDriver: true }).start(); }, []);

  const runTo = useCallback((target: number, velocity: number) => {
    live.target = target;
    const animation = live.reduced
      ? Animated.timing(position, { toValue: target, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE })
      : Animated.spring(position, { toValue: target, velocity, stiffness: 210, damping: 27, mass: 1, restSpeedThreshold: 0.005, restDisplacementThreshold: 0.001, useNativeDriver: NATIVE });
    animation.start();
  }, []);

  /** Puts list index `to` in the light at once, where the stage is: nothing slides across (the scrubber, the line-up). */
  const jumpTo = useCallback((to: number) => {
    const next = Math.max(0, Math.min(live.entries.length - 1, to));
    discardEchoes();
    position.stopAnimation();
    live.index = next;
    live.now = live.target = live.lastTick = live.center;
    position.setValue(live.center);
    setRail({ id: live.entries[next].id, center: live.center });
  }, []);

  /** Moves by whole places from wherever the stage is already heading: taps and keys pile up, none is lost. */
  const moveBy = useCallback((delta: number) => {
    if (!live.entries.length || !delta) return;
    const { min, max } = bounds();
    const target = Math.min(max, Math.max(min, live.target + delta));
    if (target === live.target) return;
    const direction = Math.sign(delta);
    const from = Math.round(live.now);
    if (Math.abs(target - from) <= 2) { runTo(target, 0); return; }
    // Too far to slide past every garment: start two places short of it, the last stretch is the slide people see.
    const landing = live.index + target - live.center;
    jumpTo(landing - 2 * direction);
    runTo(live.center + 2 * direction, 0);
  }, []);

  const pressPlace = useCallback((d: number) => {
    if (d !== 0) { moveBy(live.center + d - live.target); return; }
    const piece = live.entries[live.index];
    if (!piece) return;
    if (isAdd(piece)) live.onAdd();
    // While a choice is being made, a tap on the garment in the light puts it in or takes it out.
    else if (live.choosing && live.onChoose && canTryOn(piece)) { selectionHaptic(); live.onChoose(piece); }
    else live.onOpen(piece);
  }, []);
  // A long press on the garment in the light starts (or changes) the choice; only what the try-on can dress.
  const holdPlace = useCallback(() => {
    const piece = live.entries[live.index];
    if (!piece || isAdd(piece) || !live.onChoose || !canTryOn(piece)) return;
    selectionHaptic();
    live.onChoose(piece);
  }, []);

  // A new list (a section, a piece added or removed): the stage stops where it is and the focused piece is simply there.
  const settle = () => {
    discardEchoes();
    position.stopAnimation();
    position.setValue(live.center);
    live.now = live.target = live.lastTick = live.center;
  };
  const listKey = useMemo(() => entries.map(one => one.id).join('|'), [entries]);
  useLayoutEffect(settle, [listKey]);
  const bringIn = (id: string) => { setSection('Все'); settle(); setRail(current => ({ ...current, id })); };
  // The first garments of an empty wardrobe: the first of them stands in the light, not the empty place after them.
  const wasEmpty = useRef(empty);
  useLayoutEffect(() => {
    if (wasEmpty.current && !empty) bringIn(collection[0].id);
    wasEmpty.current = empty;
  }, [empty]);
  const broughtIn = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!focusItemId || broughtIn.current === focusItemId || !items.some(one => one.id === focusItemId)) return;
    broughtIn.current = focusItemId;
    bringIn(focusItemId);
  }, [focusItemId, items]);

  const land = (velocityX: number) => {
    const drag = live.drag;
    live.drag = null;
    if (!drag) return;
    discardEchoes();
    const { min, max } = bounds();
    const target = snapTarget({ position: Math.min(max, Math.max(min, live.now)), velocityX, anchor: live.target, origin: drag.origin, min, max });
    runTo(target, Math.max(-14, Math.min(14, -velocityX * 1000 / live.pitch)));
  };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (_, g) => {
      const drag = { base: live.now, grab: g.dx, dx: g.dx, origin: live.now };
      live.drag = drag;
      position.stopAnimation(value => {
        if (live.drag !== drag) return;
        drag.base = value;
        drag.origin = value;
        const { min, max } = bounds();
        const next = rubberBand(value - (drag.dx - drag.grab) / live.pitch, min, max);
        position.setValue(next);
        arrive(next);
      });
    },
    onPanResponderMove: (_, g) => {
      const drag = live.drag;
      if (!drag) return;
      drag.dx = g.dx;
      const { min, max } = bounds();
      const next = rubberBand(drag.base - (g.dx - drag.grab) / live.pitch, min, max);
      position.setValue(next);
      arrive(next);
    },
    onPanResponderRelease: (_, g) => land(g.vx),
    onPanResponderTerminate: (_, g) => land(g.vx)
  })).current;

  // The name changes with the garment, softened rather than cross-faded: fast flicks must not leave it blank.
  useEffect(() => {
    if (reduced) { textFade.setValue(1); return; }
    textFade.setValue(0.35);
    Animated.timing(textFade, { toValue: 1, duration: 200, useNativeDriver: NATIVE }).start();
  }, [focusId, reduced]);

  // Web: the arrows move along the collection, unless someone is typing or a sheet is over it.
  useEffect(() => {
    if (Platform.OS !== 'web' || lineupOpen || paused) return;
    const doc = (globalThis as any).document;
    const target = (globalThis as any).window;
    if (!doc || !target) return;
    const onKey = (event: { key: string; altKey?: boolean; metaKey?: boolean; ctrlKey?: boolean; preventDefault: () => void }) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(doc.activeElement?.tagName || '') || doc.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      moveBy(event.key === 'ArrowRight' ? 1 : -1);
    };
    target.addEventListener('keydown', onKey);
    return () => target.removeEventListener('keydown', onKey);
  }, [lineupOpen, paused]);

  // Garments just beyond the mounted ones, fetched ahead when they come from the network.
  useEffect(() => {
    for (const step of [-3, 3]) {
      const next = entries[index + step];
      const uri = next && !isAdd(next) ? next.imageUri : undefined;
      if (uri && /^https?:/i.test(uri)) Image.prefetch(uri).catch(() => {});
    }
  }, [index, entries]);

  const places = useMemo(() => collectionWindow(center, index, count).map(at => ({ at, entry: entries[index + at - center] })), [center, index, count, entries]);

  // What the screen says about the garment in the light: its name, one plain line, where it is in the list.
  const previous = entries[index - 1];
  const next = entries[index + 1];
  const known = (value?: string) => (value && value !== 'Не определено' && !value.startsWith('#') ? t(value) : '');
  // On a narrow phone the line keeps to one line: what it is and its colour.
  // A garment that came with the app says so, in place of its season.
  const last = item && isSample(item) ? t('Готовая вещь') : known(item?.season);
  const facts = item ? factsLine(width < 360 ? [known(item.category), isSample(item) ? last : known(item.color)] : [known(item.category), known(item.color), last]) : '';
  const title = item ? item.name : empty ? t('Гардероб ждёт первую вещь') : t('Новая вещь');
  const line = item ? facts : empty ? '' : t('Сфотографируй её или выбери фото из галереи.');
  const tryable = item ? canTryOn(item) : false;
  const narrow = width < 360;
  // «Примерить · 2 вещи»; a narrow phone says the count alone, so the label keeps one line.
  const chosenCount = chosenIds.length;
  const chooseLabel = narrow ? t('Примерить {count}', { count: chosenCount })
    : t(plural(chosenCount, lang, { one: 'Примерить {count} вещь', few: 'Примерить {count} вещи', many: 'Примерить {count} вещей' }), { count: chosenCount });
  const countText = t(plural(total, lang, { one: '{count} вещь', few: '{count} вещи', many: '{count} вещей' }), { count: total });
  const stageLabel = item ? t('Открыть {name}', { name: item.name }) : t('Добавить вещь');
  const placeText = item ? t('{n} из {count}', { n: index + 1, count: list.length }) : '';
  const words = useMemo(() => categoryWords(collection, sections), [collection, sections]);
  // The «Поддержка» tag takes the title row's right end: ＋ stays beside the title, «Все вещи» moves under it, after the count.
  const helpRoom = useHelpRoom();
  const allItems = !empty ? <Button variant="link" icon={LayoutGrid} label={t('Все вещи')} onPress={() => setLineupOpen(true)} /> : null;
  // An empty wardrobe has its own big «Добавить вещь»: the small ＋ would only squeeze the title.
  const plus = empty && helpRoom ? null : <IconButton icon={Plus} size={40} label={t('Добавить вещь')} onPress={onAdd} disabled={addDisabled} />;
  const crowded = Boolean(helpRoom) && width < 390 && !empty;

  // The ruler: the list on screen (a section, or the whole collection with its sections' starts as taller ticks); its
  // mark rides the stage's live position, so it follows a swipe on the native side.
  const rulerMarks = useMemo(() => (section === 'Все' ? sectionRuns(collection).map(run => run.from).filter(at => at > 0) : undefined), [section, collection]);
  const rulerPosition = useMemo(() => Animated.add(position, index - center), [position, index, center]);
  const rulerWidth = (stage?.width ?? width) - GUTTER * 2;
  const seek = useCallback((stop: number) => { selectionHaptic(); jumpTo(stop); }, []);

  const pickFromLineup = useCallback((picked: WardrobeItem) => {
    bringIn(picked.id);
    setLineupOpen(false);
    // Its card, once the sheet has gone: iOS drops a window opened while another slides away.
    setTimeout(() => live.onOpen(picked), SHEET_CLOSE_MS);
  }, []);

  return (
    <View style={styles.screen}>
      {/* The title and how many; at the right «Все вещи» and ＋. */}
      {/* A narrow phone with the «Поддержка» tag: the title keeps its line whole, ＋ goes down beside «Все вещи». */}
      <ScreenTitle title={t('Гардероб')} subtitle={empty ? undefined : countText} style={{ paddingRight: crowded ? 0 : helpRoom }}
        aside={helpRoom ? (crowded ? <View style={[styles.headerRight, styles.headerUnder]}>{allItems}{plus}</View> : allItems) : undefined}
        // Crowded: only the title's own line keeps clear of the tag; the line under it takes the whole width.
        right={crowded ? <View style={{ width: Math.max(0, helpRoom - 12) }} /> : (
        <View style={styles.headerRight}>
          {helpRoom ? null : allItems}
          {plus}
        </View>
      )} />

      {empty ? <EmptyWardrobe onAdd={onAdd} disabled={addDisabled} /> : <>
      {start && samplesDone(items) ? <SamplesNotice onRemove={start.removeSamples} /> : null}
      {/* The categories. */}
      {words.length > 2 ? <ChoiceRow options={words.map(word => ({ value: word, label: t(word || 'Другое') }))} value={section} onChange={setSection} side={GUTTER} style={styles.wordList} /> : <View style={styles.wordGap} />}

      {/* The stage: the garments in the light, taps in bands (a long press on the one in the light chooses it). */}
      <View style={[styles.stage, WEB_CLIP]}
        onLayout={event => { const { width: w, height: h } = event.nativeEvent.layout; setStage(current => current && current.width === w && current.height === h ? current : { width: w, height: h }); }}
        {...pan.panHandlers}
        accessible focusable={Platform.OS === 'web'} accessibilityRole={count > 1 ? 'adjustable' : 'button'} accessibilityLabel={stageLabel}
        accessibilityValue={placeText ? { text: placeText } : undefined}
        accessibilityActions={[...(count > 1 ? [{ name: 'activate' }, { name: 'increment' }, { name: 'decrement' }] : [{ name: 'activate' }]), ...(item && tryable && onChoose ? [{ name: 'longpress', label: t('Выбрать для примерки') }] : [])]}
        onAccessibilityAction={event => {
          if (event.nativeEvent.actionName === 'longpress') holdPlace();
          else if (event.nativeEvent.actionName === 'increment') moveBy(1);
          else if (event.nativeEvent.actionName === 'decrement') moveBy(-1);
          else if (item) onOpen(item);
          else onAdd();
        }}>
        {stage ? places.map(({ at, entry: standing }) => (
          <Place key={`${at}:${reduced}`} at={at} entry={standing} geometry={geometry} position={position}
            dim={NEIGHBOUR} reduced={reduced} depth={10 - Math.abs(at - center)} focused={at === center}
            addLabel={empty ? undefined : t('Добавить вещь')} chosen={Boolean(standing && !isAdd(standing) && chosenIds.includes(standing.id))} />
        )) : null}
        {/* Taps: the garment in the light and its neighbours, each a band of its own (not focusable: the stage is the
            one accessible element, and on the web a focused band would ask to be scrolled to). */}
        {stage ? collectionBands(stage.width, geometry.subjectWidth, Boolean(previous), Boolean(next)).map(band => {
          const standing = entries[index + band.d];
          return (
            <AppPressable key={`hit:${band.d}`} accessibilityRole="button" accessibilityLabel={standing && !isAdd(standing) ? standing.name : t('Добавить вещь')}
              focusable={false} feedback={false} onPress={() => pressPlace(band.d)} onLongPress={band.d === 0 ? holdPlace : undefined} delayLongPress={380}
              style={[{ position: 'absolute', zIndex: 20, top: geometry.subjectTop, height: geometry.subjectHeight, left: band.left, width: band.right - band.left }, NO_RING]}>{null}</AppPressable>
          );
        }) : null}
      </View>

      {/* The ruler under the garment: drag or tap along it to go through the whole list. */}
      {list.length > 1 ? (
        <Scrubber count={list.length} current={Math.min(index, list.length - 1)} position={rulerPosition} marks={rulerMarks}
          width={rulerWidth} style={styles.ruler} onSeek={seek}
          accessibilityLabel={t('Гардероб')} accessibilityValueText={placeText || undefined} />
      ) : null}

      {/* Under the stage, three things: the name, one plain line with «1 из 6», the buttons. */}
      <Animated.View style={[styles.info, { opacity: textFade }]}>
        <View style={styles.nameRow}>
          <Text style={[TYPE.title, display(title), styles.name, narrow && styles.nameNarrow, { color: c.ink }]} {...fitLines(title, 2, 0.8)}>{title}</Text>
          {item ? <IconButton icon={Trash2} label={t('Удалить: {name}', { name: item.name })} onPress={() => onDelete([item.id])} /> : null}
        </View>
        {line || placeText ? (
          <View style={styles.lineRow}>
            <Text style={[font('regular'), styles.line, { color: c.soft }]} numberOfLines={2}>{line}</Text>
            {placeText ? <Text style={[font('regular'), styles.place, { color: c.soft }]} numberOfLines={1}>{placeText}</Text> : null}
          </View>
        ) : null}
      </Animated.View>

      {/* What to do: a try-on only for what the try-on can dress. While a choice is made, the bar takes this place:
          «Сбросить» and «Примерить N вещи», the same as in «Примерка». */}
      {chosenIds.length && onTryOnChoice ? (
        <View style={[styles.bar, { borderTopColor: c.line }]}>
          <Button variant="secondary" label={t('Сбросить')} onPress={() => onClearChoice?.()} compact={narrow} style={styles.reset} />
          <Button label={chooseLabel} onPress={onTryOnChoice} compact={narrow} style={styles.even} />
        </View>
      ) : (
      <View style={styles.actions}>
        {item ? <>
          {/* One size: the same share of the row, the same height and the same label size. */}
          {tryable ? <Button label={t('Примерить')} onPress={() => onTryOn(item)} compact={narrow} style={styles.even} /> : null}
          {onStyleWith ? <Button variant={tryable ? 'secondary' : 'primary'} label={t('С чем носить')} onPress={() => onStyleWith(item)} compact={narrow} style={styles.even} /> : null}
        </> : (
          <Button label={t('Добавить вещь')} onPress={onAdd} disabled={addDisabled} style={styles.even} />
        )}
      </View>
      )}
      </>}

      <AllItemsSheet visible={lineupOpen} collection={collection} sections={sections} onClose={() => setLineupOpen(false)} onPick={pickFromLineup}
        chosenIds={chosenIds} onChoose={onChoose} onClearChoice={onClearChoice} onDelete={onDelete}
        // The sheet slides away first: the try-on window opens once it has gone (iOS drops one opened meanwhile).
        onTryOnChoice={onTryOnChoice ? () => { setLineupOpen(false); setTimeout(onTryOnChoice, SHEET_CLOSE_MS); } : undefined} />
    </View>
  );
}

/** No clothes yet: how little it takes to add one, the button that does it, and the ready-made garments to start with. */
function EmptyWardrobe({ onAdd, disabled }: { onAdd: () => void; disabled?: boolean }) {
  const t = useT();
  const c = usePalette();
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.emptyBody} style={styles.emptyScroll}>
      <Text accessibilityRole="header" style={[TYPE.title, display(), { color: c.ink }]}>{t('Гардероб ждёт первую вещь')}</Text>
      <Text style={[TYPE.body, styles.emptyText, { color: c.soft }]}>{t('Сними вещь на кровати, на полу или на вешалке. Фон уберём сами, тип и цвет определим. Из галереи можно взять сразу несколько фото.')}</Text>
      <Button label={t('Добавить вещь')} onPress={onAdd} disabled={disabled} style={styles.emptyButton} />
      <ReadyMade side={GUTTER} style={styles.emptyReady} />
    </ScrollView>
  );
}

/** One's own clothes are in: the ready-made ones can go, in one tap (asked first: they leave all together). */
function SamplesNotice({ onRemove }: { onRemove: () => void }) {
  const t = useT();
  const c = usePalette();
  const Alert = useAppDialog();
  const ask = () => Alert.alert(t('Убрать готовые вещи?'), t('Останутся только твои. Примерки с готовыми вещами сохранятся.'), [
    { text: t('Отмена'), style: 'cancel' }, { text: t('Убрать'), onPress: onRemove }]);
  return (
    <View style={[styles.samples, { backgroundColor: c.fill }]}>
      <Text style={[font('regular'), styles.samplesText, { color: c.ink }]} numberOfLines={2}>{t('Твоих вещей уже хватает. Готовые можно убрать.')}</Text>
      <Button variant="link" label={t('Убрать')} accessibilityLabel={t('Убрать готовые вещи')} onPress={ask} />
    </View>
  );
}

const styles = StyleSheet.create({
  emptyScroll: { marginHorizontal: -GUTTER, marginTop: 8 },
  emptyBody: { paddingHorizontal: GUTTER, paddingTop: 12, paddingBottom: 24 },
  emptyText: { marginTop: 6 },
  emptyButton: { marginTop: 18 },
  emptyReady: { marginTop: 32 },
  samples: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, marginTop: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.control, borderCurve: 'continuous' },
  samplesText: { flex: 1, fontSize: 14, lineHeight: 19 },
  // 20 pt gutters: the App's 16 and 4 more here.
  screen: { flex: 1, paddingHorizontal: GUTTER - 16 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  // Clear of the «Поддержка» tag above it.
  headerUnder: { marginTop: 10 },
  // The category words run edge to edge (a long one scrolls off rather than being cut at the margin).
  wordList: { marginTop: 10 },
  wordGap: { height: 12 },
  // The stage runs edge to edge; it has a height because it is the one flexible child of a screen of fixed height.
  stage: { flex: 1, minHeight: 120, marginHorizontal: -GUTTER, overflow: 'hidden' },
  plane: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  // The add place after the last garment: a quiet place, «＋ Добавить вещь».
  addPlace: { position: 'absolute', left: '16%', right: '16%', top: '34%', bottom: '18%', borderRadius: RADIUS.card, borderCurve: 'continuous',
    alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 8 },
  addText: { fontSize: 16, lineHeight: 21, textAlign: 'center' },
  // The ruler runs in the gutters; 44 pt to touch.
  ruler: { alignSelf: 'center', marginTop: 2 },
  info: { marginTop: 4, minHeight: 52 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
  name: { flex: 1, minWidth: 0 },
  nameNarrow: { fontSize: 20, lineHeight: 25 },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 4 },
  line: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20 },
  place: { flexShrink: 0, fontSize: 15, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 8 },
  // The choice's bar in the buttons' place: a hairline over it, «Сбросить» narrower than the one main button.
  bar: { flexDirection: 'row', gap: 10, marginTop: 14 - 10, paddingTop: 10, marginBottom: 8, borderTopWidth: StyleSheet.hairlineWidth, marginHorizontal: -(GUTTER - 16), paddingHorizontal: GUTTER - 16 },
  reset: { flex: 0.62 },
  // The check on a chosen garment: a small square at its shoulder, the primary's fill.
  check: { position: 'absolute', right: '14%', top: '8%', width: 26, height: 26, borderRadius: RADIUS.mark, alignItems: 'center', justifyContent: 'center' },
  even: { flex: 1 }
});
