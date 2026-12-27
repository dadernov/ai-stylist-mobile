import { StyleSheet, Text, View } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import { usePalette } from '../kit/palette';
import { font } from '../kit/text';
import { SupportLink } from '../beta/SupportLink';

/** A line under the chosen frame's tools: an error in words with the red dot, else a quiet note (saved, a warning). */
export function LookMessage({ error, note }: { error?: string | null; note?: string | null }) {
  const c = usePalette();
  if (!error && !note) return null;
  return <>
    <View style={styles.row}>
      {error ? <AlertCircle size={15} strokeWidth={1.75} color={c.accent} /> : null}
      <Text accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite" style={[font('regular'), styles.text, { color: error ? c.ink : c.soft }]}
        numberOfLines={2}>{error || note}</Text>
    </View>
    {error ? <SupportLink error={error} screen="favorites" /> : null}
  </>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  text: { flexShrink: 1, fontSize: 13, lineHeight: 18 }
});
