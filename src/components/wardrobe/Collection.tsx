import type { ViewInstance } from 'react-native';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, ScrollView, StyleSheet, Text, View, ViewStyle, useWindowDimensions } from 'react-native';
import { Plus } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useLanguage, useT } from '../../constants/i18n';
import { selectionHaptic } from '../../services/haptics';
import { AppPressable } from '../AppPressable';
import { usePieceAspect, SHAPE_WAIT_MS } from '../studio/Garment';
import { centreTick, ECHO_DISCARD_MS, echoCounts, nearestPlace, neighbourIndex, rubberBand, snapTarget } from '../studio/railMotion';
import { fitLines, font, mono, SHEET_CLOSE_MS, useReducedMotion } from '../studio/studio';
import { canTryOn } from '../onboarding/firstLookLogic';
import { ExitNumber, formatExit } from '../stage/ExitNumber';
import { Scrubber } from '../stage/Scrubber';
import { noteJoin, ShowNote } from '../stage/ShowNote';
import { Spot } from '../stage/Spot';
import { useStageScene } from '../stage/StageBackdrop';
import { StageButton, StageIconButton } from '../stage/StageButton';
import { useStageColors } from '../stage/tokens';
import { collectionBands, collectionBounds, collectionGeometry, collectionKeyframes, collectionOrder, collectionWindow, sectionRuns } from './collection';
import { plural } from '../../domain/plural';
import { LineupSheet } from './LineupSheet';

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
const Place = memo(function Place({ at, entry, geometry, position, dim, reduced, depth, focused }: {
  at: number; entry?: Entry; geometry: Geometry; position: Animated.Value; dim: number; reduced: boolean; depth: number;
  /** In the light: only this one is mirrored in the floor (the neighbours draw no reflection). */
  focused: boolean;
}) {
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
        <Spot uri={item?.imageUri} aspect={aspect ?? null} width={subjectWidth} height={subjectHeight} reflection={focused} />
      </Animated.View>
    </View>
  );
});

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
};

/**
 * Гардероб, the collection: one garment large in the light with its giant exit number behind it, the neighbours dimmed
 * at both edges; a horizontal swipe moves along the collection with inertia and snaps (it has ends: after the last
 * garment comes the empty spot where a new one goes). Under it: the name, a show note, the scrubber 01…N with the
 * sections marked (their words under it filter), «Примерить» and «С чем носить». «Все вещи» opens the line-up; ＋ adds.
 *
 * The stage's position is one number in places on the native side; `rail.center` is the whole place nearest to it, moved
 * on only when another garment becomes nearest: that and nothing else re-renders this screen in motion.
 */
export function Collection({ items, sections, onOpen, onAdd, onTryOn, onStyleWith, addDisabled, paused, focusItemId }: Props) {
  const t = useT();
  const { lang } = useLanguage();
  const c = useStageColors();
  const { width, height: windowHeight } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [section, setSection] = useState('Все');
  const [rail, setRail] = useState<{ id: string | null; center: number }>({ id: null, center: 0 });
  const [lineupOpen, setLineupOpen] = useState(false);
  const [stage, setStage] = useState<{ width: number; height: number } | null>(null);

  // The collection in show order, and each garment's exit number in it.
  const collection = useMemo(() => collectionOrder(items, sections), [items, sections]);
  const numbers = useMemo(() => new Map(collection.map((item, at) => [item.id, at + 1])), [collection]);
  const runs = useMemo(() => sectionRuns(collection), [collection]);
  const total = collection.length;
  const list = useMemo(() => (section === 'Все' ? collection : collection.filter(item => item.section === section)), [collection, section]);
  const entries = useMemo<Entry[]>(() => [...list, ADD_ENTRY], [list]);
  const count = entries.length;
  const center = rail.center;
  // The focused piece gone from the same list: its neighbour steps in.
  const place = useRef({ section, index: 0 });
  const focused = entries.findIndex(entry => entry.id === rail.id);
  const index = focused >= 0 ? focused : place.current.section === section ? neighbourIndex(place.current.index, count) : 0;
  place.current = { section, index };
  const entry = entries[index];
  const item = entry && !isAdd(entry) ? entry : undefined;
  const focusId = entry?.id ?? null;
  useEffect(() => { if (focusId !== rail.id) setRail(current => ({ ...current, id: focusId })); }, [focusId, rail.id]);
  // The last piece of a section gone: back to the whole collection.
  const present = useMemo(() => runs.map(run => run.section), [runs]);
  useEffect(() => { if (section !== 'Все' && !present.includes(section)) setSection('Все'); }, [present, section]);

  const geometry = useMemo(() => collectionGeometry(stage?.width ?? width, stage?.height ?? 0), [stage, width]);
  // The light's floor meets the garment's floor line: the stage's place in the window, measured once it is laid out.
  const stageRef = useRef<ViewInstance>(null);
  const [floorShare, setFloorShare] = useState<number | undefined>(undefined);
  useStageScene({ light: 'spot', floor: floorShare });
  const measureFloor = () => stageRef.current?.measureInWindow((_x: number, y: number, _w: number, h: number) => {
    if (h > 0 && windowHeight > 0) setFloorShare(Math.min(0.95, (y + collectionGeometry(width, h).floorY) / windowHeight));
  });

  const position = useRef(new Animated.Value(0)).current;
  const textFade = useRef(new Animated.Value(1)).current;
  const live = useRef({
    entries, index, center, reduced, pitch: geometry.pitch, onOpen, onAdd,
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
    else live.onOpen(piece);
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

  // What the screen says about the garment in the light.
  const empty = total === 0;
  const number = item ? numbers.get(item.id) ?? index + 1 : total + 1;
  const numberText = formatExit(number, total + 1);
  const previous = entries[index - 1];
  const next = entries[index + 1];
  const tag = (one?: Entry) => (!one ? '' : isAdd(one) ? '＋' : formatExit(numbers.get(one.id) ?? 0, total + 1));
  const facts = item ? [item.category && item.category !== 'Не определено' ? t(item.category) : '',
    item.color && item.color !== 'Не определено' && !item.color.startsWith('#') ? t(item.color) : '',
    item.profile?.material || item.material, item.season && item.season !== 'Не определено' ? t(item.season) : ''].filter(Boolean) as string[] : [];
  // A garment's place in the collection is «Вещь 07»: «Выход» is a try-on's number (stage/exits), a different counter.
  const note = item ? noteJoin(t('Вещь {n}', { n: numberText }), ...facts.slice(0, 3)) : empty ? t('Первая вещь') : t('Вещь {n}', { n: numberText });
  const title = item ? item.name : empty ? t('Гардероб ждёт первую вещь') : t('Новая вещь');
  const hint = item ? '' : empty ? t('Сфотографируй любимую вещь, а категорию, цвет и сезон мы определим сами.') : t('Сфотографируй вещь или выбери фото из галереи: она выйдет следующей.');
  const tryable = item ? canTryOn(item) : false;
  const narrow = width < 360;
  const header = empty ? t('Коллекция')
    : section !== 'Все' ? noteJoin(t('Коллекция'), t(section), t('{n} из {count}', { n: list.length, count: total }))
    : t(plural(total, lang, { one: 'Коллекция · {count} вещь', few: 'Коллекция · {count} вещи', many: 'Коллекция · {count} вещей' }), { count: total });
  const stageLabel = item ? t('Открыть {name}', { name: item.name }) : t('Добавить вещь');
  const placeText = item ? t('{n} из {count}', { n: number, count: total }) : '';

  // The scrubber: the whole collection on the scale; the stops are what the current list can reach.
  const stops = useMemo(() => list.map(one => (numbers.get(one.id) ?? 1) - 1), [list, numbers]);
  const scalePosition = useMemo(() => Animated.add(position, index - center), [position, index, center]);
  const scaleWidth = (stage?.width ?? width) - 48;
  const pickFromLineup = useCallback((picked: WardrobeItem) => {
    bringIn(picked.id);
    setLineupOpen(false);
    // Its card, once the line-up has gone: iOS drops a window opened while another slides away.
    setTimeout(() => live.onOpen(picked), SHEET_CLOSE_MS);
  }, []);

  return (
    <View style={styles.screen}>
      {/* The header: what is on, the line-up, ＋. Nothing is laid over it: the giant number starts under it. */}
      <View style={styles.header}>
        <ShowNote tone="ink" style={styles.headerNote}>{header}</ShowNote>
        <View style={styles.headerRight}>
          {!empty ? <StageButton variant="link" label={t('Все вещи')} onPress={() => setLineupOpen(true)} /> : null}
          <StageIconButton icon={Plus} label={t('Добавить вещь')} onPress={onAdd} disabled={addDisabled} />
        </View>
      </View>

      {/* The stage: the number behind, the garments in the light, taps in bands. */}
      <View ref={stageRef} style={[styles.stage, WEB_CLIP]}
        onLayout={event => { const { width: w, height: h } = event.nativeEvent.layout; setStage(current => current && current.width === w && current.height === h ? current : { width: w, height: h }); measureFloor(); }}
        {...pan.panHandlers}
        accessible focusable={Platform.OS === 'web'} accessibilityRole={count > 1 ? 'adjustable' : 'button'} accessibilityLabel={stageLabel}
        accessibilityValue={placeText ? { text: placeText } : undefined}
        accessibilityActions={count > 1 ? [{ name: 'activate' }, { name: 'increment' }, { name: 'decrement' }] : [{ name: 'activate' }]}
        onAccessibilityAction={event => {
          if (event.nativeEvent.actionName === 'increment') moveBy(1);
          else if (event.nativeEvent.actionName === 'decrement') moveBy(-1);
          else if (item) onOpen(item);
          else onAdd();
        }}>
        {stage ? (
          <ExitNumber value={numberText} outline={!item} height={geometry.numberHeight} maxWidth={geometry.numberWidth}
            style={{ position: 'absolute', left: geometry.numberLeft, top: geometry.numberTop }} />
        ) : null}
        {stage ? places.map(({ at, entry: standing }) => (
          <Place key={`${at}:${reduced}`} at={at} entry={standing} geometry={geometry} position={position}
            dim={c.neighbour} reduced={reduced} depth={10 - Math.abs(at - center)} focused={at === center} />
        )) : null}
        {stage ? (
          <View pointerEvents="none" style={[styles.neighbours, { top: geometry.floorY + geometry.below - 20 }]}>
            <Text style={[mono(500), styles.neighbourText, { color: c.faint }]}>{previous ? `← ${tag(previous)}` : ''}</Text>
            <Text style={[mono(500), styles.neighbourText, { color: c.faint }]}>{next ? `${tag(next)} →` : ''}</Text>
          </View>
        ) : null}
        {/* Taps: the garment in the light and its neighbours, each a band of its own (not focusable: the stage is the
            one accessible element, and on the web a focused band would ask to be scrolled to). */}
        {stage ? collectionBands(stage.width, geometry.subjectWidth, Boolean(previous), Boolean(next)).map(band => {
          const standing = entries[index + band.d];
          return (
            <AppPressable key={`hit:${band.d}`} accessibilityRole="button" accessibilityLabel={standing && !isAdd(standing) ? standing.name : t('Добавить вещь')}
              focusable={false} feedback={false} onPress={() => pressPlace(band.d)}
              style={[{ position: 'absolute', zIndex: 20, top: geometry.subjectTop, height: geometry.subjectHeight, left: band.left, width: band.right - band.left }, NO_RING]}>{null}</AppPressable>
          );
        }) : null}
      </View>

      {/* The garment in the light: its name, its show note. */}
      <Animated.View style={[styles.info, { opacity: textFade }]}>
        <Text style={[font('semibold'), styles.name, narrow && styles.nameNarrow, { color: c.ink }]} {...fitLines(title, 2, 0.75)}>{title}</Text>
        {hint ? <Text style={[font('regular'), styles.hint, { color: c.soft }]} numberOfLines={3}>{hint}</Text>
          : <ShowNote style={styles.note} numberOfLines={2}>{note}</ShowNote>}
      </Animated.View>

      {/* The scale and the sections under it. */}
      {!empty ? (
        <>
          <Scrubber count={total} current={item ? number - 1 : (stops[stops.length - 1] ?? 0)} stops={stops} position={scalePosition}
            marks={runs.map(run => run.from).filter(at => at > 0)} width={scaleWidth} style={styles.scale}
            accessibilityLabel={t('Коллекция')} accessibilityValueText={placeText || undefined}
            onSeek={stop => jumpTo(stop)} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sectionList} contentContainerStyle={styles.sections}>
            {[{ section: 'Все', from: 0, to: total - 1, count: total }, ...runs].map(run => {
              const on = section === run.section;
              const range = run.section === 'Все' ? '' : run.from === run.to ? formatExit(run.from + 1, total) : `${formatExit(run.from + 1, total)}–${formatExit(run.to + 1, total)}`;
              return (
                <AppPressable key={run.section || '—'} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: on }}
                  accessibilityLabel={t(run.section || 'Другое')} hitSlop={10} style={styles.sectionWord}
                  onPress={() => setSection(on && run.section !== 'Все' ? 'Все' : run.section)}>
                  {on ? <View style={[styles.sectionDot, { backgroundColor: c.tally }]} /> : null}
                  <Text style={[mono(500), styles.sectionText, { color: on ? c.ink : c.soft }]}>{`${t(run.section || 'Другое')}${range ? ` ${range}` : ''}`}</Text>
                </AppPressable>
              );
            })}
          </ScrollView>
        </>
      ) : null}

      {/* What to do: a try-on only for what the try-on can dress. */}
      <View style={styles.actions}>
        {item ? <>
          {tryable ? <StageButton label={t('Примерить')} onPress={() => onTryOn(item)} compact={narrow} style={narrow ? styles.even : styles.primary} /> : null}
          {onStyleWith ? <StageButton variant="secondary" label={t('С чем носить')} onPress={() => onStyleWith(item)} compact={narrow} style={narrow ? styles.even : styles.secondary} /> : null}
        </> : (
          <StageButton label={t('Добавить вещь')} onPress={onAdd} disabled={addDisabled} style={styles.even} />
        )}
      </View>

      <LineupSheet visible={lineupOpen} collection={collection} sections={sections} onClose={() => setLineupOpen(false)} onPick={pickFromLineup} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 40 },
  headerNote: { flexShrink: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  // The stage runs edge to edge; it has a height because it is the one flexible child of a screen of fixed height.
  stage: { flex: 1, minHeight: 170, marginHorizontal: -16, overflow: 'hidden' },
  plane: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  neighbours: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  neighbourText: { fontSize: 10, lineHeight: 14, letterSpacing: 1.2 },
  info: { marginTop: 4, minHeight: 50 },
  name: { fontSize: 23, lineHeight: 28, letterSpacing: -0.35 },
  nameNarrow: { fontSize: 21, lineHeight: 26 },
  note: { marginTop: 5 },
  hint: { fontSize: 14.5, lineHeight: 20, marginTop: 6 },
  scale: { marginTop: 6, alignSelf: 'center' },
  sectionList: { flexGrow: 0, marginHorizontal: -16 },
  sections: { gap: 18, paddingHorizontal: 24, alignItems: 'center', minHeight: 26 },
  sectionWord: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 26 },
  sectionDot: { width: 5, height: 5, borderRadius: 2.5 },
  sectionText: { fontSize: 10, lineHeight: 14, letterSpacing: 1.3, textTransform: 'uppercase' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 6 },
  primary: { flex: 1.15 },
  secondary: { flex: 1 },
  even: { flex: 1 }
});
