import { Animated, StyleSheet, Text, View } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import { RADIUS, shadow, TYPE } from '../../constants/theme';
import { paletteFor, usePalette } from './palette';

export type ToastProps = {
  message: string;
  tone?: 'info' | 'error';
  /** 0 hidden to 1 shown (opacity and a short rise, native driver). */
  progress: Animated.Value;
};

/** A short note over the tab bar: always a dark slip, so it stands off either theme. */
export function Toast({ message, tone = 'info', progress }: ToastProps) {
  const { isDark } = usePalette();
  const c = paletteFor(true);
  return (
    <Animated.View accessibilityLiveRegion="polite" accessibilityRole="alert"
      style={[styles.toast, { backgroundColor: isDark ? c.high : c.surface, opacity: progress,
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }, shadow(isDark, 'lift')]}>
      {tone === 'error' ? <AlertCircle size={18} strokeWidth={1.75} color={c.accent} /> : null}
      <View style={styles.words}><Text style={[TYPE.bodyMedium, styles.text, { color: c.ink }]}>{message}</Text></View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: { width: '100%', maxWidth: 480, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 16, borderRadius: RADIUS.control, borderCurve: 'continuous' },
  words: { flexShrink: 1 },
  text: { lineHeight: 20 }
});
