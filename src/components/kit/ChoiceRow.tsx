import { ReactNode } from 'react';
import { StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { Choice } from './Choice';
import { FadeRow } from './FadeRow';

/** One choice among several on a line that scrolls to the screen's edges (`side`: the margin it starts from). */
export function ChoiceRow<T extends string>({ options, value, onChange, side = 20, before, style }: {
  options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; side?: number;
  /** Something first on the line (a filter that can be taken off). */
  before?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <FadeRow style={[styles.row, { marginHorizontal: -side }, style]} contentContainerStyle={[styles.content, { paddingHorizontal: side }]}>
      {before}
      {options.map(option => <Choice key={option.value || '—'} label={option.label} active={option.value === value} onPress={() => onChange(option.value)} />)}
    </FadeRow>
  );
}

const styles = StyleSheet.create({
  row: { flexGrow: 0, flexShrink: 0, height: 46 },
  content: { gap: 8, alignItems: 'center' }
});
