import { StyleSheet, Text, View } from 'react-native';
import { useStageColors } from '../stage/tokens';
import { font } from '../studio/studio';

/** A line under the chosen frame's tools: an error in words with the red dot, else a quiet note (saved, a warning). */
export function RollMessage({ error, note }: { error?: string | null; note?: string | null }) {
  const c = useStageColors();
  if (!error && !note) return null;
  return (
    <View style={styles.row}>
      {error ? <View style={[styles.dot, { backgroundColor: c.tally }]} /> : null}
      <Text accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite" style={[font('regular'), styles.text, { color: error ? c.ink : c.soft }]}
        numberOfLines={2}>{error || note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 6 },
  text: { flexShrink: 1, fontSize: 13, lineHeight: 18 }
});
