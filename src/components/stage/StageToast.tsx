import { Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { font } from '../studio/studio';
import { useStageColors } from './tokens';

export type StageToastProps = {
  message: string;
  /** 'error' lights the tally dot; 'info' shows a quiet dot. */
  tone?: 'info' | 'error';
  /** 0 hidden → 1 shown (opacity and an 8 pt rise, native driver). */
  progress: Animated.Value | Animated.AnimatedInterpolation<number>;
  style?: StyleProp<ViewStyle>;
};

/** A short note over the tab bar: a squared slip (raised graphite in the show, black in the studio), a dot, the line. */
export function StageToast({ message, tone = 'info', progress, style }: StageToastProps) {
  const c = useStageColors();
  const fill = c.show ? '#232326' : '#0C0C0D';
  const ink = '#F2F0EB';
  return (
    <Animated.View accessibilityLiveRegion="polite" accessibilityRole="alert"
      style={[styles.toast, { backgroundColor: fill, borderColor: c.show ? c.line : 'transparent', opacity: progress,
        transform: [{ translateY: (progress as Animated.Value).interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }, style]}>
      <View style={[styles.dot, tone === 'error' ? { backgroundColor: c.tally, shadowColor: c.tally, shadowOpacity: 0.8 } : { backgroundColor: 'rgba(242,240,235,0.5)' }]} />
      <Text style={[font('medium'), styles.text, { color: ink }]}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    width: '100%', maxWidth: 480, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 13, paddingHorizontal: 16, borderRadius: 2,
    shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8
  },
  dot: { width: 6, height: 6, borderRadius: 3, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  text: { flexShrink: 1, fontSize: 14, lineHeight: 19 }
});
