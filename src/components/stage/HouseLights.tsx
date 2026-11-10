import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { useReducedMotion } from '../studio/studio';
import { useStageColors } from './tokens';

const NATIVE = Platform.OS !== 'web';

/**
 * The house lights coming up once: a veil in the stage's ground (black in the show, the cyclorama in the studio) over
 * the whole frame that lifts on mount, so what is under it is lit up rather than cut in. Opacity only, on the native
 * driver; it takes no touches and is gone when done. Under reduced motion it is not drawn at all. Place it last.
 */
export function HouseLights({ duration = 700, delay = 0, style }: { duration?: number; delay?: number; style?: StyleProp<ViewStyle> }) {
  const c = useStageColors();
  const reduced = useReducedMotion();
  const level = useRef(new Animated.Value(1)).current;
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (reduced) { setDone(true); return; }
    const run = Animated.timing(level, { toValue: 0, duration, delay, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE });
    run.start(({ finished }) => { if (finished) setDone(true); });
    return () => run.stop();
  }, [reduced, level, duration, delay]);
  if (done) return null;
  return <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
    style={[StyleSheet.absoluteFill, { backgroundColor: c.ground, opacity: level }, style]} />;
}
