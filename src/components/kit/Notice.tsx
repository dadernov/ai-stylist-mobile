import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import { TYPE } from '../../constants/theme';
import { usePalette } from './palette';

/** Something went wrong, or needs a look: said in words, with the alert mark before them. */
export function Notice({ children, tone, style }: { children: ReactNode; tone?: 'dark' | 'light'; style?: StyleProp<ViewStyle> }) {
  const c = usePalette(tone);
  return (
    <View accessibilityRole="alert" style={[styles.row, style]}>
      <AlertCircle size={18} strokeWidth={1.75} color={c.accent} style={styles.icon} />
      <Text style={[TYPE.body, styles.words, { color: c.ink }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  icon: { marginTop: 2 },
  words: { flexShrink: 1 }
});
