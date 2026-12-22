import type { ViewInstance } from 'react-native';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { selectionHaptic } from '../../services/haptics';
import { AppPressable } from '../AppPressable';
import { STAGE_IMAGES } from '../stage/images';
import { Spot } from '../stage/Spot';
import { useStageScene } from '../stage/StageBackdrop';
import { useStageColors } from '../stage/tokens';
import { rubberBand } from '../studio/railMotion';
import { font, useReducedMotion } from '../studio/studio';
import { Board } from './Board';
import { lineupGeometry, lineupKeyframes, lineupSnap } from './board';

const NATIVE = Platform.OS !== 'web';
/** On the web `hidden` is still a scroll container: a click on a figure half off the stage would scroll the stage. */
const WEB_CLIP = Platform.OS === 'web' ? ({ overflow: 'clip' } as unknown as ViewStyle) : null;
const NO_RING = Platform.OS === 'web' ? ({ outlineWidth: 0, outlineStyle: 'none' } as unknown as ViewStyle) : null;
/** Exits mounted each side of the one in the light (only a swipe shows the next one: nothing peeks at the edges). */
const RADIUS = 1;
export const PAGER_HEIGHT = 28;

/** One exit of the line-up: a look (its pieces), the light still searching, or the empty place after the last. */
export type LineupExit =
  | { key: string; kind: 'look'; number: number; label: string; items: WardrobeItem[]; name: string; named?: string | null }
  | { key: string; kind: 'search'; number: number; label: string; note: string }
  | { key: string; kind: 'end'; number: number; label: string };

type Geometry = ReturnType<typeof lineupGeometry>;

type Props = {
  exits: LineupExit[];
  /** The exit in the light. */
  index: number;
  /** Another exit came into the light (a swipe, a tap on a neighbour or a number). */
  onFocus: (key: string) => void;
  /** The exit in the light tapped: its card; with a piece when a cell of its board was tapped. */
  onOpen: (key: string, item?: WardrobeItem) => void;
  /** Said under the stage: «2 из 3». */
  caption: string;
  /** Something covers the stage (a sheet): no keys. */
  paused?: boolean;
};

/**
 * Today's line-up: the exit in the light as its board («Разворот»: every piece in its own equal cell, the piece the
 * stylist names with the red dot), filling the stage; a horizontal swipe brings the next board in and snaps (native
 * driver; a cross-fade under reduced motion). Under it, in plain words, where we are («2 из 3»). A tapped cell opens the
 * exit's card on that piece; the stage around the cells opens the card.
 *
 * The stage's position is one number on the native side: the list index of the exit in the light. Only a new exit
 * coming nearest re-renders anything.
 */
export function LineUp({ exits, index, onFocus, onOpen, caption, paused }: Props) {
  const t = useT();
  const c = useStageColors();
  const reduced = useReducedMotion();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const short = windowHeight < 640;
  const [stage, setStage] = useState<{ width: number; height: number } | null>(null);
  const geometry = useMemo(() => lineupGeometry(stage?.width ?? windowWidth, stage?.height ?? 0), [stage, windowWidth]);
  const count = exits.length;

  // The light's floor meets the board's foot.
  const stageRef = useRef<ViewInstance>(null);
  const [floorShare, setFloorShare] = useState<number | undefined>(undefined);
  useStageScene({ light: 'spot', floor: floorShare });
  const measureFloor = () => stageRef.current?.measureInWindow((_x: number, y: number, _w: number, h: number) => {
    if (h > 0 && windowHeight > 0) setFloorShare(Math.min(0.95, (y + h) / windowHeight));
  });

  const position = useRef(new Animated.Value(index)).current;
  const live = useRef({ exits, index, reduced, pitch: geometry.pitch, onFocus, onOpen, now: index, target: index, drag: null as null | { base: number; grab: number; dx: number; origin: number }, dragEnded: 0 }).current;
  // A tap is never the end of a drag (on the web the release still clicks what is under the finger).
  const justDragged = () => Date.now() - live.dragEnded < 350;
  live.exits = exits;
  live.reduced = reduced;
  live.pitch = Math.max(1, geometry.pitch);
  live.onFocus = onFocus;
  live.onOpen = onOpen;

  // Whichever exit is nearest comes into the light with a tick. The screen hears of it (onFocus re-renders the whole
  // screen: the line under the stage, the buttons) only once the finger has let go: told at mid-drag, that re-render
  // stalled the finger's frames right at the half-way point, and the stage seemed to stick there.
  const told = useRef(index);
  const tell = (at: number) => {
    if (at === told.current || !live.exits[at]) return;
    told.current = at;
    live.onFocus(live.exits[at].key);
  };
  const arrive = (value: number) => {
    live.now = value;
    if (!live.exits.length) return;
    const nearest = Math.max(0, Math.min(live.exits.length - 1, Math.round(value)));
    if (nearest !== live.index) {
      live.index = nearest;
      selectionHaptic();
    }
    // Landing: told when the stage is nearly there (the last of the spring is too small to stall).
    if (!live.drag && Math.abs(value - live.target) < 0.12) tell(live.target);
  };
  useEffect(() => {
    // Under the finger JS knows the position better than the native side's late reports of the last spring.
    const id = position.addListener(({ value }) => { if (!live.drag) arrive(value); });
    return () => position.removeListener(id);
  }, []);
  useEffect(() => { if (NATIVE) Animated.timing(position, { toValue: live.index, duration: 0, useNativeDriver: true }).start(); }, []);

  const runTo = useCallback((target: number, velocity = 0) => {
    live.target = target;
    const animation = live.reduced
      ? Animated.timing(position, { toValue: target, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE })
      // Close to critically damped: it carries the flick's momentum and settles on the exit without a wobble.
      : Animated.spring(position, { toValue: target, velocity, stiffness: 180, damping: 26, mass: 1, overshootClamping: false, restSpeedThreshold: 0.01, restDisplacementThreshold: 0.002, useNativeDriver: NATIVE });
    animation.start(({ finished }) => { if (finished) { live.now = target; tell(target); } });
  }, []);
  const moveTo = useCallback((to: number) => {
    const target = Math.max(0, Math.min(live.exits.length - 1, to));
    if (target === live.target && Math.abs(live.now - target) < 0.01) return;
    runTo(target);
  }, []);

  // A new list (an exit put aside, the ideas arriving): the stage stands where the exit in the light now is. A finger
  // still on it carries on from there.
  const listKey = exits.map(exit => exit.key).join('|');
  useLayoutEffect(() => {
    position.stopAnimation();
    live.index = live.now = live.target = told.current = index;
    position.setValue(index);
    if (live.drag) { live.drag.base = index + (live.drag.dx - live.drag.grab) / live.pitch; live.drag.origin = index; }
  }, [listKey]);
  // The exit chosen from outside (a number of the pager): the stage moves there.
  useEffect(() => { told.current = index; if (index !== live.target) { live.index = index; runTo(index); } }, [index]);

  const land = (dx: number, velocityX: number) => {
    const drag = live.drag;
    live.drag = null;
    if (!drag) return;
    live.dragEnded = Date.now();
    const max = live.exits.length - 1;
    if (live.reduced) {
      // Nothing followed the finger: a clear swipe steps one exit, and the exits cross-fade.
      if (Math.abs(dx) > 36 || Math.abs(velocityX) > 0.3) runTo(Math.max(0, Math.min(max, live.target + (dx < 0 ? 1 : -1))));
      return;
    }
    const target = lineupSnap({ position: Math.min(max, Math.max(0, live.now)), origin: drag.origin, velocityX, max });
    // The finger's speed carries on into the spring (in exits a second), so a flick never slows down before it lands.
    runTo(target, Math.max(-12, Math.min(12, -velocityX * 1000 / live.pitch)));
  };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
    // Taken before a piece or a band (pressables under the finger) can hold on to it.
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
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

  // A cell tapped: the exit's card, on that piece (never the end of a drag).
  const pressPiece = useCallback((key: string, item: WardrobeItem) => {
    if (justDragged()) return;
    live.onOpen(key, item);
  }, []);

  const exit = exits[index];
  const places = useMemo(() => {
    const out: number[] = [];
    for (let at = Math.max(0, index - RADIUS); at <= Math.min(count - 1, index + RADIUS); at++) out.push(at);
    return out;
  }, [index, count]);
  const stageLabel = exit ? (exit.kind === 'look' ? `${exit.name}. ${caption}` : exit.kind === 'search' ? exit.note : exit.label) : '';

  return (
    <View style={[styles.wrap, short && styles.wrapShort]}>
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
        {/* A tap on the stage around the cells: the card of the exit in the light. */}
        {stage && exit?.kind === 'look' ? (
          <AppPressable accessibilityRole="button" focusable={false} feedback={false} accessibilityLabel={stageLabel}
            onPress={() => { if (justDragged()) return; onOpen(exit.key); }}
            style={[StyleSheet.absoluteFill, NO_RING]}>{null}</AppPressable>
        ) : null}
        {stage ? places.map(at => (
          <Place key={`${exits[at].key}:${reduced}`} at={at} exit={exits[at]} geometry={geometry} position={position} dim={c.neighbour}
            reduced={reduced} focused={at === index} onPiece={pressPiece} />
        )) : null}
      </View>
      <Caption text={caption} />
    </View>
  );
}

/** One exit on the stage, all its motion an interpolation of the stage's position on the native side. */
const Place = memo(function Place({ at, exit, geometry, position, dim, reduced, focused, onPiece }: {
  at: number; exit: LineupExit; geometry: Geometry; position: Animated.Value; dim: number; reduced: boolean; focused: boolean;
  onPiece: (key: string, item: WardrobeItem) => void;
}) {
  const frames = useMemo(() => lineupKeyframes(at, geometry.pitch, dim, reduced), [at, geometry.pitch, dim, reduced]);
  const motion = useMemo(() => ({
    translateX: position.interpolate({ ...frames.translateX, extrapolate: 'clamp' }),
    opacity: position.interpolate({ ...frames.opacity, extrapolate: 'clamp' })
  }), [frames, position]);
  const { boardLeft, boardTop, boardWidth, boardHeight, height } = geometry;
  const piece = useCallback((item: WardrobeItem) => onPiece(exit.key, item), [exit.key, onPiece]);
  return (
    <View pointerEvents="box-none" style={[styles.plane, WEB_CLIP, { height, zIndex: focused ? 10 : 5 - Math.abs(at) }]}>
      <Animated.View pointerEvents={focused ? 'box-none' : 'none'}
        style={{ position: 'absolute', left: boardLeft, top: boardTop, width: boardWidth, height: boardHeight, opacity: motion.opacity, transform: [{ translateX: motion.translateX }] }}>
        {exit.kind === 'look' ? (
          <Board items={exit.items} width={boardWidth} height={boardHeight} onPiece={focused ? piece : undefined} named={exit.named} />
        ) : exit.kind === 'search' ? (
          <SearchLight width={boardWidth} height={boardHeight} />
        ) : (
          <EmptyExit width={boardWidth} height={boardHeight} />
        )}
      </Animated.View>
    </View>
  );
});

/** The light searching the empty floor while the looks are put together: a slow pool (the words are said under the stage). */
function SearchLight({ width, height }: { width: number; height: number }) {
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
    <View style={{ width, height }}>
      <Animated.Image source={c.show ? STAGE_IMAGES.floorPool.source : STAGE_IMAGES.contactShadow.source} resizeMode="stretch" fadeDuration={0}
        style={{ position: 'absolute', left: (width - poolWidth) / 2, top: height - poolHeight * 0.5, width: poolWidth, height: poolHeight,
          opacity: sweep.interpolate({ inputRange: [0, 0.5, 1], outputRange: c.show ? [0.55, 1, 0.55] : [0.25, 0.5, 0.25] }),
          transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.32, width * 0.32] }) }] }} />
    </View>
  );
}

/** The place after the last exit: an empty spot of light where more could stand (what is missing is said under it). */
function EmptyExit({ width, height }: { width: number; height: number }) {
  const spot = Math.min(width, 240);
  const tall = Math.min(height * 0.3, 110);
  return (
    <View style={{ width, height }}>
      <Spot width={spot} height={tall} style={{ position: 'absolute', left: (width - spot) / 2, top: height - tall }} />
    </View>
  );
}

/** Under the stage: where the line-up is, in plain words («2 из 3»), and nothing else. */
function Caption({ text }: { text: string }) {
  const c = useStageColors();
  return (
    <View style={styles.caption}>
      <Text style={[font('regular'), styles.captionText, { color: c.soft }]} numberOfLines={1}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minHeight: 170 + PAGER_HEIGHT },
  // A phone of 568 pt with a line over the stage (the stylist unavailable): the board gives way before the buttons do.
  wrapShort: { minHeight: 130 + PAGER_HEIGHT },
  // The stage runs edge to edge; it is the one flexible child of a screen of fixed height.
  stage: { flex: 1, minHeight: 130, marginHorizontal: -20, overflow: 'hidden' },
  plane: { position: 'absolute', top: 0, left: 0, right: 0 },
  caption: { height: 28, justifyContent: 'center', alignItems: 'center' },
  captionText: { fontSize: 14, lineHeight: 19 }
});
