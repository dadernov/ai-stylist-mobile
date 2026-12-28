import { ReactNode, useEffect, useRef, useState } from 'react';
import { ScrollViewInstance, StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle } from 'react-native';
import { Choice } from './Choice';
import { FadeRow } from './FadeRow';

/**
 * One choice among several on a line that scrolls to the screen's edges (`side`: the margin it starts from). The chosen one
 * is always in view: a row opened on a choice further along scrolls to it, and so does one changed from elsewhere.
 */
export function ChoiceRow<T extends string>({ options, value, onChange, side = 20, before, style }: {
  options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; side?: number;
  /** Something first on the line (a filter that can be taken off). */
  before?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { width } = useWindowDimensions();
  const scroller = useRef<ScrollViewInstance>(null);
  const [place, setPlace] = useState<{ value: T; x: number; width: number } | null>(null);
  const placed = useRef(false);
  useEffect(() => {
    if (!place || place.value !== value) return;
    // The first time it simply stands there; later it slides.
    scroller.current?.scrollTo({ x: Math.max(0, place.x - Math.max(side, (width - place.width) / 2 - side)), animated: placed.current });
    placed.current = true;
  }, [place?.value, place?.x, value]);
  const places = useRef(new Map<T, { x: number; width: number }>()).current;
  useEffect(() => { const known = places.get(value); if (known) setPlace({ value, ...known }); }, [value]);
  return (
    <FadeRow scroller={scroller} style={[styles.row, { marginHorizontal: -side }, style]} contentContainerStyle={[styles.content, { paddingHorizontal: side }]}>
      {before}
      {options.map(option => (
        <View key={option.value || '—'} onLayout={event => {
          const { x, width: wide } = event.nativeEvent.layout;
          places.set(option.value, { x, width: wide });
          if (option.value === value) setPlace(current => (current && current.value === value && Math.abs(current.x - x) < 1 ? current : { value, x, width: wide }));
        }}>
          <Choice label={option.label} active={option.value === value} onPress={() => onChange(option.value)} />
        </View>
      ))}
    </FadeRow>
  );
}

const styles = StyleSheet.create({
  row: { flexGrow: 0, flexShrink: 0, height: 46 },
  content: { gap: 8, alignItems: 'center' }
});
