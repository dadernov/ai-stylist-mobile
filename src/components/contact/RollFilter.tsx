import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { useStageColors } from '../stage/tokens';
import { StudioSheet } from '../studio/StudioSheet';
import { font, mono } from '../studio/studio';
import { SheetFlatList } from '../ui/FormScrollView';

/** A choice of a few printed along the film's edge: mono words, the chosen one with the red dot. */
export function RollWords({ options, value, onChange }: { options: Array<[string, string]>; value: string; onChange: (value: string) => void }) {
  const c = useStageColors();
  return (
    <View style={styles.words}>
      {options.map(([key, label]) => {
        const on = key === value;
        return (
          <AppPressable key={key} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label}
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }} onPress={() => onChange(key)} style={styles.word}>
            {on ? <View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
            <Text style={[mono(500), styles.text, { color: on ? c.ink : c.soft }]} numberOfLines={1}>{label}</Text>
          </AppPressable>
        );
      })}
    </View>
  );
}

/**
 * The garment a roll is filtered by, printed along the film's edge («Вещь: Все вещи ▾»); a tap opens the choice in a
 * sheet: every garment the journal's try-ons wore.
 */
export function GarmentFilter({ labels, value, onChange }: { labels: Record<string, string>; value: string; onChange: (value: string) => void }) {
  const t = useT();
  const c = useStageColors();
  const [open, setOpen] = useState(false);
  const options = Object.keys(labels);
  return <>
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={`${t('Вещь в образе')}: ${labels[value] || ''}`}
      hitSlop={{ top: 10, bottom: 10 }} onPress={() => setOpen(true)} style={styles.word}>
      {value ? <View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
      <Text style={[mono(500), styles.text, { color: c.ink, flexShrink: 1 }]} numberOfLines={1}>{`${t('Вещь в образе')}: ${labels[value] || ''}`}</Text>
      <ChevronDown size={13} strokeWidth={1.8} color={c.soft} />
    </AppPressable>
    <StudioSheet visible={open} title={t('Вещь в образе')} onClose={() => setOpen(false)} closeLabel={t('Закрыть выбор')} scroll={false}>
      <SheetFlatList data={options} keyExtractor={item => item || '—'} showsVerticalScrollIndicator={false} style={styles.list}
        renderItem={({ item, index }) => {
          const checked = item === value;
          return (
            <AppPressable haptics accessibilityRole="radio" accessibilityState={{ checked }} accessibilityLabel={labels[item]}
              onPress={() => { onChange(item); setOpen(false); }} style={[styles.option, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
              <Text style={[font(checked ? 'semibold' : 'regular'), styles.optionText, { color: c.ink }]}>{labels[item]}</Text>
              {checked ? <Check size={18} strokeWidth={1.8} color={c.ink} /> : null}
            </AppPressable>
          );
        }} />
    </StudioSheet>
  </>;
}

const styles = StyleSheet.create({
  words: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  word: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28, maxWidth: '100%' },
  dot: { width: 5, height: 5, borderRadius: 2.5, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  text: { fontSize: 10, lineHeight: 14, letterSpacing: 1.3, textTransform: 'uppercase' },
  list: { flexGrow: 0, flexShrink: 1 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  optionText: { flex: 1, fontSize: 15, lineHeight: 20 }
});
