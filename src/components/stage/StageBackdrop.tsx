import { createContext, memo, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, LayoutChangeEvent, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { STAGE } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';
import { useReducedMotion } from '../studio/studio';
import { coverRect, FLOOR_IN_CONE, HORIZON_IN_STUDIO, STAGE_IMAGES } from './images';

const NATIVE = Platform.OS !== 'web';
/** A theme switch is switching between the show and the studio: the new light fades in over the old one. */
export const LIGHT_FADE_MS = 600;

/**
 * The light a screen asks for: 'spot' a cone from above onto the floor (the collection, the line-up), 'pool' only a
 * pool on the floor (the runway, a subject lit from the front), 'none' the empty dark (lists), 'flash' the flash-grey
 * a try-on result stands on. In the studio every light is the white cyclorama (flash: the flash-grey too).
 */
export type StageLight = 'spot' | 'pool' | 'none' | 'flash';
export type StageScene = {
  light: StageLight;
  /** Where the floor line is, as a share of the backdrop's height: the cone ends and the studio's horizon sits there. */
  floor: number;
};

const DEFAULT_SCENE: StageScene = { light: 'spot', floor: 0.7 };

type Asked = Partial<StageScene> | null;
type Setter = (owner: object, asked: Asked) => void;
const SceneContext = createContext<Setter>(() => {});

/**
 * A screen asks the backdrop behind it for its light and floor for as long as it is mounted (the last to ask holds it):
 * `useStageScene({ light: 'pool', floor: 0.78 })`.
 */
export function useStageScene(scene: Partial<StageScene>) {
  const set = useContext(SceneContext);
  const owner = useRef({}).current;
  useEffect(() => { set(owner, scene); }, [scene.light, scene.floor, set, owner]);
  useEffect(() => () => set(owner, null), [set, owner]);
}

type Layer = { key: string; show: boolean; light: StageLight; opacity: Animated.Value };

/** On the web `hidden` is still a scroll container: anything asking to be scrolled into view would shift the stage. */
const WEB_CLIP = Platform.OS === 'web' ? ({ overflow: 'clip' } as unknown as ViewStyle) : null;

/**
 * The stage behind its children, filling its parent: in the show (dark theme) black with a cone of light from above
 * onto the floor and the corners falling into the dark; in the studio (light theme) the white cyclorama with a soft
 * floor horizon. All light is prepared images (no blur at run time). A theme switch cross-fades the two lights
 * (600 ms, native driver; at once under reduced motion). Screens choose their light with useStageScene; the props set
 * what holds when nobody asks.
 */
export function StageBackdrop({ children, style, light, floor }: { children?: ReactNode; style?: StyleProp<ViewStyle>; light?: StageLight; floor?: number }) {
  const { isDark } = useTheme();
  const reduced = useReducedMotion();
  const [asked, setAsked] = useState<Asked>(null);
  const holder = useRef<object | null>(null);
  const set = useRef<Setter>((owner, next) => {
    if (next) { holder.current = owner; setAsked(next); return; }
    if (holder.current === owner) { holder.current = null; setAsked(null); }
  }).current;
  const scene: StageScene = {
    light: asked?.light ?? light ?? DEFAULT_SCENE.light,
    floor: asked?.floor ?? floor ?? DEFAULT_SCENE.floor
  };
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize(current => (current && Math.abs(current.width - width) < 1 && Math.abs(current.height - height) < 1 ? current : { width, height }));
  };

  const keyOf = (show: boolean, kind: StageLight) => `${show ? 'show' : 'studio'}:${kind}`;
  const [layers, setLayers] = useState<Layer[]>(() => [{ key: keyOf(isDark, scene.light), show: isDark, light: scene.light, opacity: new Animated.Value(1) }]);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const key = keyOf(isDark, scene.light);
    setLayers(current => {
      if (current[current.length - 1]?.key === key) return current;
      if (reduced) return [{ key, show: isDark, light: scene.light, opacity: new Animated.Value(1) }];
      return [...current.filter(layer => layer.key !== key), { key, show: isDark, light: scene.light, opacity: new Animated.Value(0) }].slice(-2);
    });
  }, [isDark, scene.light, reduced]);
  // A light starts fading in once it is on screen; when it covers the stage, the one under it goes.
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

  return (
    <View style={[styles.fill, WEB_CLIP, { backgroundColor: isDark ? STAGE.black : STAGE.cyclorama }, style]} onLayout={onLayout}>
      {size ? layers.map((layer, index) => (
        <Animated.View key={layer.key} pointerEvents="none" style={[StyleSheet.absoluteFill, index > 0 ? { opacity: layer.opacity } : null]}>
          <StageLightLayer show={layer.show} light={layer.light} floor={scene.floor} width={size.width} height={size.height} />
        </Animated.View>
      )) : null}
      <SceneContext.Provider value={set}>{children}</SceneContext.Provider>
    </View>
  );
}

/** One light, sized to the stage. */
const StageLightLayer = memo(function StageLightLayer({ show, light, floor, width, height }: { show: boolean; light: StageLight; floor: number; width: number; height: number }) {
  const floorY = Math.round(height * Math.max(0.2, Math.min(0.98, floor)));
  if (light === 'flash') {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: STAGE.flashGrey }]}>
        <Image source={STAGE_IMAGES.flashGrey.source} resizeMode="stretch" fadeDuration={0} style={{ position: 'absolute', ...coverRect(STAGE_IMAGES.flashGrey, width, height) }} />
      </View>
    );
  }
  if (!show) {
    // The cyclorama, its horizon on the floor line: the picture is stretched tall enough to cover the whole stage with
    // its horizon there (a soft gradient: stretching does not show).
    const pictureHeight = Math.max(height, floorY / HORIZON_IN_STUDIO, (height - floorY) / (1 - HORIZON_IN_STUDIO));
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: STAGE.cyclorama }]}>
        <Image source={STAGE_IMAGES.studioHorizon.source} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: 0, top: floorY - HORIZON_IN_STUDIO * pictureHeight, width, height: pictureHeight }} />
      </View>
    );
  }
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: STAGE.black }]}>
      {light === 'spot' ? (
        // The cone is stretched so that its floor meets the scene's floor line (a soft gradient: stretching does not show).
        <Image source={STAGE_IMAGES.spotCone.source} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: 0, top: 0, width, height: floorY / FLOOR_IN_CONE }} />
      ) : null}
      {light === 'pool' ? (
        <Image source={STAGE_IMAGES.floorPool.source} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: -width * 0.15, top: floorY - width * 0.16, width: width * 1.3, height: width * 0.32 }} />
      ) : null}
      <Image source={STAGE_IMAGES.vignette.source} resizeMode="stretch" fadeDuration={0} style={{ position: 'absolute', left: 0, top: 0, width, height }} />
    </View>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' }
});
