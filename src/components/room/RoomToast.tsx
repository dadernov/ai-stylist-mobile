import { Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { AlertCircle, Check } from 'lucide-react-native';
import { font } from '../studio/studio';
import { useRoomColors } from './tokens';

export type RoomToastProps = {
  message: string;
  /** 'error' shows the alert mark in the danger colour. */
  tone?: 'info' | 'error';
  /** 0 hidden → 1 shown (opacity and an 8 px rise, native driver). */
  progress: Animated.Value | Animated.AnimatedInterpolation<number>;
  style?: StyleProp<ViewStyle>;
};

/**
 * A short note that rises over the tab strip: a squared slip of espresso with ivory text by day, ivory with espresso text
 * in the evening, a brass rule along its left edge. Polite live region. Lay it out in a lane (the App does).
 */
export function RoomToast({ message, tone = 'info', progress, style }: RoomToastProps) {
  const c = useRoomColors();
  const fill = c.evening ? '#F3ECE0' : '#1E1915';
  const ink = c.evening ? '#1E1915' : '#F3ECE0';
  const danger = c.evening ? '#9E2A22' : '#E58A7C';
  return (
    <Animated.View accessibilityLiveRegion="polite" accessibilityRole="alert"
      style={[styles.toast, { backgroundColor: fill, opacity: progress, transform: [{ translateY: (progress as Animated.Value).interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }, style]}>
      <View style={[styles.rule, { backgroundColor: c.brass }]} />
      {tone === 'error' ? <AlertCircle size={18} strokeWidth={1.6} color={danger} /> : <Check size={18} strokeWidth={1.6} color={ink} />}
      <Text style={[font('medium'), styles.text, { color: ink }]}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    width: '100%', maxWidth: 480, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    paddingVertical: 13, paddingLeft: 20, paddingRight: 18, borderRadius: 3,
    shadowColor: '#140C06', shadowOpacity: 0.22, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8
  },
  rule: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, borderTopLeftRadius: 3, borderBottomLeftRadius: 3 },
  text: { flexShrink: 1, fontSize: 14, lineHeight: 19 }
});
