import { StyleSheet, Text, View } from 'react-native';
import { usePalette } from './kit/palette';
import { font } from './kit/text';

/**
 * A garment's facts as plain labelled rows: the label at the left, its value at the right, a hairline between them. Rows without a value are left out.
 */
export function GarmentLabel({ rows }: { rows: [string, string | undefined | null][] }) {
  const c = usePalette();
  const filled = rows.filter(([, value]) => value && value.trim());
  if (!filled.length) return null;
  return (
    <View accessibilityRole="summary">
      {filled.map(([name, value], index) => (
        <View key={name} style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
          <Text style={[font('regular'), styles.name, { color: c.soft }]} numberOfLines={1}>{name}</Text>
          <Text style={[font('medium'), styles.value, { color: c.ink }]} numberOfLines={2}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingVertical: 12 },
  name: { flexShrink: 0, maxWidth: '45%', fontSize: 15, lineHeight: 20 },
  value: { flex: 1, fontSize: 15, lineHeight: 20, textAlign: 'right' }
});
