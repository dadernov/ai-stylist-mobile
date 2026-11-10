import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../constants/ThemeContext';
import { AppPressable } from './AppPressable';
import { font, INK, useReducedMotion } from './studio/studio';

type ChipProps = {
  label: string;
  active?: boolean;
  onPress?: () => void;
};

/** A filter or a choice: an outlined page-coloured pill; chosen, the ink fills it. */
export function Chip({ label, active = false, onPress }: ChipProps) {
  const { isDark } = useTheme();
  const reduced = useReducedMotion();
  const activeProgress = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) { activeProgress.setValue(active ? 1 : 0); return; }
    Animated.timing(activeProgress, { toValue: active ? 1 : 0, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [active, activeProgress, reduced]);

  const page = isDark ? '#000000' : '#FFFFFF';
  const ink = isDark ? '#FFFFFF' : INK;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityState={{ selected: active }} style={styles.chip} onPress={onPress}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.idle, { backgroundColor: page, borderColor: isDark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.22)' }]} />
      {/* The ink fades in over the page colour when the chip is chosen. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.idle, { backgroundColor: ink, borderColor: ink, opacity: activeProgress }]} />
      <Text style={[font('medium'), styles.label, { color: active ? page : ink }]} numberOfLines={1}>{label}</Text>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  chip: { height: 36, paddingHorizontal: 16, marginRight: 8, borderRadius: 999, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  idle: { borderRadius: 999, borderWidth: 1 },
  label: { fontSize: 14, lineHeight: 18, textAlign: 'center', includeFontPadding: false }
});
