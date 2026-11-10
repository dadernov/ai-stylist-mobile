import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, LayoutChangeEvent, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useReducedMotion } from '../studio/studio';
import { ROOM_IMAGES } from './materials';

const NATIVE = Platform.OS !== 'web';

export type CurtainProps = {
  /** Drawn back (true) or closed across (false). Changing it plays the curtain. */
  open: boolean;
  /** What is behind the curtain (the mirror, the room). It is laid out under the panels and gets touches when open. */
  children?: ReactNode;
  /** How long the curtain takes to open or close (ms). */
  duration?: number;
  /** The share of its half an open panel keeps at the side (its folds gathered); 0 draws it right off. */
  gather?: number;
  /** Open panels also fade away: for a result that must show whole. */
  fadeWhenOpen?: boolean;
  /** Called when the curtain has come to rest, with where it rests. */
  onSettled?: (open: boolean) => void;
  /** Drive it from outside instead (0 closed → 1 open); `open` is then ignored. */
  progress?: Animated.Value;
  style?: StyleProp<ViewStyle>;
};

/**
 * The oxblood velvet curtain, two panels meeting in the middle. Opening, each panel slides to its side and its folds
 * gather (a scaleX about its outer edge); closing, they draw across again. Transform and opacity only, on the native
 * driver; under reduced motion it is simply open or closed. It fills its parent (or `style`).
 */
export function Curtain({ open, children, duration = 1100, gather = 0.16, fadeWhenOpen = false, onSettled, progress: external, style }: CurtainProps) {
  const reduced = useReducedMotion();
  const own = useRef(new Animated.Value(open ? 1 : 0)).current;
  const progress = external ?? own;
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [resting, setResting] = useState(open);
  const settled = useRef(onSettled);
  settled.current = onSettled;
  const first = useRef(true);
  useEffect(() => {
    if (external) return;
    if (first.current) { first.current = false; return; }
    setResting(false);
    if (reduced) { own.setValue(open ? 1 : 0); setResting(open); settled.current?.(open); return; }
    const run = Animated.timing(own, { toValue: open ? 1 : 0, duration, easing: Easing.inOut(Easing.cubic), useNativeDriver: NATIVE });
    run.start(({ finished }) => { if (finished) { setResting(open); settled.current?.(open); } });
    return () => run.stop();
  }, [open, reduced, duration, external, own]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize(current => (current && current.width === width && current.height === height ? current : { width, height }));
  };
  const half = size ? Math.ceil(size.width / 2) + 3 : 0;
  // A closed (or moving) curtain keeps touches off what is behind it; driven from outside, the caller decides.
  const blocking = !external && !(resting && open);
  const panel = (side: 'left' | 'right') => {
    if (!size) return null;
    const sign = side === 'left' ? -1 : 1;
    const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [1, Math.max(0.001, gather)] });
    // Scaled about its middle, then moved so its outer edge stays put: no transform origin needed.
    const shift = progress.interpolate({ inputRange: [0, 1], outputRange: [0, sign * (half / 2) * (1 - gather) + sign * (gather === 0 ? half * 0.2 : 0)] });
    const image = ROOM_IMAGES.curtain;
    // The photo covers the whole curtain; each panel shows its own half of it.
    const cover = Math.max(size.width / image.width, size.height / image.height);
    const imageWidth = image.width * cover, imageHeight = image.height * cover;
    const imageLeft = (size.width - imageWidth) / 2 - (side === 'right' ? size.width - half : 0);
    return (
      <Animated.View pointerEvents={blocking ? 'auto' : 'none'} style={{ position: 'absolute', top: 0, bottom: 0, width: half, [side]: 0, overflow: 'hidden',
        opacity: fadeWhenOpen ? progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }) : 1,
        transform: [{ translateX: shift }, { scaleX: scale }] }}>
        <Image source={image.source} fadeDuration={0} resizeMode="stretch"
          style={{ position: 'absolute', top: (size.height - imageHeight) / 2, left: imageLeft, width: imageWidth, height: imageHeight }} />
        {/* The fold where the two panels meet, and the shade a gathered panel throws inward. */}
        <LinearGradient colors={side === 'left' ? ['rgba(0,0,0,0)', 'rgba(20,4,8,0.55)'] : ['rgba(20,4,8,0.55)', 'rgba(0,0,0,0)']}
          start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
          style={{ position: 'absolute', top: 0, bottom: 0, width: 26, [side === 'left' ? 'right' : 'left']: 0 }} />
      </Animated.View>
    );
  };
  return (
    <View style={[StyleSheet.absoluteFill, style]} onLayout={onLayout}>
      <View style={StyleSheet.absoluteFill}>{children}</View>
      {panel('left')}
      {panel('right')}
    </View>
  );
}
