import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { useReducedMotion } from './motion';
import { usePalette } from './palette';

const NATIVE = Platform.OS !== 'web';

/**
 * A screen arriving after another (signing in, the end of the first try-on): a veil in the page's colour that lifts once,
 * so the screen comes up instead of being cut in. It takes no touches; under reduced motion it is not drawn. Place it last.
 */
export function ScreenReveal({ duration = 420, delay = 0, style }: { duration?: number; delay?: number; style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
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
