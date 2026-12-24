import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { PRINT } from '../../constants/theme';
import { useReducedMotion } from './motion';

const NATIVE = Platform.OS !== 'web';

/**
 * A camera flash over the whole frame: white, up in 60 ms, gone in 420 ms; opacity only, on the native driver. It fires
 * each time `fire` changes (not on mount); under reduced motion it is skipped. Place it last, over what it reveals.
 */
export function Flash({ fire, onDone, style }: { fire: number; onDone?: () => void; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const level = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reduced) { done.current?.(); return; }
    level.setValue(0);
    const run = Animated.sequence([
      Animated.timing(level, { toValue: 0.95, duration: 60, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      Animated.timing(level, { toValue: 0, duration: 420, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE })
    ]);
    run.start(({ finished }) => { if (finished) done.current?.(); });
    return () => run.stop();
  }, [fire, reduced, level]);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: PRINT, opacity: level }, style]} />;
}
