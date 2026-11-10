import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, ScrollView, StyleSheet, Text, View, ViewStyle, useWindowDimensions } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { selectionHaptic } from '../../services/haptics';
import { AppPressable } from '../AppPressable';
import { usePieceAspect, SHAPE_WAIT_MS } from '../studio/Garment';
import { centreTick, ECHO_DISCARD_MS, echoCounts, mod, nearestPlace, neighbourIndex, railBounds, railLoops, railWindow, rubberBand, snapTarget } from '../studio/railMotion';
import { fitLines, font, serif, SHEET_CLOSE_MS, useReducedMotion } from '../studio/studio';
import { canTryOn } from '../onboarding/firstLookLogic';
import { Hanger, Rail } from '../room/Rail';
import { hangKeyframes, hangRadius, hitBands, mountFor, railGeometry } from '../room/railHang';
import { RoomButton } from '../room/RoomButton';
import { RoomTitle } from '../room/RoomTitle';
import { useRoomColors } from '../room/tokens';
import { ClosetView } from './ClosetView';

const NATIVE = Platform.OS !== 'web';
const PERSPECTIVE = 1100;
/**
 * On the web a box with overflow hidden is still a scroll container: a browser (or a test clicking a piece half off the
 * stage) scrolls it, and every ancestor, to show the whole piece, and the page stays shifted. `clip` cuts the same edge
 * without being scrollable. Native keeps `hidden` (it is what flattens each plane on iOS, see FLAT_PLANE).
 */
const WEB_CLIP = Platform.OS === 'web' ? ({ overflow: 'clip' } as unknown as ViewStyle) : null;
const TICK_GAP_MS = 40;
/** The empty hanger at the end of the rod, where a new piece goes. */
const ADD_ID = '__add__';
type Entry = WardrobeItem | { id: typeof ADD_ID };
const isAdd = (entry?: Entry): entry is { id: typeof ADD_ID } => entry?.id === ADD_ID;
const ADD_ENTRY: Entry = { id: ADD_ID };

type Geometry = ReturnType<typeof railGeometry>;

type SlotProps = {
  at: number;
  entry?: Entry;
  geometry: Geometry;
  position: Animated.Value;
  sway: Animated.Value;
  evening: boolean;
  reduced: boolean;
  depth: number;
};

/**
 * FLAT_PLANE (`styles.flatPlane`): each hanging place stands in a flat clipping view of its own. iOS sorts sibling
 * layers in depth by their real 3D geometry and cuts them where they cross (RN's zIndex sets no layer zPosition): two
 * neighbours turned toward each other would show a seam down a garment while the rail moves. A layer that clips flattens
 * what is inside it into its own plane, so the sorted planes are all at z = 0, in zIndex order.
 */

/**
 * One place on the rail: a hanger hooked on the rod with its garment (or the empty hanger). All of its motion is an
 * interpolation of the rail's position on the native side, so a moving finger costs no React work: it slides out, turns
 * edge-on and shrinks about its hook, darkens (in the evening) and sways with the rail, perspective first in the
 * transforms (iOS needs it there).
 */
const HangSlot = memo(function HangSlot({ at, entry, geometry, position, sway, evening, reduced, depth }: SlotProps) {
  const item = entry && !isAdd(entry) ? entry : undefined;
  const aspect = usePieceAspect(item);
  // A piece whose shape is not known yet waits out of sight rather than hanging square and then jumping.
  const pending = Boolean(item?.imageUri && aspect === undefined);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setWaited(true), SHAPE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [pending]);
  const { hangerWidth, slotHeight, slotTop, slotLeft, garmentHeight, width, pivot } = geometry;
  const motion = useMemo(() => {
    const frames = hangKeyframes(at, width, reduced);
    const translateX = position.interpolate({ ...frames.translateX, extrapolate: 'clamp' });
    const opacity = position.interpolate({ ...frames.opacity, extrapolate: 'clamp' });
    if (!frames.rotateY) return { translateX, opacity, deep: null };
    const weight = position.interpolate({ ...frames.sway, extrapolate: 'clamp' });
    return {
      translateX, opacity,
      deep: {
        rotateY: position.interpolate({ ...frames.rotateY, extrapolate: 'clamp' }),
        scale: position.interpolate({ ...frames.scale, extrapolate: 'clamp' }),
        dim: position.interpolate({ ...(evening ? frames.dimEvening : frames.dimDay), extrapolate: 'clamp' }),
        rotate: Animated.multiply(sway, weight).interpolate({ inputRange: [-1, 1], outputRange: ['-4deg', '4deg'] })
      }
    };
  }, [at, width, reduced, evening, position, sway]);
  const { deep } = motion;
  const transform = deep
    ? [{ perspective: PERSPECTIVE }, { translateX: motion.translateX }, { translateY: -pivot }, { rotate: deep.rotate }, { scale: deep.scale }, { rotateY: deep.rotateY }, { translateY: pivot }]
    : [{ translateX: motion.translateX }];
  return (
    <View collapsable={false} pointerEvents="none" style={[styles.flatPlane, WEB_CLIP, { zIndex: depth }]}>
      <Animated.View pointerEvents="none"
        style={{ position: 'absolute', left: slotLeft, top: slotTop, width: hangerWidth, height: slotHeight, opacity: pending && !waited ? 0 : motion.opacity, transform }}>
        <Hanger width={hangerWidth} garmentHeight={garmentHeight} uri={item?.imageUri} aspect={aspect ?? null} mount={mountFor(item?.section)}
          empty={entry && isAdd(entry) ? 'add' : 'bare'} dim={deep ? deep.dim : 0} />
        {/* Its own label for the web and tests; on a phone the stage above is the one accessible element. */}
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
  /** A piece just added (the add queue): it comes into focus, as one picked from «Все вещи» does. */
  focusItemId?: string;
  /** Something covers the rail (the piece's card): it holds still meanwhile. */
  paused?: boolean;
};

/**
 * Гардероб, the rail: a brass rod across the upper part of the screen with the wardrobe hanging from it on walnut
 * hangers in perspective, the piece in focus large and facing you, its neighbours turned edge-on, smaller and (in the
 * evening) darker. A horizontal swipe moves along the rod with inertia and snaps to a piece; the garments sway a little
 * as it settles (not under reduced motion). Under it: the name in the serif, its facts, «Примерить» and «С чем носить».
 * Sections are a line of words above the rod; «Все вещи» opens the closet view; the empty hanger at the end of the rod
 * adds a piece. Photos that are not cut-outs hang as print cards clipped to the hanger.
 *
 * The rail's position is one number in places on the native side; `rail.center` is the whole place nearest to it, moved on
 * only when another piece becomes nearest: that and nothing else re-renders this screen in motion.
 */
export function WardrobeRail({ items, sections, onOpen, onAdd, onTryOn, onStyleWith, addDisabled, paused, focusItemId }: Props) {
  const t = useT();
  const c = useRoomColors();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [section, setSection] = useState('Все');
  const [rail, setRail] = useState<{ id: string | null; center: number }>({ id: items[0]?.id ?? ADD_ID, center: 0 });
  const [closetOpen, setClosetOpen] = useState(false);
  const [stage, setStage] = useState<{ width: number; height: number } | null>(null);

  const present = useMemo(() => sections.filter(name => items.some(item => item.section === name)), [items, sections]);
  const list = useMemo(() => (section === 'Все' ? items : items.filter(item => item.section === section)), [items, section]);
  const entries = useMemo<Entry[]>(() => [...list, ADD_ENTRY], [list]);
  const count = entries.length;
  const loops = railLoops(count);
  const center = rail.center;
  // The focused piece gone from the same list: its neighbour steps in, the rail doesn't run back to the first.
  const place = useRef({ section, index: 0 });
  const focused = entries.findIndex(entry => entry.id === rail.id);
  const index = focused >= 0 ? focused : place.current.section === section ? neighbourIndex(place.current.index, count) : 0;
  place.current = { section, index };
  const entry = entries[index];
  const item = entry && !isAdd(entry) ? entry : undefined;
  const focusId = entry?.id ?? null;
  useEffect(() => { if (focusId !== rail.id) setRail(current => ({ ...current, id: focusId })); }, [focusId, rail.id]);
  // The last piece of a section gone: back to everything rather than to a rail with only the empty hanger.
  useEffect(() => { if (section !== 'Все' && !present.includes(section)) setSection('Все'); }, [present, section]);

  const geometry = useMemo(() => railGeometry(stage?.width ?? width, stage?.height ?? 0), [stage, width]);
  const position = useRef(new Animated.Value(0)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const textFade = useRef(new Animated.Value(1)).current;

  // What gesture handlers, created once, read: updated in place, so the next move counts from it even before React renders.
  const live = useRef({
    entries, index, center, reduced, pitch: geometry.pitch, onOpen, onAdd,
    now: 0, staleUntil: 0, target: 0, lastTick: 0, lastTickAt: 0, lean: 0,
    drag: null as null | { base: number; grab: number; dx: number; origin: number }
  }).current;
  live.entries = entries;
  live.index = index;
  live.center = center;
  live.reduced = reduced;
  live.pitch = Math.max(1, geometry.pitch);
  live.onOpen = onOpen;
  live.onAdd = onAdd;

  const bounds = () => railBounds(live.center, live.index, live.entries.length);

  // Whichever piece is nearest becomes the focus, and a piece arriving at the centre ticks.
  const arrive = (value: number) => {
    live.now = value;
    if (!live.entries.length) return;
    const { min, max } = bounds();
    const nearest = nearestPlace(value, min, max);
    if (nearest !== live.center) {
      const nextIndex = mod(live.index + nearest - live.center, live.entries.length);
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
  // The native side reports a frame or more late: under a finger or right after a jump that would flip the focus back.
  const discardEchoes = () => { live.staleUntil = Date.now() + ECHO_DISCARD_MS; };
  useEffect(() => {
    const id = position.addListener(({ value }) => {
      if (echoCounts({ dragging: live.drag !== null, now: Date.now(), staleUntil: live.staleUntil })) arrive(value);
    });
    return () => position.removeListener(id);
  }, []);

  // Hand the values to the native side at once, so the very first drag frame is already drawn there.
  useEffect(() => {
    if (!NATIVE) return;
    Animated.timing(position, { toValue: 0, duration: 0, useNativeDriver: true }).start();
    Animated.timing(sway, { toValue: 0, duration: 0, useNativeDriver: true }).start();
  }, []);

  /** The garments swing on their hooks and come to rest: a damped pendulum from `from`, kicked by `velocity`. */
  const settleSway = (from: number, velocity: number) => {
    if (live.reduced) { sway.setValue(0); return; }
    sway.setValue(Math.max(-1, Math.min(1, from)));
    Animated.spring(sway, { toValue: 0, velocity, stiffness: 70, damping: 4.2, mass: 1, restDisplacementThreshold: 0.002, restSpeedThreshold: 0.002, useNativeDriver: NATIVE }).start();
  };

  const runTo = useCallback((target: number, velocity: number) => {
    live.target = target;
    const animation = live.reduced
      ? Animated.timing(position, { toValue: target, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE })
      : Animated.spring(position, { toValue: target, velocity, stiffness: 200, damping: 26, mass: 1, restSpeedThreshold: 0.005, restDisplacementThreshold: 0.001, useNativeDriver: NATIVE });
    animation.start();
  }, []);

  /** Moves along the rail by whole places from wherever it is already heading: taps and keys pile up, none is lost. */
  const moveBy = useCallback((delta: number) => {
    if (!live.entries.length || !delta) return;
    const { min, max } = bounds();
    const target = Math.min(max, Math.max(min, live.target + delta));
    if (target === live.target) return;
    const direction = Math.sign(delta);
    const from = Math.round(live.now);
    settleSway(live.lean, -direction * 3);
    if (Math.abs(target - from) <= 3) { runTo(target, 0); return; }
    // Too far to slide past every piece: start two places short of it, the last stretch is the slide people see.
    const landing = mod(live.index + target - live.center, live.entries.length);
    const start = mod(landing - 2 * direction, live.entries.length);
    discardEchoes();
    position.stopAnimation();
    live.index = start;
    live.center = from;
    live.lastTick = from;
    live.now = from;
    setRail({ id: live.entries[start].id, center: from });
    position.setValue(from);
    runTo(from + 2 * direction, 0);
  }, []);

  const pressSlot = useCallback((at: number) => {
    if (at !== live.center) { moveBy(at - live.target); return; }
    const piece = live.entries[live.index];
    if (!piece) return;
    if (isAdd(piece)) live.onAdd();
    else live.onOpen(piece);
  }, []);

  // A new list (a section, a piece added or removed) or a piece chosen in the closet: the rail stops where it is and the
  // focused piece is simply there, nothing flies across it.
  const settle = () => {
    discardEchoes();
    position.stopAnimation();
    position.setValue(live.center);
    live.now = live.target = live.lastTick = live.center;
  };
  const listKey = useMemo(() => entries.map(one => one.id).join('|'), [entries]);
  useLayoutEffect(settle, [listKey]);
  /** That piece in focus, among everything. */
  const bringIn = (id: string) => { setSection('Все'); settle(); setRail(current => ({ ...current, id })); };
  // A piece the queue just put in the wardrobe, once it is in the list; only once, the rail is the person's again after it.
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
    // The hooks slow down with the rail; the garments, lagging behind until now, swing on the way it went and come to rest
    // (moving left they leaned back to the right, negative; they now swing toward positive, and the other way round).
    settleSway(live.lean, -velocityX * 2.4);
    live.lean = 0;
  };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (_, g) => {
      // Take the rail wherever it is, mid-flight included; the native side confirms the exact place a frame later.
      const drag = { base: live.now, grab: g.dx, dx: g.dx, origin: live.now };
      live.drag = drag;
      sway.stopAnimation(value => { live.lean = value; });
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
      // The hooks move with the finger; the garments lag behind it and lean (eased, so a jittery finger does not shake them).
      if (!live.reduced) {
        live.lean = live.lean * 0.75 + Math.max(-1, Math.min(1, g.vx * 0.9)) * 0.25;
        sway.setValue(live.lean);
      }
    },
    onPanResponderRelease: (_, g) => land(g.vx),
    onPanResponderTerminate: (_, g) => land(g.vx)
  })).current;

  // Something over the rail: it holds still.
  useEffect(() => { if (paused) { sway.stopAnimation(); sway.setValue(0); } }, [paused]);

  // The name changes with the piece, softened rather than cross-faded: fast flicks must not leave it blank.
  useEffect(() => {
    if (reduced) { textFade.setValue(1); return; }
    textFade.setValue(0.35);
    Animated.timing(textFade, { toValue: 1, duration: 200, useNativeDriver: NATIVE }).start();
  }, [focusId, reduced]);

  // Web: the arrows move the rail, unless someone is typing or a sheet is over it.
  useEffect(() => {
    if (Platform.OS !== 'web' || closetOpen) return;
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
  }, [closetOpen]);

  // Pieces just beyond the mounted ones, fetched ahead when they come from the network.
  const radius = hangRadius(count, loops);
  useEffect(() => {
    if (count <= radius * 2 + 1) return;
    for (const step of [-radius - 1, radius + 1]) {
      const next = entries[mod(index + step, count)];
      const uri = next && !isAdd(next) ? next.imageUri : undefined;
      if (uri && /^https?:/i.test(uri)) Image.prefetch(uri).catch(() => {});
    }
  }, [index, count, entries, radius]);

  const slots = useMemo(() => railWindow(center, index, count, radius)
    .map(at => ({ at, entry: entries[mod(index + at - center, count)] })), [center, index, count, entries, radius]);

  const addLabel = t('Добавить вещь');
  const empty = items.length === 0;
  // Two or three facts side by side, never strung together: what it is, its colour, what it is made of, when it is worn.
  const facts = item ? [item.category && item.category !== 'Не определено' ? t(item.category) : '',
    item.color && item.color !== 'Не определено' && !item.color.startsWith('#') ? t(item.color) : '',
    item.profile?.material || item.material, item.season && item.season !== 'Не определено' ? t(item.season) : '']
    .filter(Boolean).slice(0, 3) as string[] : [];
  const tryable = item ? canTryOn(item) : false;
  const placeText = item && list.length > 1 ? t('{n} из {count}', { n: index + 1, count: list.length }) : '';
  const stageLabel = item ? t('Открыть {name}', { name: item.name }) : addLabel;
  const title = item ? item.name : empty ? t('Гардероб ждёт первую вещь') : t('Пустая вешалка');
  const hint = item ? '' : empty ? t('Сфотографируй любимую вещь, а категорию, цвет и сезон мы определим сами.') : t('Сфотографируй вещь или выбери фото из галереи: она повиснет здесь.');
  const narrow = width < 360;

  const pickFromCloset = useCallback((picked: WardrobeItem) => {
    bringIn(picked.id);
    setClosetOpen(false);
    // Its card, once the closet has gone: iOS drops a window opened while another slides away.
    setTimeout(() => live.onOpen(picked), SHEET_CLOSE_MS);
  }, []);

  return (
    <View style={styles.screen}>
      <RoomTitle title={t('Гардероб')} right={empty ? undefined : (
        <RoomButton variant="link" label={t('Все вещи, {count}', { count: items.length })} accessibilityLabel={t('Все вещи')} onPress={() => setClosetOpen(true)} />
      )} />

      {/* The sections, a line of words above the rod: the one shown has a brass ring. */}
      {!empty ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterList} contentContainerStyle={styles.filters}>
          {['Все', ...present].map(name => {
            const on = section === name;
            return (
              <AppPressable key={name} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={12} onPress={() => setSection(name)} style={styles.filter}>
                {on ? <View style={[styles.ring, { borderColor: c.brass }]} /> : null}
                <Text style={[font(on ? 'medium' : 'regular'), styles.filterText, { color: on ? c.ink : c.soft }]}>{t(name)}</Text>
              </AppPressable>
            );
          })}
        </ScrollView>
      ) : <View style={styles.filterGap} />}

      {/* The rod and what hangs on it. */}
      <View style={[styles.stage, WEB_CLIP]} onLayout={event => { const { width: w, height: h } = event.nativeEvent.layout; setStage(current => current && current.width === w && current.height === h ? current : { width: w, height: h }); }}
        {...pan.panHandlers}
        accessible focusable={Platform.OS === 'web'} accessibilityRole={count > 1 ? 'adjustable' : 'button'} accessibilityLabel={stageLabel}
        accessibilityValue={count > 1 && placeText ? { text: placeText } : undefined}
        accessibilityActions={count > 1 ? [{ name: 'activate' }, { name: 'increment' }, { name: 'decrement' }] : [{ name: 'activate' }]}
        onAccessibilityAction={event => {
          if (event.nativeEvent.actionName === 'increment') moveBy(1);
          else if (event.nativeEvent.actionName === 'decrement') moveBy(-1);
          else if (item) onOpen(item);
          else onAdd();
        }}>
        {stage ? <Rail width={stage.width + 40} height={geometry.rodHeight} style={{ position: 'absolute', left: -20, top: geometry.rodY }} /> : null}
        {stage ? slots.map(({ at, entry: hanging }) => (
          <HangSlot key={`${at}:${reduced}`} at={at} entry={hanging} geometry={geometry} position={position} sway={sway} evening={c.evening} reduced={reduced}
            depth={10 - Math.abs(at - center)} />
        )) : null}
        {/* Taps: a band per place, side by side (garments overlap; the bands do not). Not focusable: the stage is the one
            accessible element, and on the web a focused band would ask to be scrolled to. */}
        {stage ? hitBands(stage.width, geometry.hangerWidth, slots.map(({ at }) => at - center), reduced).map(band => {
          const hanging = slots.find(({ at }) => at - center === band.d)?.entry;
          return (
            <AppPressable key={`hit:${band.d}`} accessibilityRole="button" accessibilityLabel={hanging && !isAdd(hanging) ? hanging.name : addLabel}
              focusable={false} feedback={false} onPress={() => pressSlot(center + band.d)}
              style={{ position: 'absolute', zIndex: 20, top: geometry.rodY, bottom: 0, left: band.left, width: band.right - band.left }}>{null}</AppPressable>
          );
        }) : null}
      </View>

      {/* The piece in focus: its name in the serif, where it is on the rail, its facts. */}
      <Animated.View style={[styles.info, { opacity: textFade }]}>
        <View style={styles.nameRow}>
          <Text style={[serif('regular'), styles.name, narrow && styles.nameNarrow, { color: c.ink }]} {...fitLines(title, 2, 0.75)}>{title}</Text>
          {placeText ? <Text style={[font('regular'), styles.place, { color: c.soft }]}>{placeText}</Text> : null}
        </View>
        {facts.length ? (
          <View style={styles.facts}>
            {facts.map((fact, n) => <Text key={n} style={[font('regular'), styles.fact, { color: c.soft }]} numberOfLines={1}>{fact}</Text>)}
          </View>
        ) : hint ? <Text style={[font('regular'), styles.hint, { color: c.soft }]} numberOfLines={3}>{hint}</Text> : null}
      </Animated.View>

      {/* What to do with it: a try-on only for what the try-on can dress. */}
      <View style={styles.actions}>
        {item ? <>
          {/* On a narrow phone the two share the row equally, so «С чем носить» keeps to one line. */}
          {tryable ? <RoomButton label={t('Примерить')} onPress={() => onTryOn(item)} compact={narrow} style={narrow ? styles.even : styles.primary} /> : null}
          {onStyleWith ? <RoomButton variant="secondary" label={t('С чем носить')} onPress={() => onStyleWith(item)} compact={narrow} style={narrow ? styles.even : styles.secondary} /> : null}
        </> : (
          <RoomButton label={addLabel} onPress={onAdd} disabled={addDisabled} style={styles.primary} />
        )}
      </View>

      <ClosetView visible={closetOpen} items={items} sections={sections} onClose={() => setClosetOpen(false)} onPick={pickFromCloset} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 8 },
  // Edge to edge: a long section name scrolls off the screen, it is never cut at the margin.
  filterList: { flexGrow: 0, marginTop: 12, marginHorizontal: -24 },
  filters: { gap: 20, paddingHorizontal: 24, alignItems: 'center' },
  filterGap: { height: 12 },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 28 },
  ring: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  filterText: { fontSize: 14.5, lineHeight: 20 },
  flatPlane: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  // The stage runs edge to edge under the rod; it has a height because it is the one flexible child of a screen of fixed height.
  stage: { flex: 1, minHeight: 150, marginTop: 6, marginHorizontal: -24, overflow: 'hidden' },
  info: { marginTop: 4, minHeight: 58 },
  nameRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  name: { flexShrink: 1, fontSize: 27, lineHeight: 32, letterSpacing: -0.3 },
  nameNarrow: { fontSize: 24, lineHeight: 29 },
  place: { fontSize: 13, lineHeight: 18, paddingBottom: 5 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2, marginTop: 6 },
  fact: { fontSize: 14.5, lineHeight: 20 },
  hint: { fontSize: 14.5, lineHeight: 20, marginTop: 6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 6 },
  primary: { flex: 1.25 },
  secondary: { flex: 1 },
  even: { flex: 1 }
});
