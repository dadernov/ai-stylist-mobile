import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../constants/ThemeContext';
import { font, hairline, mono } from './studio/studio';

/**
 * A garment's facts as show notes: a mono label and its value per row between hairlines, straight on the sheet (no card
 * on a card). Rows without a value are left out.
 */
export function GarmentLabel({ rows }: { rows: [string, string | undefined | null][] }) {
  const { colors, isDark } = useTheme();
  const filled = rows.filter(([, value]) => value && value.trim());
  if (!filled.length) return null;
  const rule = hairline(isDark);
  return (
    <View style={[styles.label, { borderColor: rule }]} accessibilityRole="summary">
      {filled.map(([name, value], index) => (
        <View key={name} style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: rule }]}>
          <Text style={[mono(500), styles.name, { color: colors.muted }]}>{name}</Text>
          <Text style={[font('medium'), styles.value, { color: colors.text }]} numberOfLines={2}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12 },
  name: { width: 112, fontSize: 10, lineHeight: 14, letterSpacing: 1.3, textTransform: 'uppercase' },
  value: { flex: 1, fontSize: 15, lineHeight: 20 }
});
