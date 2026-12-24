import { ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, StyleProp, ViewStyle } from 'react-native';
import { useReducedMotion } from './motion';

type FadeInViewProps = {
  /** Before it starts, ms: a list's rows one after another (delay={index * 60}). */
  delay?: number;
  /** How far below its place it starts, pt. */
  dy?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** Fades in and rises a little when it is mounted (native driver); under reduced motion it only fades. */
export function FadeInView({ delay = 0, dy = 14, duration = 420, style, children }: FadeInViewProps) {
  const progress = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();

  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    });
    anim.start();
    return () => anim.stop();
  }, [delay, duration, progress]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 0 : dy, 0] });

  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
