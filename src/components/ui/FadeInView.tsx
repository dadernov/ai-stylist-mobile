import { ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, StyleProp, ViewStyle } from 'react-native';
import { useReducedMotion } from '../studio/studio';

type FadeInViewProps = {
  // Задержка старта в мс — для стаггера списков: delay={index * 60}.
  delay?: number;
  // Начальное смещение вниз в pt.
  dy?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

// Входная анимация fade + translateY при маунте (нативный драйвер); при «уменьшении движения» только проявление.
export function FadeInView({ delay = 0, dy = 14, style, children }: FadeInViewProps) {
  const progress = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();

  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 420,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    });
    anim.start();
    return () => anim.stop();
  }, [delay, progress]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 0 : dy, 0] });

  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
