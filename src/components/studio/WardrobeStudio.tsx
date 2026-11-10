import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Image, PanResponder, Platform, ScrollView, StyleProp, StyleSheet, Text, TextInput, View, ViewStyle, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Layers, LayoutGrid, LucideIcon, PersonStanding, Plus, Search } from 'lucide-react-native';
import { SheetFlatList } from '../ui/FormScrollView';
import { PILL_EDGE, PillButton, pillColors } from '../ui/PillButton';
import { WardrobeItem } from '../../data/mock';
import { PAPERS, PaperName, RADII } from '../../constants/theme';
import { useT } from '../../constants/i18n';
import { useTheme } from '../../constants/ThemeContext';
import { selectionHaptic } from '../../services/haptics';
import { AppPressable } from '../AppPressable';
import { FloorShadow, FULL_FRAME, GarmentImage, usePieceAspect } from './Garment';
import { paperFor } from './paper';
import { PaperSurface, useGround } from './PaperBackdrop';
import { centreTick, copyOffset, depthKeyframes, ECHO_DISCARD_MS, echoCounts, fitBox, mod, nearestCopy, nearestPlace, neighbourIndex, offsetToCopy, railBounds, railWindow, recentred, rubberBand, shortestDelta, showcaseGeometry, snapTarget, nextSpinPhase, SpinPhase, stageFollow, stageNameSize, stageSkip, stripLoops, stripMiddle, stripReturn, stripRun, stripShift, stripTick, STRIP_GLIDE_BACK, THUMB_PITCH, WINDOW_RADIUS, wordFitSize } from './railMotion';
import { font, serif, SHEET_CLOSE_MS, useReducedMotion, useScreenReader } from './studio';
import { useStudioPaper } from './StudioBackdrop';
import { canTryOn } from '../onboarding/firstLookLogic';
import { StudioSheet } from './StudioSheet';

const NATIVE = Platform.OS !== 'web';
const PERSPECTIVE = 900;
/** How much the centre piece grows under a finger, and how far it drifts up at rest. */
const LIFT = 0.03;
const FLOAT_PX = 4;
const TICK_GAP_MS = 40;
/** The contact shadow at its darkest, in the paper's own shade. */
const SHADOW_OPACITY = 0.46;
/** A cut-out's shape comes in a moment; one that can't be measured stands in a square box after this long. */
const SHAPE_WAIT_MS = 800;
const PIECE_FADE_MS = 140;
/** A little slower than iOS's own 0.998: a hard flick glides on and comes to rest unhurried. */
const STRIP_DECELERATION = 0.8;
/** No scroll event for this long and no finger: the strip has stopped, however it came to. */
const STRIP_IDLE_MS = 140;
/** In native momentum its end is what counts, a slow tail reports rarely; this much silence only guards against an end that never comes. */
const STRIP_MOMENTUM_SILENCE_MS = 1500;
const AUTO_SCROLL_MS = 500;
/** The row's little papers, and how far the one in focus is lifted off the screen's paper. */
const THUMB = 56;
const THUMB_LIFT = 5;
/** «Все вещи»: the gap between the papers of the rack. */
const RACK_GAP = 12;

type Geometry = ReturnType<typeof showcaseGeometry>;
type StripSpin = { shift: number; slip: number; lastPlace: number; lastAt: number; lastSkip: number; speed: number; tickPlace: number; dragging: boolean; aligning: boolean; momentum: boolean; phase: SpinPhase };

const AnimatedNumberList = Animated.FlatList as unknown as typeof FlatList<number>;

/** The contact shadow's colour on a paper: its shade; on the plain page, a neutral black. */
const shadeOf = (paper: PaperName | null) => (paper ? PAPERS[paper].shade : '#000000');

/**
 * A round icon button that takes the colours of the ground it stands on, as PillButton does: «+» (primary: an ink disc,
 * a white one on cobalt, cherry, chocolate or black) and ✕ (secondary: an outline in the ground's ink).
 */
export function RoundButton({ icon: Icon, label, onPress, disabled, variant = 'secondary', paper, style }: { icon: LucideIcon; label: string; onPress?: () => void; disabled?: boolean;
  variant?: 'primary' | 'secondary'; paper?: PaperName | null; style?: StyleProp<ViewStyle> }) {
  const { isDark } = useTheme();
  const ground = useGround();
  const colors = pillColors(variant, isDark, paper !== undefined ? paper : ground.paper);
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled} onPress={onPress} hitSlop={4}
      style={[styles.round, { backgroundColor: colors.fill, borderWidth: colors.edge ? PILL_EDGE : 0, borderColor: colors.edge || 'transparent', opacity: disabled ? 0.4 : 1 }, style]}>
      <Icon size={20} strokeWidth={1.7} color={colors.ink} />
    </AppPressable>
  );
}

/**
 * FLAT_PLANE (`styles.flatPlane`): why the stage's children each stand in a flat clipping view of their own.
 * iOS sorts sibling layers in depth by their real 3D geometry, and cuts them where they cross; RN's zIndex only orders
 * subviews, it sets no layer zPosition. A slot turning about its middle goes through z = 0 along its centre line,
 * and a neighbour turning the other way crosses it: a straight seam down a piece during any swipe, gone at rest.
 * A layer that clips flattens what is inside it into its own plane, so the planes in the sorted context are all z = 0, in order.
 */

/** The piece itself, left alone by the depth: it drifts up with the float. */
const SlotPiece = memo(function SlotPiece({ at, item, aspect, width, height, left, top, up, onPress }: { at: number; item?: WardrobeItem; aspect: number | null | undefined; width: number; height: number; left: number; top: number; up: Animated.AnimatedMultiplication | null; onPress: (at: number) => void }) {
  return (
    <Animated.View pointerEvents="box-none" style={{ position: 'absolute', left, top, width, height, transform: up ? [{ translateY: up }] : [] }}>
      <AppPressable accessible={false} onPress={() => onPress(at)} style={{ width, height }}>
        <GarmentImage item={item} print aspect={aspect} frame={FULL_FRAME} style={{ width, height }} />
      </AppPressable>
    </Animated.View>
  );
});

type SlotProps = {
  at: number;
  item?: WardrobeItem;
  geometry: Geometry;
  position: Animated.Value;
  lift: Animated.Value;
  floatY: Animated.AnimatedInterpolation<number>;
  depth: number;
  reduced: boolean;
  /** The shade of the paper the pieces stand on: their contact shadows. */
  shade: string;
  onPress: (at: number) => void;
};

/**
 * One place in the showcase. Everything it does between renders is an interpolation of the position on the
 * native side, so a finger moving costs no React work. It turns and scales about its foot, so the piece and its
 * shadow stay joined at the floor; every category does the same.
 *
 * The turning view is the only child of a flat clipping view (see FLAT_PLANE above).
 */
const ShowcaseSlot = memo(function ShowcaseSlot({ at, item, geometry, position, lift, floatY, depth, reduced, shade, onPress }: SlotProps) {
  const { width: room, height: tallest, floor, top, pitch, stageWidth } = geometry;
  const uri = item?.imageUri;
  const aspect = usePieceAspect(item);
  const box = fitBox(aspect, room, tallest);
  // A piece of a shape not known yet waits out of sight rather than standing square and then jumping.
  const shapePending = Boolean(uri && aspect === undefined);
  const shown = useRef(new Animated.Value(shapePending ? 0 : 1)).current;
  useEffect(() => {
    const appear = () => {
      if (reduced) shown.setValue(1);
      else Animated.timing(shown, { toValue: 1, duration: PIECE_FADE_MS, useNativeDriver: NATIVE }).start();
    };
    if (!shapePending) { appear(); return; }
    shown.setValue(0);
    const timer = setTimeout(appear, SHAPE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [shapePending, uri, reduced]);
  // The slot: the room above the floor line, and under it the room of the contact shadow.
  const height = tallest + floor;
  // From the slot's centre to the floor line.
  const pivot = tallest - height / 2;
  const motion = useMemo(() => {
    const frames = depthKeyframes(at, pitch, reduced);
    const translateX = position.interpolate(frames.translateX);
    const opacity = position.interpolate({ ...frames.opacity, extrapolate: 'clamp' });
    if (!frames.rotateY || !frames.scale || !frames.rise) return { translateX, opacity, deep: null };
    const focus = position.interpolate({ ...frames.focus, extrapolate: 'clamp' });
    const up = Animated.multiply(focus, floatY);
    return {
      translateX, opacity,
      deep: {
        scale: Animated.add(position.interpolate({ ...frames.scale, extrapolate: 'clamp' }), Animated.multiply(focus, lift)),
        rise: position.interpolate({ ...frames.rise, extrapolate: 'clamp' }),
        rotateY: position.interpolate({ ...frames.rotateY, extrapolate: 'clamp' }),
        up,
        // As the piece drifts up its shadow draws in and pales; it spreads again as the piece settles.
        shadowScale: up.interpolate({ inputRange: [-FLOAT_PX, 0], outputRange: [0.9, 1], extrapolate: 'clamp' }),
        shadowOpacity: up.interpolate({ inputRange: [-FLOAT_PX, 0], outputRange: [0.72, 1], extrapolate: 'clamp' })
      }
    };
  }, [at, pitch, reduced, position, lift, floatY]);
  const { deep } = motion;
  const transform = deep
    ? [{ perspective: PERSPECTIVE }, { translateX: motion.translateX }, { translateY: deep.rise }, { translateY: pivot }, { scale: deep.scale }, { rotateY: deep.rotateY }, { translateY: -pivot }]
    : [{ translateX: motion.translateX }];
  // A soft ellipse a little wider than a narrow piece's foot, a little narrower than a wide one.
  const shadowWidth = Math.round(Math.max(box.width * 0.8, room * 0.42));
  const shadowHeight = Math.round(floor * 0.95);
  return (
    <View collapsable={false} pointerEvents="box-none" style={[styles.flatPlane, { zIndex: depth }]}>
    <Animated.View pointerEvents="box-none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', top, left: (stageWidth - room) / 2, width: room, height, opacity: motion.opacity, transform }}>
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { opacity: shown }]}>
        {item ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: (room - shadowWidth) / 2, top: tallest - Math.round(floor * 0.3), width: shadowWidth, height: shadowHeight,
            opacity: deep ? deep.shadowOpacity : 1, transform: deep ? [{ scaleX: deep.shadowScale }] : [] }}>
            <FloorShadow width={shadowWidth} height={shadowHeight} color={shade} opacity={SHADOW_OPACITY} />
          </Animated.View>
        ) : null}
        <SlotPiece at={at} item={item} aspect={aspect} width={box.width} height={box.height} left={(room - box.width) / 2} top={tallest - box.height} up={deep ? deep.up : null} onPress={onPress} />
      </Animated.View>
    </Animated.View>
    </View>
  );
});

/**
 * One cell of the strip: the piece on its own little paper. In a looping strip how much it is the chosen one comes straight
 * from the scroll offset on the native side: the lift, its shadow and the ink ring glide with no React work, however fast
 * the strip goes. A strip that stands still passes a number.
 */
const StripThumb = memo(function StripThumb({ entry, at, on, selected, ring, shade, onPick }: { entry: WardrobeItem; at: number; on: Animated.AnimatedInterpolation<number> | number; selected: boolean; ring: string; shade: string; onPick: (at: number) => void }) {
  const raised = useMemo(() => typeof on === 'number' ? -THUMB_LIFT * on : on.interpolate({ inputRange: [0, 1], outputRange: [0, -THUMB_LIFT] }), [on]);
  const paper = PAPERS[paperFor(entry)].hex;
  return (
    <Animated.View style={[styles.thumbCell, { transform: [{ translateY: raised }] }]}>
      <AppPressable accessibilityRole="button" accessibilityLabel={entry.name} accessibilityState={{ selected }}
        onPress={() => onPick(at)} style={styles.thumbPress}>
        <Animated.View pointerEvents="none" style={[styles.thumbShadow, { backgroundColor: paper, shadowColor: shade, opacity: on }]} />
        <Animated.View pointerEvents="none" style={[styles.thumbRing, { borderColor: ring, opacity: on }]} />
        <View style={[styles.thumb, { backgroundColor: paper }]}>
          <GarmentImage item={entry} print printBorder={2} style={styles.thumbImage} />
        </View>
      </AppPressable>
    </Animated.View>
  );
});

const LoopThumb = memo(function LoopThumb({ entry, at, scrollX, viewWidth, selected, ring, shade, onPick }: { entry: WardrobeItem; at: number; scrollX: Animated.Value; viewWidth: number; selected: boolean; ring: string; shade: string; onPick: (at: number) => void }) {
  const on = useMemo(() => {
    const centre = copyOffset(at, viewWidth);
    return scrollX.interpolate({ inputRange: [centre - THUMB_PITCH, centre, centre + THUMB_PITCH], outputRange: [0, 1, 0], extrapolate: 'clamp' });
  }, [at, scrollX, viewWidth]);
  return <StripThumb entry={entry} at={at} on={on} selected={selected} ring={ring} shade={shade} onPick={onPick} />;
});

/**
 * One piece of «Все вещи»: its own paper (flat colour, the sweep and the grain), the piece standing on the rack's floor line
 * with its shadow, and its name under the paper in the serif. A rack of colour, read like a lookbook.
 */
const RackTile = memo(function RackTile({ entry, width, onPick }: { entry: WardrobeItem; width: number; onPick: (entry: WardrobeItem) => void }) {
  // On the sheet: the theme's ink, whatever paper the screen behind it is on.
  const { ink } = useGround();
  const paper = paperFor(entry);
  const height = Math.round(width * 1.22);
  const aspect = usePieceAspect(entry);
  const box = fitBox(aspect, width * 0.74, height * 0.72);
  const floorY = Math.round(height * 0.86);
  const shadowWidth = Math.round(Math.max(box.width * 0.86, width * 0.36));
  // A long word («плиссированная» on a narrow phone) sets the name a little smaller rather than breaking it.
  const nameSize = wordFitSize(entry.name, width, 17);
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={entry.name} onPress={() => onPick(entry)} style={{ width }}>
      <View style={[styles.rackPaper, { height }]}>
        <PaperSurface paper={paper} />
        <View pointerEvents="none" style={{ position: 'absolute', top: floorY - 7, left: (width - shadowWidth) / 2 }}>
          <FloorShadow width={shadowWidth} height={16} color={PAPERS[paper].shade} opacity={0.3} />
        </View>
        {/* Until its shape is known (or if it never can be) the piece stands in a square box: never an empty paper. */}
        <View style={{ position: 'absolute', top: floorY - box.height, left: (width - box.width) / 2 }}>
          <GarmentImage item={entry} print aspect={aspect} frame={FULL_FRAME} style={{ width: box.width, height: box.height }} />
        </View>
      </View>
      <Text style={[serif('regular'), styles.rackName, { fontSize: nameSize, lineHeight: nameSize + 4, color: ink }]} numberOfLines={3}>{entry.name}</Text>
    </AppPressable>
  );
});

/**
 * The status bar over the paper: light over cobalt, cherry and chocolate, dark over the light papers, in either theme.
 * Mounted a moment after the app's own bar, so this one counts while the wardrobe is on screen.
 */
function PaperStatusBar({ light }: { light: boolean }) {
  const [after, setAfter] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setAfter(true), 0); return () => clearTimeout(timer); }, []);
  if (!after || Platform.OS === 'web') return null;
  const style = light ? 'light' : 'dark';
  return <StatusBar key={style} style={style} />;
}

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
  /** Something covers the showcase (the piece's card): it stops breathing meanwhile. */
  paused?: boolean;
};

/**
 * The wardrobe as a studio: the screen is the paper of the piece in focus, which floats on it over its own soft shadow;
 * its neighbours turn away and recede, quieter, and as you swipe the next piece's paper fades in over the screen
 * (StudioBackdrop). Tap the row below to go to one. «Все вещи» opens everything as a rack of papers with search; a piece
 * tapped there opens its card.
 *
 * The rail's position is one number in pieces on the native side. `rail.center` is the whole place nearest to
 * it, moved on only when another piece becomes nearest; that and nothing else re-renders this screen in motion.
 */
export function WardrobeStudio({ items, sections, onOpen, onAdd, onTryOn, onStyleWith, addDisabled, paused, focusItemId }: Props) {
  const t = useT();
  const { isDark, colors } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const reduced = useReducedMotion();
  const screenReader = useScreenReader();
  // The paper the screen stands on, and its inks: they change halfway through the paper's fade, never white on butter.
  const ground = useGround();
  const [section, setSection] = useState('Все');
  const [rail, setRail] = useState<{ id: string | null; center: number }>({ id: items[0]?.id ?? null, center: 0 });
  const [allOpen, setAllOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [stageHeight, setStageHeight] = useState(0);
  // 'fast' strips the stage to the piece and its neighbours and holds the paper; 'tail' has them back but leaves the row's state for the rest.
  const [spinPhase, setSpinPhase] = useState<SpinPhase>('calm');
  const spinning = spinPhase === 'fast';
  const atRest = spinPhase === 'calm';

  const present = useMemo(() => sections.filter(name => items.some(item => item.section === name)), [items, sections]);
  const list = useMemo(() => section === 'Все' ? items : items.filter(item => item.section === section), [items, section]);
  const count = list.length;
  const center = rail.center;
  // The focused piece gone from the same list: its neighbour steps in, the rail doesn't run back to the first.
  const place = useRef({ section, index: 0 });
  const focused = list.findIndex(item => item.id === rail.id);
  const index = focused >= 0 ? focused : place.current.section === section ? neighbourIndex(place.current.index, count) : 0;
  place.current = { section, index };
  const item = list[index];
  const focusId = item?.id ?? null;
  useEffect(() => { if (focusId !== rail.id) setRail(current => ({ ...current, id: focusId })); }, [focusId, rail.id]);
  // The last piece of a section gone: back to everything rather than to an empty stage with no way to name it.
  useEffect(() => { if (section !== 'Все' && !present.includes(section)) setSection('Все'); }, [present, section]);

  // The screen takes the paper of the piece in focus. A fast spin holds it: colours flashing past would fight; it follows once the strip slows.
  const focusPaper = item ? paperFor(item) : null;
  const heldPaper = useRef(focusPaper);
  if (!spinning) heldPaper.current = focusPaper;
  useStudioPaper(heldPaper.current);
  const shade = shadeOf(ground.paper);

  const position = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const floatY = useRef(float.interpolate({ inputRange: [0, 1], outputRange: [0, -FLOAT_PX] })).current;
  const textFade = useRef(new Animated.Value(1)).current;
  const stripRef = useRef<FlatList<number>>(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const geometry = useMemo(() => showcaseGeometry(stageHeight, width, reduced), [stageHeight, width, reduced]);

  // What gesture handlers, created once, read: updated in place by a move so that the next one, even before
  // React has rendered, already counts from it.
  const live = useRef({
    list, index, center, reduced, pitch: geometry.pitch, onOpen,
    now: 0, staleUntil: 0, target: 0, lastTick: 0, lastTickAt: 0, run: 0,
    drag: null as null | { base: number; grab: number; dx: number; origin: number },
    /** The strip under a finger or in its momentum: it drives the rail, until it rests. */
    spin: null as null | StripSpin,
    width, loops: false, stripCopy: 0, stripX: 0, stripHeld: false, autoUntil: 0, stripTimer: null as null | ReturnType<typeof setTimeout>, tickAt: 0
  }).current;
  live.list = list;
  live.index = index;
  live.center = center;
  live.reduced = reduced;
  live.pitch = geometry.pitch;
  live.onOpen = onOpen;
  live.width = width;

  const bounds = () => railBounds(live.center, live.index, live.list.length);

  // Whichever piece is nearest becomes the focus, and a piece arriving at the centre ticks.
  const arrive = (value: number) => {
    live.now = value;
    if (!live.list.length) return;
    const { min, max } = bounds();
    const nearest = nearestPlace(value, min, max);
    if (nearest !== live.center) {
      const nextIndex = mod(live.index + nearest - live.center, live.list.length);
      live.index = nextIndex;
      live.center = nearest;
      setRail({ id: live.list[nextIndex].id, center: nearest });
    }
    if (live.spin) return;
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
      if (echoCounts({ dragging: live.drag !== null || live.spin !== null, now: Date.now(), staleUntil: live.staleUntil })) arrive(value);
    });
    return () => position.removeListener(id);
  }, []);

  // Hand the values to the native side at once, so the very first drag frame is already drawn there.
  useEffect(() => {
    if (!NATIVE) return;
    Animated.timing(position, { toValue: 0, duration: 0, useNativeDriver: true }).start();
    Animated.timing(lift, { toValue: 0, duration: 0, useNativeDriver: true }).start();
    Animated.timing(float, { toValue: 0, duration: 0, useNativeDriver: true }).start();
  }, []);

  // Under a finger the centre piece comes up a little to meet it, and settles when it lets go.
  const raise = (up: boolean) => {
    if (live.reduced) return;
    Animated.spring(lift, { toValue: up ? LIFT : 0, stiffness: 320, damping: up ? 26 : 20, mass: 1, useNativeDriver: NATIVE }).start();
  };

  const runTo = useCallback((target: number, velocity: number) => {
    live.target = target;
    const animation = live.reduced
      ? Animated.timing(position, { toValue: target, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE })
      : Animated.spring(position, { toValue: target, velocity, stiffness: 260, damping: 30, mass: 1, restSpeedThreshold: 0.005, restDisplacementThreshold: 0.001, useNativeDriver: NATIVE });
    animation.start();
  }, []);

  /** Moves along the rail by whole pieces from wherever it is already heading: taps and keys pile up, none is lost. */
  const moveBy = useCallback((delta: number) => {
    if (!live.list.length || !delta) return;
    dropStrip();
    const { min, max } = bounds();
    const target = Math.min(max, Math.max(min, live.target + delta));
    if (target === live.target) return;
    const direction = Math.sign(delta);
    const from = Math.round(live.now);
    if (Math.abs(target - from) <= WINDOW_RADIUS) { runTo(target, 0); return; }
    // Too far to fly past every piece: start two places short of it, the last stretch is the slide people see.
    const landing = mod(live.index + target - live.center, live.list.length);
    const start = mod(landing - 2 * direction, live.list.length);
    discardEchoes();
    position.stopAnimation();
    live.index = start;
    live.center = from;
    live.lastTick = from;
    live.now = from;
    setRail({ id: live.list[start].id, center: from });
    position.setValue(from);
    runTo(from + 2 * direction, 0);
  }, []);

  // A thumbnail tapped: in a looping strip that copy of it, the one the finger is on, whichever way is shorter.
  const pickThumb = useCallback((at: number) => {
    if (live.spin) return;
    const heading = live.target - live.center;
    if (live.loops) moveBy(at - (live.stripCopy + heading));
    else moveBy(shortestDelta(mod(live.index + heading, live.list.length), at, live.list.length));
  }, []);

  const pressSlot = useCallback((at: number) => {
    if (at !== live.center) { moveBy(at - live.target); return; }
    const piece = live.list[live.index];
    if (piece) live.onOpen(piece);
  }, []);

  // A new list (section, added or removed piece) or a piece chosen from the grid: the rail stops where it is
  // and the focused piece is simply there, nothing flies across it.
  const settle = () => {
    endSpin();
    discardEchoes();
    position.stopAnimation();
    position.setValue(live.center);
    // The strip may be anywhere by now: whatever follows it counts from where it really is.
    if (live.loops) live.stripCopy = Math.round(offsetToCopy(live.stripX, live.width));
    live.now = live.target = live.lastTick = live.center;
  };
  const listKey = useMemo(() => list.map(entry => entry.id).join('|'), [list]);
  useLayoutEffect(settle, [listKey]);
  /** That piece in focus, among everything: nothing flies across the stage to it. */
  const bringIn = (id: string) => { setSection('Все'); settle(); setRail(current => ({ ...current, id })); };
  // A piece the queue just put in the wardrobe, once it is in the list; only once, the rail is the person's again after it.
  const broughtIn = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!focusItemId || broughtIn.current === focusItemId || !items.some(entry => entry.id === focusItemId)) return;
    broughtIn.current = focusItemId;
    bringIn(focusItemId);
  }, [focusItemId, items]);

  const clearStripTimer = () => { if (live.stripTimer) { clearTimeout(live.stripTimer); live.stripTimer = null; } };
  const endSpin = () => {
    clearStripTimer();
    live.spin = null;
    setSpinPhase('calm');
  };
  const scrollStrip = (copy: number, animated: boolean) => {
    live.stripCopy = copy;
    live.autoUntil = Date.now() + AUTO_SCROLL_MS;
    stripRef.current?.scrollToOffset({ offset: copyOffset(copy, live.width), animated });
  };
  /** The strip goes to whatever the stage has at its centre: the near copy, gliding only if that is a short way. */
  const alignStrip = () => {
    if (!live.loops || !live.list.length) return;
    const { copy, animated, aligned } = stripReturn(offsetToCopy(live.stripX, live.width), mod(live.index + live.target - live.center, live.list.length), live.list.length);
    live.stripCopy = copy;
    if (!aligned) scrollStrip(copy, animated && !live.reduced);
  };
  /** The strip gives way to something else moving the rail. */
  function dropStrip() {
    if (!live.spin) return;
    endSpin();
    live.target = Math.round(live.now);
    alignStrip();
  }
  const beginStrip = () => {
    live.stripHeld = true;
    if (!live.loops || !live.list.length) return;
    clearStripTimer();
    if (live.spin) { live.spin.dragging = true; live.spin.aligning = false; live.spin.momentum = false; return; }
    if (live.drag) return;
    position.stopAnimation();
    const place = offsetToCopy(live.stripX, live.width);
    const shift = stripShift(place, live.now, live.center, live.index, live.list.length);
    live.spin = { shift, slip: live.now - (place + shift), lastPlace: place, lastAt: Date.now(), lastSkip: 0, speed: 0, tickPlace: Math.round(place), dragging: true, aligning: false, momentum: false, phase: 'calm' };
  };
  const finishStrip = () => {
    const spin = live.spin;
    if (!spin || spin.dragging) return;
    clearStripTimer();
    spin.momentum = false;
    const place = Math.round(offsetToCopy(live.stripX, live.width));
    const aligned = Math.abs(copyOffset(place, live.width) - live.stripX) < 0.5;
    // The native snap has it there already; where there is none (the web, a stop under a finger) it is done here.
    if (!aligned && !spin.aligning) {
      spin.aligning = true;
      stripRef.current?.scrollToOffset({ offset: copyOffset(place, live.width), animated: !live.reduced });
      watchStrip();
      return;
    }
    // The stage may be behind a fast strip: what stands next to it becomes what the strip stopped on.
    let target = place + spin.shift;
    const behind = Math.round(target - live.now);
    if (Math.abs(behind) > 1) {
      live.index = mod(live.index + behind, live.list.length);
      target -= behind;
      setRail({ id: live.list[live.index].id, center: live.center });
    }
    endSpin();
    live.stripCopy = place;
    live.lastTick = target;
    discardEchoes();
    runTo(target, 0);
    const home = recentred(place, live.list.length);
    if (home !== place) {
      scrollStrip(home, false);
      live.stripX = copyOffset(home, live.width);
    }
  };
  function watchStrip() {
    clearStripTimer();
    live.stripTimer = setTimeout(() => {
      live.stripTimer = null;
      if (live.spin) finishStrip();
      else if (!live.stripHeld) alignStrip();
    }, live.spin?.momentum ? STRIP_MOMENTUM_SILENCE_MS : STRIP_IDLE_MS);
  }
  const onStripDragEnd = () => {
    live.stripHeld = false;
    if (live.spin) live.spin.dragging = false;
    watchStrip();
  };
  const onStripMomentumBegin = () => {
    if (live.spin) { live.spin.momentum = true; watchStrip(); }
    else clearStripTimer();
  };
  // A scroll that ended with no spin (a piece chosen from the grid mid-glide, a finger here while another held the stage) answers to the stage.
  const onStripMomentumEnd = () => {
    if (live.spin) finishStrip();
    else if (!live.stripHeld) alignStrip();
  };
  const onStripOffset = (x: number) => {
    live.stripX = x;
    if (!live.loops) return;
    const now = Date.now();
    // The web has no drag events for a wheel: a scroll nobody here asked for is the user's.
    if (!live.spin && Platform.OS === 'web' && now >= live.autoUntil && !live.drag) { beginStrip(); if (live.spin) (live.spin as StripSpin).dragging = false; }
    const spin = live.spin;
    if (!spin) return;
    const place = offsetToCopy(x, live.width);
    const dt = Math.max(1, now - spin.lastAt);
    spin.speed = spin.speed * 0.7 + 0.3 * Math.abs(place - spin.lastPlace) * 1000 / dt;
    const tick = stripTick(place, spin.tickPlace, now, live.tickAt);
    if (tick !== null) { spin.tickPlace = tick; live.tickAt = now; selectionHaptic(); }
    const target = place + spin.shift + spin.slip;
    spin.slip *= 0.85;
    const shown = stageFollow(live.now, target, dt);
    const skip = stageSkip(shown, target, now - spin.lastSkip);
    if (skip) {
      spin.shift -= skip;
      spin.lastSkip = now;
      live.index = mod(live.index + skip, live.list.length);
      setRail({ id: live.list[live.index].id, center: live.center });
    }
    spin.lastPlace = place;
    spin.lastAt = now;
    position.setValue(shown);
    arrive(shown);
    if (!live.reduced) {
      const phase = nextSpinPhase(spin.phase, spin.speed);
      if (phase !== spin.phase) { spin.phase = phase; setSpinPhase(phase); }
    }
    if (!spin.dragging) watchStrip();
  };
  const stripEvents = useRef({ onStripOffset }).current;
  stripEvents.onStripOffset = onStripOffset;
  const onStripScroll = useRef(Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
    useNativeDriver: NATIVE,
    listener: (event: any) => stripEvents.onStripOffset(event.nativeEvent.contentOffset.x)
  })).current;
  useEffect(() => clearStripTimer, []);

  const land = (velocityX: number) => {
    const drag = live.drag;
    live.drag = null;
    if (!drag) return;
    raise(false);
    discardEchoes();
    const { min, max } = bounds();
    const target = snapTarget({ position: Math.min(max, Math.max(min, live.now)), velocityX, anchor: live.target, origin: drag.origin, min, max });
    runTo(target, Math.max(-14, Math.min(14, -velocityX * 1000 / live.pitch)));
  };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (_, g) => {
      dropStrip();
      // Take the rail wherever it is, mid-flight included; the native side confirms the exact place a frame later.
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
      raise(true);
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

  // At rest the centre piece drifts a little and its shadow breathes with it; still with reduced motion. Each round starts
  // where the last one ended, so the loop has no seam.
  useEffect(() => {
    if (reduced) { float.setValue(0); lift.setValue(0); return; }
    if (allOpen || paused) { raise(false); return; }
    float.setValue(0);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      Animated.timing(float, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE })
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduced, allOpen, paused]);

  // The name changes with the piece, softened rather than cross-faded: fast flicks must not leave it blank.
  useEffect(() => {
    if (reduced || spinning) { textFade.setValue(1); return; }
    textFade.setValue(0.4);
    Animated.timing(textFade, { toValue: 1, duration: 180, useNativeDriver: NATIVE }).start();
  }, [focusId, reduced]);

  // The row: a run of copies when it goes round, the pieces themselves when it fits. A new list starts it afresh, in place.
  const loops = stripLoops(count, width);
  live.loops = loops;
  const stripStart = useMemo(() => {
    const copy = loops ? stripMiddle(index, count) : index;
    live.stripCopy = copy;
    live.stripX = loops ? copyOffset(copy, width) : 0;
    return copy;
  }, [listKey, loops, width]);
  const stripData = useMemo(() => Array.from({ length: loops ? stripRun(count) : count }, (_, at) => at), [loops, count]);
  useLayoutEffect(() => { if (loops) scrollX.setValue(copyOffset(stripStart, width)); }, [stripStart, listKey, loops, width]);
  // The web takes no starting offset from a prop.
  useEffect(() => {
    if (loops && Platform.OS === 'web') { live.autoUntil = Date.now() + AUTO_SCROLL_MS; stripRef.current?.scrollToOffset({ offset: copyOffset(stripStart, width), animated: false }); }
  }, [listKey, loops, width]);

  // Whatever moved the rail other than the strip: the strip comes after it, the short way round. The strip leading is left alone.
  useEffect(() => {
    if (!loops || live.spin) return;
    const copy = nearestCopy(live.stripCopy, index, count);
    if (copy !== live.stripCopy) scrollStrip(copy, !reduced && Math.abs(copy - live.stripCopy) <= STRIP_GLIDE_BACK);
  }, [index, count, loops, reduced]);

  // Pieces beyond the mounted window, fetched ahead when they come from the network (the mounted ones decode by themselves).
  useEffect(() => {
    if (spinning || count <= WINDOW_RADIUS * 2 + 1) return;
    for (const step of [-WINDOW_RADIUS - 1, WINDOW_RADIUS + 1]) {
      const uri = list[mod(index + step, count)]?.imageUri;
      if (uri && /^https?:/i.test(uri)) Image.prefetch(uri).catch(() => {});
    }
  }, [index, count, list, spinning]);

  // Web: the arrows move the rail, unless someone is typing or a sheet is over it.
  useEffect(() => {
    if (Platform.OS !== 'web' || allOpen) return;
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
  }, [allOpen]);

  const slots = useMemo(() => {
    // While the strip spins the stage holds only the piece and its two neighbours.
    const places = railWindow(center, index, count, spinning ? 1 : WINDOW_RADIUS);
    return places.length ? places.map(at => ({ at, entry: list[mod(index + at - center, count)] as WardrobeItem | undefined })) : [{ at: center, entry: undefined }];
  }, [center, index, count, list, spinning]);
  // Who is announced as chosen; nothing about the look depends on it in a looping strip, and a spin doesn't re-render the row for it.
  const selectedRef = useRef(focusId);
  if (atRest) selectedRef.current = focusId;
  const selectedId = selectedRef.current;
  const ring = ground.ink;
  const renderThumb = useCallback(({ item: at }: { item: number }) => {
    const entry = list[mod(at, count)];
    if (!entry) return null;
    return loops
      ? <LoopThumb entry={entry} at={at} scrollX={scrollX} viewWidth={width} selected={entry.id === selectedId} ring={ring} shade={shade} onPick={pickThumb} />
      : <StripThumb entry={entry} at={at} on={entry.id === selectedId ? 1 : 0} selected={entry.id === selectedId} ring={ring} shade={shade} onPick={pickThumb} />;
  }, [list, count, loops, width, selectedId, ring, shade, pickThumb]);
  const thumbLayout = useCallback((_: unknown, at: number) => ({ length: THUMB_PITCH, offset: THUMB_PITCH * at, index: at }), []);
  const thumbKey = useCallback((at: number) => String(at), []);
  const stripCells = Math.ceil(width / THUMB_PITCH) + 3;
  // Two facts side by side, never strung together: what it is (and of what), and when it is worn.
  const facts = item ? [item.category && item.category !== 'Не определено' ? t(item.category) : '', item.profile?.material || item.material,
    item.season && item.season !== 'Не определено' ? t(item.season) : ''].filter(Boolean) as string[] : [];
  const found = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase();
    return items.filter(entry => `${entry.name} ${entry.category} ${entry.color}`.toLocaleLowerCase().includes(wanted));
  }, [items, query]);
  const openLabel = item ? t('Открыть {name}', { name: item.name }) : undefined;
  const placeText = t('{n} из {count}', { n: index + 1, count });
  const tryable = item ? canTryOn(item) : false;
  // The name: 32 (30 on a narrow phone), a step smaller when long; up to three lines, never a word broken.
  const nameSize = stageNameSize(item?.name ?? '', Math.min(width, 900) - 32);
  // A long label (a language with longer words): each pill takes the room its label needs rather than an equal half.
  const tryLabel = t('Примерить');
  const withLabel = t('С чем носить');
  const actionStyle = Math.max(tryLabel.length, withLabel.length) > 13 ? styles.actionFit : styles.action;

  // The rack: two papers a row on a phone, three on a wide sheet.
  const sheetInner = Math.min(width, 600) - 40;
  const rackColumns = sheetInner >= 520 ? 3 : 2;
  const rackTile = Math.floor((sheetInner - RACK_GAP * (rackColumns - 1)) / rackColumns);
  const pickFromRack = useCallback((entry: WardrobeItem) => {
    bringIn(entry.id);
    setAllOpen(false);
    // Its card, once this sheet is gone: iOS drops a window opened while another slides away.
    setTimeout(() => live.onOpen(entry), SHEET_CLOSE_MS);
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <PaperStatusBar light={ground.isDark} />
      {/* Header: the wardrobe and its size, everything at once, adding a piece */}
      <View style={styles.header}>
        <Text style={[font('medium'), styles.headTitle, { color: ground.ink }]} numberOfLines={1}>
          {t('Гардероб')} <Text style={[font('regular'), { color: ground.soft }]}>{items.length}</Text>
        </Text>
        <View style={styles.headerActions}>
          <PillButton label={t('Все вещи')} icon={narrow ? undefined : LayoutGrid} variant="secondary" size="sm" onPress={() => setAllOpen(true)} />
          <RoundButton icon={Plus} variant="primary" label={t('Добавить вещь')} onPress={onAdd} disabled={addDisabled} />
        </View>
      </View>

      {/* The piece in focus: its name in the serif, then what it is and when it is worn */}
      <Animated.View style={[styles.caption, { opacity: textFade }]}>
        <Text style={[serif('light'), { fontSize: nameSize, lineHeight: nameSize + 4, letterSpacing: -Math.round(nameSize * 0.18) / 10, color: ground.ink }]}
          numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.8}>{item?.name}</Text>
        {facts.length ? (
          <View style={styles.facts}>
            {facts.map((fact, n) => <Text key={n} style={[font('regular'), styles.fact, { color: ground.soft }]} numberOfLines={1}>{fact}</Text>)}
          </View>
        ) : null}
      </Animated.View>

      {/* The stage: the screen's paper shows through it */}
      <View style={styles.stage} onLayout={event => setStageHeight(event.nativeEvent.layout.height)} {...pan.panHandlers}
        onTouchStart={() => raise(true)} onTouchEnd={() => raise(false)} onTouchCancel={() => raise(false)}
        accessible focusable={Platform.OS === 'web'} accessibilityRole={count > 1 ? 'adjustable' : 'button'} accessibilityLabel={openLabel}
        accessibilityValue={count > 1 ? { text: placeText } : undefined}
        accessibilityActions={count > 1 ? [{ name: 'activate' }, { name: 'increment' }, { name: 'decrement' }] : [{ name: 'activate' }]}
        onAccessibilityAction={event => {
          if (event.nativeEvent.actionName === 'increment') moveBy(1);
          else if (event.nativeEvent.actionName === 'decrement') moveBy(-1);
          else if (item) onOpen(item);
        }}>
        {stageHeight ? slots.map(({ at, entry }) => (
          <ShowcaseSlot key={`${at}:${reduced}`} at={at} item={entry} geometry={geometry} position={position} lift={lift} floatY={floatY}
            depth={3 - Math.abs(at - center)} reduced={reduced} shade={shade} onPress={pressSlot} />
        )) : null}
        {count > 1 ? <View pointerEvents="none" style={styles.position}><Text style={[font('regular'), styles.positionText, { color: ground.soft }]}>{placeText}</Text></View> : null}
      </View>

      {/* Actions for the piece in focus; a try-on only for what the try-on can dress */}
      {item && (tryable || onStyleWith) ? <View style={styles.actions}>
        {tryable ? <PillButton label={tryLabel} icon={narrow ? undefined : PersonStanding} style={actionStyle} onPress={() => onTryOn(item)} /> : null}
        {onStyleWith ? <PillButton label={withLabel} icon={narrow ? undefined : Layers} variant="secondary" style={actionStyle} onPress={() => onStyleWith(item)} /> : null}
      </View> : null}

      {/* Sections as plain words, then the section as a row of little papers; the piece in focus lifted */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sectionList} contentContainerStyle={styles.sections}>
        {['Все', ...present].map(name => (
          <AppPressable key={name} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: section === name }} hitSlop={12} onPress={() => setSection(name)}>
            <Text style={[font(section === name ? 'semibold' : 'regular'), styles.sectionText, { color: section === name ? ground.ink : ground.soft }]}>
              {t(name)}{name === 'Все' ? <Text style={[font('regular'), { color: ground.soft }]}> {items.length}</Text> : null}
            </Text>
          </AppPressable>
        ))}
      </ScrollView>
      {loops ? (
        // VoiceOver can't get out of an endless row and its focus drags the row off the stage: the stage is adjustable and «Все вещи» lists everything.
        <View collapsable={false} style={styles.stripList} accessibilityElementsHidden={screenReader} importantForAccessibility={screenReader ? 'no-hide-descendants' : 'auto'}>
        <AnimatedNumberList key={`loop:${width}:${listKey}`} ref={stripRef} horizontal data={stripData} keyExtractor={thumbKey} renderItem={renderThumb} extraData={renderThumb} getItemLayout={thumbLayout}
          showsHorizontalScrollIndicator={false} style={styles.stripInner} contentContainerStyle={styles.stripLoop} bounces={false}
          initialScrollIndex={Math.max(0, stripStart - Math.ceil(stripCells / 2))} contentOffset={{ x: copyOffset(stripStart, width), y: 0 }}
          initialNumToRender={stripCells} maxToRenderPerBatch={stripCells} updateCellsBatchingPeriod={16} windowSize={5}
          snapToInterval={THUMB_PITCH} snapToAlignment="center" disableIntervalMomentum={reduced} decelerationRate={reduced ? 'fast' : STRIP_DECELERATION}
          scrollEventThrottle={16} onScroll={onStripScroll} onScrollBeginDrag={beginStrip}
          onScrollEndDrag={onStripDragEnd} onMomentumScrollBegin={onStripMomentumBegin} onMomentumScrollEnd={onStripMomentumEnd} />
        </View>
      ) : (
        <FlatList key="still" horizontal scrollEnabled={false} data={stripData} keyExtractor={thumbKey} renderItem={renderThumb} extraData={renderThumb} getItemLayout={thumbLayout}
          showsHorizontalScrollIndicator={false} style={styles.stripList} contentContainerStyle={styles.stripStill} />
      )}

      {/* Everything at once: a rack of papers */}
      <StudioSheet visible={allOpen} title={t('Все вещи')} onClose={() => setAllOpen(false)} height="86%" scroll={false}>
        <View style={[styles.search, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F2F2F2' }]}>
          <Search size={16} color={colors.muted} />
          <TextInput value={query} onChangeText={setQuery} placeholder={t('Найти вещь')} placeholderTextColor={colors.muted}
            style={[font('regular'), { flex: 1, fontSize: 15, color: colors.text, height: '100%' }]} returnKeyType="done" accessibilityLabel={t('Найти вещь')} />
        </View>
        <SheetFlatList key={`rack:${rackColumns}`} data={found} numColumns={rackColumns} keyExtractor={entry => entry.id} columnWrapperStyle={{ gap: RACK_GAP }}
          contentContainerStyle={{ gap: 20, paddingTop: 4, paddingBottom: 8 }} showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          renderItem={({ item: entry }) => <RackTile entry={entry} width={rackTile} onPick={pickFromRack} />}
          ListEmptyComponent={<Text style={[font('regular'), { color: colors.muted, fontSize: 15, lineHeight: 22, paddingTop: 6 }]}>{t('Ничего не нашлось. Попробуй другое слово.')}</Text>} />
      </StudioSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 2 },
  headTitle: { flexShrink: 1, fontSize: 16, lineHeight: 20 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  caption: { marginTop: 20 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2, marginTop: 6 },
  fact: { fontSize: 14, lineHeight: 18 },
  flatPlane: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  stage: { flex: 1, minHeight: 220, marginHorizontal: -16, overflow: 'hidden' },
  position: { position: 'absolute', right: 20, bottom: 4, zIndex: 5 },
  positionText: { fontSize: 12, lineHeight: 16 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  action: { flex: 1 },
  actionFit: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  // Edge to edge: a long section name scrolls off the screen, it is never cut at the margin.
  sectionList: { flexGrow: 0, marginTop: 18, marginHorizontal: -16 },
  sections: { gap: 18, paddingHorizontal: 16 },
  sectionText: { fontSize: 14, lineHeight: 18 },
  stripList: { flexGrow: 0, marginTop: 8, marginHorizontal: -16 },
  stripInner: { flexGrow: 0 },
  stripLoop: { paddingTop: 12, paddingBottom: 6, alignItems: 'flex-end' },
  stripStill: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, alignItems: 'flex-end' },
  // The thumbnail in the middle of its cell: the native snap centres the cell.
  thumbCell: { width: THUMB_PITCH, alignItems: 'center' },
  thumbPress: { width: THUMB, height: THUMB, borderRadius: RADII.print },
  thumb: { width: THUMB, height: THUMB, borderRadius: RADII.print, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbImage: { width: THUMB - 12, height: THUMB - 12 },
  // Lifted: a soft shadow of the screen paper's shade under the little paper, and an ink ring standing off it.
  thumbShadow: { position: 'absolute', top: 0, left: 0, width: THUMB, height: THUMB, borderRadius: RADII.print, shadowOpacity: 0.45, shadowRadius: 8, shadowOffset: { width: 0, height: 5 } },
  thumbRing: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderRadius: RADII.print + 4, borderWidth: 1.5 },
  search: { height: 44, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  rackPaper: { borderRadius: RADII.print, overflow: 'hidden' },
  rackName: { fontSize: 17, lineHeight: 21, letterSpacing: -0.1, marginTop: 8 }
});
