import { StyleSheet, Text, View } from 'react-native';
import { RADIUS } from '../../constants/theme';
import { AppPressable } from '../AppPressable';
import { usePalette } from './palette';
import { font } from './text';

/** One of several choices in a wrapping row: a quiet fill; chosen, the ink's. */
export function Choice({ label, active, onPress, tone }: { label: string; active: boolean; onPress: () => void; tone?: 'dark' | 'light' }) {
  const c = usePalette(tone);
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={label} hitSlop={{ top: 3, bottom: 3 }} onPress={onPress}>
      <View style={[styles.face, { backgroundColor: active ? c.primary : c.fill }]}>
        <Text style={[font('medium'), styles.label, { color: active ? c.onPrimary : c.ink }]} numberOfLines={1}>{label}</Text>
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  face: { height: 38, paddingHorizontal: 14, borderRadius: RADIUS.tile, borderCurve: 'continuous', justifyContent: 'center' },
  label: { fontSize: 15, lineHeight: 20 }
});
