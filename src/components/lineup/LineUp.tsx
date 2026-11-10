import type { ViewInstance } from 'react-native';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { selectionHaptic } from '../../services/haptics';
import { AppPressable } from '../AppPressable';
import { ExitNumber, formatExit } from '../stage/ExitNumber';
import { STAGE_IMAGES } from '../stage/images';
import { Spot } from '../stage/Spot';
import { useStageScene } from '../stage/StageBackdrop';
import { useStageColors } from '../stage/tokens';
import { rubberBand, snapTarget } from '../studio/railMotion';
import { display, mono, useReducedMotion } from '../studio/studio';
import { Figure } from './Figure';
import { lineupBands, lineupGeometry, lineupKeyframes, pagerPitch } from './figure';

const NATIVE = Platform.OS !== 'web';
/** On the web `hidden` is still a scroll container: a click on a figure half off the stage would scroll the stage. */
const WEB_CLIP = Platform.OS === 'web' ? ({ overflow: 'clip' } as unknown as ViewStyle) : null;
const NO_RING = Platform.OS === 'web' ? ({ outlineWidth: 0, outlineStyle: 'none' } as unknown as ViewStyle) : null;
/** Exits mounted each side of the one in the light. */
const RADIUS = 2;
/** How long the name of a tapped piece stays on the stage, and when its card opens. */
const NAME_MS = 1500;
const OPEN_AFTER_MS = 420;
export const PAGER_HEIGHT = 58;

/** One exit of the line-up: a look (its pieces), the light still searching, or the empty place after the last. */
export type LineupExit =
  | { key: string; kind: 'look'; number: number; label: string; items: WardrobeItem[]; name: string }
  | { key: string; kind: 'search'; number: number; label: string; note: string }
  | { key: string; kind: 'end'; number: number; label: string };

type Geometry = ReturnType<typeof lineupGeometry>;

type Props = {
  exits: LineupExit[];
  /** The exit in the light. */
  index: number;
  /** Another exit came into the light (a swipe, a tap on a neighbour or a number). */
  onFocus: (key: string) => void;
  /** The exit in the light tapped: its card; with a piece when a piece of the figure was tapped. */
  onOpen: (key: string, item?: WardrobeItem) => void;
  /** How many digits the numbers have (formatExit). */
  total: number;
  /** Something covers the stage (a sheet): no keys. */
  paused?: boolean;
};

/**
 * Today's line-up: the exit in the light composed as a standing figure on the floor, its neighbours smaller, further back
 * and dimmed at both edges; a horizontal swipe moves along the line-up and snaps (native driver; a cross-fade under
 * reduced motion). Under it the exit numbers «01 02 03» slide with the stage as its pager, the current one bright with
 * the red dot and its label. Tapping a piece of the figure names it on the stage and opens the exit's card.
 *
 * The stage's position is one number on the native side: the list index of the exit in the light. Only a new exit
 * coming nearest re-renders anything.
 */
export function LineUp({ exits, index, onFocus, onOpen, total, paused }: Props) {
  const t = useT();
  const c = useStageColors();
  const reduced = useReducedMotion();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [stage, setStage] = useState<{ width: number; height: number } | null>(null);
  const geometry = useMemo(() => lineupGeometry(stage?.width ?? windowWidth, stage?.height ?? 0), [stage, windowWidth]);
  const count = exits.length;

  // The light's floor meets the figure's floor line.
  const stageRef = useRef<ViewInstance>(null);
  const [floorShare, setFloorShare] = useState<number | undefined>(undefined);
  useStageScene({ light: 'spot', floor: floorShare });
  const measureFloor = () => stageRef.current?.measureInWindow((_x: number, y: number, _w: number, h: number) => {
    if (h > 0 && windowHeight > 0) setFloorShare(Math.min(0.95, (y + lineupGeometry(windowWidth, h).floorY) / windowHeight));
  });

  const position = useRef(new Animated.Value(index)).current;
  const live = useRef({ exits, index, reduced, pitch: geometry.pitch, onFocus, onOpen, now: index, target: index, drag: null as null | { base: number; grab: number; dx: number; origin: number } }).current;
  live.exits = exits;
  live.reduced = reduced;
  live.pitch = Math.max(1, geometry.pitch);
  live.onFocus = onFocus;
  live.onOpen = onOpen;

  // Whichever exit is nearest comes into the light, with a tick.
  const arrive = (value: number) => {
    live.now = value;
    if (!live.exits.length) return;
    const nearest = Math.max(0, Math.min(live.exits.length - 1, Math.round(value)));
    if (nearest !== live.index) {
      live.index = nearest;
      selectionHaptic();
      live.onFocus(live.exits[nearest].key);
    }
  };
  useEffect(() => {
    const id = position.addListener(({ value }) => { arrive(value); });
    return () => position.removeListener(id);
  }, []);
  useEffect(() => { if (NATIVE) Animated.timing(position, { toValue: live.index, duration: 0, useNativeDriver: true }).start(); }, []);

  const runTo = useCallback((target: number, velocity = 0) => {
    live.target = target;
    const animation = live.reduced
      ? Animated.timing(position, { toValue: target, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE })
      : Animated.spring(position, { toValue: target, velocity, stiffness: 200, damping: 27, mass: 1, restSpeedThreshold: 0.005, restDisplacementThreshold: 0.001, useNativeDriver: NATIVE });
    animation.start();
  }, []);
  const moveTo = useCallback((to: number) => {
    const target = Math.max(0, Math.min(live.exits.length - 1, to));
    if (target === live.target && Math.abs(live.now - target) < 0.01) return;
    runTo(target);
  }, []);

  // A new list (an exit put aside, the ideas arriving): the stage stands where the exit in the light now is.
  const listKey = exits.map(exit => exit.key).join('|');
  useLayoutEffect(() => {
    position.stopAnimation();
    live.index = live.now = live.target = index;
    position.setValue(index);
  }, [listKey]);
  // The exit chosen from outside (a number of the pager): the stage moves there.
  useEffect(() => { if (index !== live.index) { live.index = index; runTo(index); } }, [index]);

  const land = (dx: number, velocityX: number) => {
    const drag = live.drag;
    live.drag = null;
    if (!drag) return;
    const max = live.exits.length - 1;
    if (live.reduced) {
      // Nothing followed the finger: a clear swipe steps one exit, and the exits cross-fade.
      if (Math.abs(dx) > 36 || Math.abs(velocityX) > 0.3) runTo(Math.max(0, Math.min(max, live.target + (dx < 0 ? 1 : -1))));
      return;
    }
    const target = snapTarget({ position: Math.min(max, Math.max(0, live.now)), velocityX, anchor: live.target, origin: drag.origin, min: 0, max });
    runTo(target, Math.max(-14, Math.min(14, -velocityX * 1000 / live.pitch)));
  };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (_, g) => {
      const drag = { base: live.now, grab: g.dx, dx: g.dx, origin: live.now };
      live.drag = drag;
      if (live.reduced) return;
      position.stopAnimation(value => {
        if (live.drag !== drag) return;
        drag.base = value;
        drag.origin = value;
        const next = rubberBand(value - (drag.dx - drag.grab) / live.pitch, 0, live.exits.length - 1);
        position.setValue(next);
        arrive(next);
      });
    },
    onPanResponderMove: (_, g) => {
      const drag = live.drag;
      if (!drag) return;
      drag.dx = g.dx;
      if (live.reduced) return;
      const next = rubberBand(drag.base - (g.dx - drag.grab) / live.pitch, 0, live.exits.length - 1);
      position.setValue(next);
      arrive(next);
    },
    onPanResponderRelease: (_, g) => land(g.dx, g.vx),
    onPanResponderTerminate: (_, g) => land(g.dx, g.vx)
  })).current;

  // Web: the arrows move along the line-up, unless someone is typing or a sheet is over it.
  useEffect(() => {
    if (Platform.OS !== 'web' || paused) return;
    const doc = (globalThis as any).document;
    const target = (globalThis as any).window;
    if (!doc || !target) return;
    const onKey = (event: { key: string; altKey?: boolean; metaKey?: boolean; ctrlKey?: boolean; preventDefault: () => void }) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(doc.activeElement?.tagName || '') || doc.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      moveTo(live.target + (event.key === 'ArrowRight' ? 1 : -1));
    };
    target.addEventListener('keydown', onKey);
    return () => target.removeEventListener('keydown', onKey);
  }, [paused]);

  // A piece tapped: its name on the stage at once, its card a moment later.
  const [named, setNamed] = useState<{ key: string; id: string } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const pressPiece = useCallback((key: string, item: WardrobeItem) => {
    timers.current.forEach(clearTimeout);
    setNamed({ key, id: item.id });
    timers.current = [
      setTimeout(() => live.onOpen(key, item), OPEN_AFTER_MS),
      setTimeout(() => setNamed(current => (current?.id === item.id ? null : current)), NAME_MS)
    ];
  }, []);

  const exit = exits[index];
  const places = useMemo(() => {
    const out: number[] = [];
    for (let at = Math.max(0, index - RADIUS); at <= Math.min(count - 1, index + RADIUS); at++) out.push(at);
    return out;
  }, [index, count]);
  // «Выход 02» here is today's line-up's own order (its looks for today, 01…N), on purpose not the journal's exits.
  const stageLabel = exit ? (exit.kind === 'look' ? `${t('Выход {n}', { n: formatExit(exit.number, total) })}: ${exit.name}` : exit.kind === 'search' ? exit.note : exit.label) : '';

  return (
    <View style={styles.wrap}>
      <View ref={stageRef} style={[styles.stage, WEB_CLIP]} {...pan.panHandlers}
        onLayout={event => { const { width: w, height: h } = event.nativeEvent.layout; setStage(current => current && current.width === w && current.height === h ? current : { width: w, height: h }); measureFloor(); }}
        accessible focusable={Platform.OS === 'web'} accessibilityRole={count > 1 ? 'adjustable' : 'button'} accessibilityLabel={stageLabel}
        accessibilityValue={count > 1 ? { text: t('{n} из {count}', { n: index + 1, count }) } : undefined}
        accessibilityActions={count > 1 ? [{ name: 'activate' }, { name: 'increment' }, { name: 'decrement' }] : [{ name: 'activate' }]}
        onAccessibilityAction={event => {
          const name = event.nativeEvent.actionName;
          if (name === 'increment') moveTo(live.target + 1);
          else if (name === 'decrement') moveTo(live.target - 1);
          else if (exit) onOpen(exit.key);
        }}>
        {/* Taps: the exit in the light and its neighbours, each a band of its own, under the figure's own pieces. */}
        {stage ? lineupBands(stage.width, geometry.figureWidth, index > 0, index < count - 1).map(band => (
          <AppPressable key={`band${band.d}`} accessibilityRole="button" focusable={false} feedback={false}
            accessibilityLabel={band.d === 0 ? stageLabel : exits[index + band.d]?.label}
            onPress={() => { if (band.d !== 0) moveTo(live.target + band.d); else if (exit) onOpen(exit.key); }}
            style={[{ position: 'absolute', top: geometry.figureTop, height: geometry.figureHeight, left: band.left, width: band.right - band.left }, NO_RING]}>{null}</AppPressable>
        )) : null}
        {stage ? places.map(at => (
          <Place key={`${exits[at].key}:${reduced}`} at={at} exit={exits[at]} geometry={geometry} position={position} dim={c.neighbour}
            reduced={reduced} focused={at === index} total={total} named={named && named.key === exits[at].key ? named.id : null}
            onPiece={pressPiece} />
        )) : null}
      </View>
      <Pager exits={exits} index={index} position={position} reduced={reduced} total={total} onPick={moveTo} />
    </View>
  );
}

/** One exit on the stage, all its motion an interpolation of the stage's position on the native side. */
const Place = memo(function Place({ at, exit, geometry, position, dim, reduced, focused, total, named, onPiece }: {
  at: number; exit: LineupExit; geometry: Geometry; position: Animated.Value; dim: number; reduced: boolean; focused: boolean; total: number;
  named: string | null; onPiece: (key: string, item: WardrobeItem) => void;
}) {
  const frames = useMemo(() => lineupKeyframes(at, geometry.pitch, dim, geometry.lift, geometry.neighbourScale, reduced), [at, geometry.pitch, dim, geometry.lift, geometry.neighbourScale, reduced]);
  const motion = useMemo(() => ({
    translateX: position.interpolate({ ...frames.translateX, extrapolate: 'clamp' }),
    opacity: position.interpolate({ ...frames.opacity, extrapolate: 'clamp' }),
    translateY: frames.translateY ? position.interpolate({ ...frames.translateY, extrapolate: 'clamp' }) : null,
    scale: frames.scale ? position.interpolate({ ...frames.scale, extrapolate: 'clamp' }) : null
  }), [frames, position]);
  const { figureLeft, figureTop, figureWidth, figureHeight, height } = geometry;
  // Scaled about the floor line: a neighbour stays standing on the floor, further back.
  const pivot = figureHeight / 2;
  const transform = motion.scale && motion.translateY
    ? [{ translateX: motion.translateX }, { translateY: motion.translateY }, { translateY: pivot }, { scale: motion.scale }, { translateY: -pivot }]
    : [{ translateX: motion.translateX }];
  const piece = useCallback((item: WardrobeItem) => onPiece(exit.key, item), [exit.key, onPiece]);
  return (
    <View pointerEvents="box-none" style={[styles.plane, WEB_CLIP, { height, zIndex: focused ? 10 : 5 - Math.abs(at) }]}>
      <Animated.View pointerEvents={focused ? 'box-none' : 'none'}
        style={{ position: 'absolute', left: figureLeft, top: figureTop, width: figureWidth, height: figureHeight, opacity: motion.opacity, transform }}>
        {exit.kind === 'look' ? (
          <Figure items={exit.items} width={figureWidth} height={figureHeight} lit reflect={focused} onPiece={focused ? piece : undefined} named={named} />
        ) : exit.kind === 'search' ? (
          <SearchLight width={figureWidth} height={figureHeight} note={exit.note} />
        ) : (
          <EmptyExit width={figureWidth} height={figureHeight} number={formatExit(exit.number, total)} />
        )}
      </Animated.View>
    </View>
  );
});

/** The light searching the empty floor while the looks are put together: a slow pool, a show note. */
function SearchLight({ width, height, note }: { width: number; height: number; note: string }) {
  const c = useStageColors();
  const reduced = useReducedMotion();
  const sweep = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (reduced) { sweep.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(sweep, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      Animated.timing(sweep, { toValue: 0, duration: 5200, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      Animated.timing(sweep, { toValue: 0.5, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE })
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduced]);
  const poolWidth = width * 1.1;
  const poolHeight = poolWidth * 0.26;
  return (
    <View style={{ width, height }} accessibilityLiveRegion="polite">
      <Animated.Image source={c.show ? STAGE_IMAGES.floorPool.source : STAGE_IMAGES.contactShadow.source} resizeMode="stretch" fadeDuration={0}
        style={{ position: 'absolute', left: (width - poolWidth) / 2, top: height - poolHeight * 0.5, width: poolWidth, height: poolHeight,
          opacity: sweep.interpolate({ inputRange: [0, 0.5, 1], outputRange: c.show ? [0.55, 1, 0.55] : [0.25, 0.5, 0.25] }),
          transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.32, width * 0.32] }) }] }} />
      <View style={[styles.searchNote, { top: height * 0.56 }]}>
        <Text style={[mono(500), styles.searchText, { color: c.soft }]} numberOfLines={2}>{note}</Text>
      </View>
    </View>
  );
}

/** The place after the last exit: an empty spot of light with the next number outlined in it. */
function EmptyExit({ width, height, number }: { width: number; height: number; number: string }) {
  const spot = Math.min(width, 260);
  const tall = Math.min(height * 0.42, 150);
  return (
    <View style={{ width, height, alignItems: 'center' }}>
      <Spot width={spot} height={tall} style={{ position: 'absolute', left: (width - spot) / 2, top: height - tall }} />
      <ExitNumber value={number} outline roll={false} height={tall * 0.78} maxWidth={spot * 0.8}
        style={{ position: 'absolute', top: height - tall * 1.02, alignSelf: 'center' }} />
    </View>
  );
}

/** The exit numbers under the stage, sliding with it: the current one bright, the red dot and its label under it. */
const Pager = memo(function Pager({ exits, index, position, reduced, total, onPick }: {
  exits: LineupExit[]; index: number; position: Animated.Value; reduced: boolean; total: number; onPick: (at: number) => void;
}) {
  const t = useT();
  const c = useStageColors();
  const [width, setWidth] = useState(0);
  const pitch = pagerPitch(width || 390);
  const narrow = width > 0 && width < 340;
  // Under reduced motion the numbers do not slide: they are set where the exit in the light is.
  const shift = useMemo(() => reduced ? null : position.interpolate({ inputRange: [0, 1], outputRange: [0, -pitch], extrapolate: 'extend' }), [reduced, position, pitch]);
  if (exits.length === 0) return <View style={styles.pager} />;
  return (
    <View style={[styles.pager, WEB_CLIP]} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width ? (
        <Animated.View style={[styles.pagerRow, { left: width / 2 - pitch / 2, transform: [{ translateX: shift ?? -index * pitch }] }]}>
          {exits.map((exit, at) => {
            const near = reduced ? null : { inputRange: [at - 1, at, at + 1], outputRange: [0.3, 1, 0.3], extrapolate: 'clamp' as const };
            const on = { inputRange: [at - 0.5, at, at + 0.5], outputRange: [0, 1, 0], extrapolate: 'clamp' as const };
            const current = at === index;
            const number = formatExit(exit.number, total);
            return (
              <AppPressable key={exit.key} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: current }}
                accessibilityLabel={`${t('Выход {n}', { n: number })}: ${exit.label}`} hitSlop={4} onPress={() => onPick(at)} style={[styles.cell, { width: pitch }]}>
                <Animated.Text allowFontScaling={false} style={[display(900, number), styles.number, narrow && styles.numberNarrow,
                  { color: exit.kind === 'look' ? c.ink : c.faint, opacity: near ? position.interpolate(near) : current ? 1 : 0.3 }]}>{exit.kind === 'end' ? '＋' : number}</Animated.Text>
                <View style={styles.labelRow}>
                  <Animated.View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally, opacity: reduced ? (current ? 1 : 0) : position.interpolate(on) }]} />
                  <Animated.Text style={[mono(500), styles.label, { color: current ? c.ink : c.soft, opacity: near ? position.interpolate({ ...near, outputRange: [0.75, 1, 0.75] }) : 1 }]}
                    numberOfLines={1}>{exit.label}</Animated.Text>
                </View>
              </AppPressable>
            );
          })}
        </Animated.View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { flex: 1, minHeight: 170 + PAGER_HEIGHT },
  // The stage runs edge to edge; it is the one flexible child of a screen of fixed height.
  stage: { flex: 1, minHeight: 170, marginHorizontal: -16, overflow: 'hidden' },
  plane: { position: 'absolute', top: 0, left: 0, right: 0 },
  searchNote: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 8 },
  searchText: { fontSize: 10, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase', textAlign: 'center' },
  pager: { height: PAGER_HEIGHT, marginHorizontal: -16, overflow: 'hidden' },
  pagerRow: { position: 'absolute', top: 2, flexDirection: 'row' },
  cell: { alignItems: 'center', height: PAGER_HEIGHT - 4, paddingTop: 2 },
  number: { fontSize: 30, lineHeight: 32, height: 32, letterSpacing: -1.6 },
  numberNarrow: { fontSize: 27, lineHeight: 30, height: 30 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5, maxWidth: '100%', paddingHorizontal: 4 },
  dot: { width: 5, height: 5, borderRadius: 2.5, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  label: { flexShrink: 1, fontSize: 9, lineHeight: 12, letterSpacing: 1.1, textTransform: 'uppercase' }
});
