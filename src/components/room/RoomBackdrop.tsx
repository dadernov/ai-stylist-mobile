import { createContext, memo, ReactNode, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, LayoutChangeEvent, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { ROOM } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';
import { useReducedMotion } from '../studio/studio';
import { coverRect, ROOM_IMAGES } from './materials';

const NATIVE = Platform.OS !== 'web';
/** A theme switch is switching the light: the new light fades in over the old one. */
export const LIGHT_FADE_MS = 700;
/** One slow breath of the window's light (there and back). */
const DRIFT_MS = 26000;
/** The lamp's slow breath in the evening. */
const LAMP_MS = 9000;

export type RoomMaterial = 'plaster' | 'linen';
export type RoomScene = {
  /** What the wall is: limewash plaster (default) or linen (the bench, a flat-lay). */
  material: RoomMaterial;
  /**
   * Where the floor starts, as a share of the height: from there the wall settles into the plain ground, so text and the
   * tab strip below it always stand on a calm surface. null: the wall runs to the bottom (a screen that shades its own text).
   */
  floor: number | null;
};

const DEFAULT_SCENE: RoomScene = { material: 'plaster', floor: 0.6 };

type Asked = Partial<RoomScene> | null;
type Setter = (owner: object, asked: Asked) => void;
const SceneContext = createContext<Setter>(() => {});

/**
 * A screen asks the backdrop behind it for its own wall and floor, for as long as it is mounted (the last to ask holds it):
 * `useRoomScene({ material: 'linen' })`, `useRoomScene({ floor: null })`.
 */
export function useRoomScene(scene: Partial<RoomScene>) {
  const set = useContext(SceneContext);
  const owner = useRef({}).current;
  useEffect(() => { set(owner, scene); }, [scene.material, scene.floor, set, owner]);
  useEffect(() => () => set(owner, null), [set, owner]);
}

type Layer = { key: string; evening: boolean; material: RoomMaterial; opacity: Animated.Value };

/**
 * The wall of the room in the current light, filling its parent, with its children over it. By day: limewash plaster
 * with the window's light and leaf shadows drifting across it very slowly; in the evening: the dark plaster with a lamp's
 * pool of light that breathes and a vignette from the lamp. Under reduced motion (or `still`) the light stands still.
 * A theme switch cross-fades the two lights (700 ms, native driver). Screens ask for linen or another floor with
 * useRoomScene; the props set what holds when nobody asks.
 */
export function RoomBackdrop({ children, style, material, floor, still = false }: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  material?: RoomMaterial;
  floor?: number | null;
  /** No drifting light or breathing lamp (a small surface, a busy screen). */
  still?: boolean;
}) {
  const { isDark } = useTheme();
  const reduced = useReducedMotion();
  const [asked, setAsked] = useState<Asked>(null);
  const holder = useRef<object | null>(null);
  const set = useRef<Setter>((owner, next) => {
    if (next) { holder.current = owner; setAsked(next); return; }
    if (holder.current === owner) { holder.current = null; setAsked(null); }
  }).current;
  const scene: RoomScene = {
    material: asked?.material ?? material ?? DEFAULT_SCENE.material,
    floor: asked && 'floor' in asked && asked.floor !== undefined ? asked.floor : floor !== undefined ? floor : DEFAULT_SCENE.floor
  };
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize(current => (current && Math.abs(current.width - width) < 1 && Math.abs(current.height - height) < 1 ? current : { width, height }));
  };

  // The lights on screen: the newest fades in over the ones under it, which go once it covers them.
  const keyOf = (evening: boolean, kind: RoomMaterial) => `${evening ? 'eve' : 'day'}:${kind}`;
  const [layers, setLayers] = useState<Layer[]>(() => [{ key: keyOf(isDark, scene.material), evening: isDark, material: scene.material, opacity: new Animated.Value(1) }]);
  // The bottom layer is always whole: it is what the next one fades in over.
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const key = keyOf(isDark, scene.material);
    setLayers(current => {
      if (current[current.length - 1]?.key === key) return current;
      if (reduced) return [{ key, evening: isDark, material: scene.material, opacity: new Animated.Value(1) }];
      return [...current.filter(layer => layer.key !== key), { key, evening: isDark, material: scene.material, opacity: new Animated.Value(0) }].slice(-2);
    });
  }, [isDark, scene.material, reduced]);
  // A light starts fading in once it is on screen; when it covers the wall, the one under it goes.
  const started = useRef(new WeakSet<Animated.Value>());
  useEffect(() => {
    layers.forEach((layer, index) => {
      if (index === 0 || started.current.has(layer.opacity)) return;
      started.current.add(layer.opacity);
      Animated.timing(layer.opacity, { toValue: 1, duration: LIGHT_FADE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }).start(({ finished }) => {
        if (finished && mounted.current) setLayers(now => { const at = now.indexOf(layer); return at > 0 ? now.slice(at) : now; });
      });
    });
  }, [layers]);

  const ground = isDark ? ROOM.wall : ROOM.plaster;
  return (
    <View style={[styles.fill, WEB_CLIP, { backgroundColor: ground }, style]} onLayout={onLayout}>
      {size ? layers.map((layer, index) => (
        <Animated.View key={layer.key} pointerEvents="none" style={[StyleSheet.absoluteFill, index > 0 ? { opacity: layer.opacity } : null]}>
          <RoomLight evening={layer.evening} material={layer.material} width={size.width} height={size.height} still={still || reduced} />
        </Animated.View>
      )) : null}
      {scene.floor !== null ? <FloorFade floor={scene.floor} evening={isDark} /> : null}
      <SceneContext.Provider value={set}>{children}</SceneContext.Provider>
    </View>
  );
}

/** From `floor` down, the wall settles into the plain ground (as a room's floor would take the light). */
function FloorFade({ floor, evening }: { floor: number; evening: boolean }) {
  const top = Math.max(0, Math.min(0.95, floor));
  const end = Math.min(1, top + 0.24);
  const colors = evening
    ? ['rgba(21,17,15,0)', 'rgba(21,17,15,0.84)', 'rgba(21,17,15,0.92)'] as const
    : ['rgba(239,233,223,0)', 'rgba(239,233,223,0.86)', 'rgba(239,233,223,0.92)'] as const;
  return <LinearGradient pointerEvents="none" colors={colors} locations={[top, end, 1]} style={StyleSheet.absoluteFill} />;
}

/** One light on the wall, sized to it. */
const RoomLight = memo(function RoomLight({ evening, material, width, height, still }: { evening: boolean; material: RoomMaterial; width: number; height: number; still: boolean }) {
  const breath = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    breath.setValue(0);
    if (still) return;
    const period = evening ? LAMP_MS : DRIFT_MS;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: period / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      Animated.timing(breath, { toValue: 0, duration: period / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE })
    ]));
    loop.start();
    return () => loop.stop();
  }, [still, evening, breath]);
  // Each photograph covers the wall at its own proportions (never squeezed): an explicit rect, drawn stretched to it.
  const cover = (image: typeof ROOM_IMAGES.linen) => ({ position: 'absolute' as const, ...coverRect(image, width, height) });
  if (evening) {
    const lamp = breath.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] });
    return (
      <View style={StyleSheet.absoluteFill}>
        {material === 'linen' ? (
          <>
            <Image source={ROOM_IMAGES.linen.source} resizeMode="stretch" fadeDuration={0} style={cover(ROOM_IMAGES.linen)} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(21,17,15,0.8)' }]} />
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: lamp }]}><LampGlow /></Animated.View>
          </>
        ) : (
          <Animated.Image source={ROOM_IMAGES.plasterEve.source} resizeMode="stretch" fadeDuration={0} style={[cover(ROOM_IMAGES.plasterEve), { opacity: lamp }]} />
        )}
        <Vignette />
      </View>
    );
  }
  // By day the light layer is a little larger than the wall, so its drift never shows an edge.
  const over = { x: Math.round(width * 0.06), y: Math.round(height * 0.03) };
  const drift = {
    opacity: breath.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1] }),
    transform: [
      { translateX: breath.interpolate({ inputRange: [0, 1], outputRange: [-over.x * 0.7, over.x * 0.7] }) },
      { translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [over.y * 0.4, -over.y * 0.4] }) }
    ]
  };
  const base = material === 'linen' ? ROOM_IMAGES.linen : ROOM_IMAGES.plasterDay;
  const light = material === 'linen' ? ROOM_IMAGES.linenDayLight : ROOM_IMAGES.plasterDayLight;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image source={base.source} resizeMode="stretch" fadeDuration={0} style={cover(base)} />
      <Animated.Image source={light.source} resizeMode="stretch" fadeDuration={0}
        style={[{ position: 'absolute', ...shift(coverRect(light, width + over.x * 2, height + over.y * 2), -over.x, -over.y) }, drift]} />
    </View>
  );
});

const shift = (rect: { left: number; top: number; width: number; height: number }, x: number, y: number) => ({ ...rect, left: rect.left + x, top: rect.top + y });

/** The evening's vignette: the lamp lights the middle, the corners fall away into the dark. */
function Vignette() {
  const id = `vig${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={id} cx="38%" cy="30%" rx="85%" ry="80%" fx="30%" fy="18%">
          <Stop offset="0" stopColor="#000000" stopOpacity={0} />
          <Stop offset="0.55" stopColor="#000000" stopOpacity={0.12} />
          <Stop offset="1" stopColor="#000000" stopOpacity={0.62} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
    </Svg>
  );
}

/** A lamp's warm pool on a dark surface that has none of its own (linen in the evening). */
function LampGlow() {
  const id = `lamp${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={id} cx="22%" cy="12%" rx="70%" ry="55%">
          <Stop offset="0" stopColor="#E0A35C" stopOpacity={0.42} />
          <Stop offset="0.5" stopColor="#B06A2C" stopOpacity={0.14} />
          <Stop offset="1" stopColor="#B06A2C" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' }
});
/** On the web `hidden` is still a scroll container: anything that asks to be scrolled into view would shift the whole room. */
const WEB_CLIP = Platform.OS === 'web' ? ({ overflow: 'clip' } as unknown as ViewStyle) : null;

/** The plain ground of the room for the current light: for a surface that needs a colour, never a material. */
export function useRoomGround() {
  const { isDark } = useTheme();
  return useMemo(() => (isDark ? ROOM.wall : ROOM.plaster), [isDark]);
}
