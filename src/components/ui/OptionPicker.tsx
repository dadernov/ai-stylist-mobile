import { useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { SheetFlatList } from './FormScrollView';
import { Check, ChevronDown, Search } from 'lucide-react-native';
import { AppPressable } from '../AppPressable';
import { RADIUS } from '../../constants/theme';
import { useT } from '../../constants/i18n';
import { Sheet } from '../kit/Sheet';
import { font } from '../kit/text';
import { usePalette } from '../kit/palette';

/** A choice among many: a field like the form's inputs that opens the options in a sheet, with search for long lists. */
export function OptionPicker({ options, value, onChange, label = 'Выбрать', swatches, labels = {} }: {
  options: string[]; value: string; onChange: (value: string) => void; label?: string; swatches?: Record<string, string>; labels?: Record<string, string>;
}) {
  const c = usePalette();
  const t = useT();
  const display = (value: string) => labels[value] || t(value);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  return <>
    <AppPressable accessibilityRole="button" accessibilityLabel={`${t(label)}: ${display(value) || t('Не выбрано')}`} onPress={() => { Keyboard.dismiss(); setSearch(''); setOpen(true); }}
      style={[styles.trigger, { backgroundColor: c.fill }]}>
      {swatches?.[value] && <View style={[styles.swatch, { backgroundColor: swatches[value], borderColor: c.edge }]} />}
      <Text style={[font('regular'), styles.value, { color: value ? c.ink : c.soft }]} numberOfLines={1}>{display(value) || t(label)}</Text>
      <ChevronDown size={18} strokeWidth={1.75} color={c.soft} />
    </AppPressable>
    <Sheet visible={open} title={t(label)} onClose={() => setOpen(false)} closeLabel={t('Закрыть выбор')} scroll={false}>
      {options.length > 8 && <View style={[styles.search, { backgroundColor: c.fill }]}>
        <Search size={16} strokeWidth={1.75} color={c.soft} />
        <TextInput accessibilityLabel={t('Поиск вариантов')} placeholder={t('Поиск')} placeholderTextColor={c.soft} value={search} onChangeText={setSearch}
          returnKeyType="done" onSubmitEditing={Keyboard.dismiss} style={[font('regular'), styles.searchInput, { color: c.ink }]} />
      </View>}
      <SheetFlatList data={options.filter(option => display(option).toLocaleLowerCase().includes(search.toLocaleLowerCase()))} keyExtractor={item => item}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onScrollBeginDrag={Keyboard.dismiss} automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false} style={styles.list}
        ListEmptyComponent={<Text style={[font('regular'), styles.empty, { color: c.soft }]}>{t('Ничего не найдено')}</Text>}
        renderItem={({ item, index }) => {
          const checked = value === item;
          return <AppPressable haptics accessibilityRole="radio" accessibilityState={{ checked }} accessibilityLabel={display(item)}
            onPress={() => { Keyboard.dismiss(); onChange(item); setOpen(false); }}
            style={[styles.option, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
            {swatches?.[item] && <View style={[styles.swatch, { backgroundColor: swatches[item], borderColor: c.edge }]} />}
            <Text style={[font(checked ? 'semibold' : 'regular'), styles.value, { color: c.ink }]}>{display(item)}</Text>
            {checked && <Check size={18} strokeWidth={2} color={c.ink} />}
          </AppPressable>;
        }} />
    </Sheet>
  </>;
}

const styles = StyleSheet.create({
  trigger: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderRadius: RADIUS.control, borderCurve: 'continuous' },
  value: { flex: 1, fontSize: 15, lineHeight: 20 },
  search: { height: 46, borderRadius: RADIUS.control, borderCurve: 'continuous', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 15, height: '100%' },
  list: { flexGrow: 0, flexShrink: 1, marginHorizontal: -4 },
  empty: { fontSize: 15, paddingVertical: 16, paddingHorizontal: 4 },
  option: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 4 },
  swatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 1 }
});
