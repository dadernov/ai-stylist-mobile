import { useMemo, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { RADII, ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../constants/ThemeContext';
import { useT } from '../constants/i18n';
import { WardrobeItem } from '../data/mock';
import { AppPressable } from './AppPressable';
import { GarmentImage } from './studio/Garment';
import { paperFor } from './studio/paper';
import { PaperSurface } from './studio/PaperBackdrop';
import { font, serif } from './studio/studio';
import { SheetStrip } from './ui/FormScrollView';
import { PillButton } from './ui/PillButton';

const SLOTS: { section: string; title: string }[] = [
  { section: 'Верх', title: 'Верх' }, { section: 'Низ', title: 'Низ' }, { section: 'Обувь', title: 'Обувь' },
  { section: 'Верхняя одежда', title: 'Верхняя одежда' }, { section: 'Сумки', title: 'Сумка' }
];

/**
 * A favourite's name and pieces, one piece per section. A second layer or an accessory has no row here: it stays in the
 * look as it was. The name is set in the display face, as it reads on the cover; each piece stands on its own paper,
 * the chosen one ringed in ink.
 */
export function LookEditor({ title, itemIds, items, onSave, onCancel }: {
  title: string; itemIds: string[]; items: WardrobeItem[]; onSave: (title: string, itemIds: string[]) => void; onCancel: () => void;
}) {
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [name, setName] = useState(title);
  const inLook = useMemo(() => [...new Set(itemIds)].map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[], [itemIds, items]);
  const firstOf = (section: string) => inLook.find(item => item.section === section);
  const [picked, setPicked] = useState<Record<string, WardrobeItem | undefined>>(() => Object.fromEntries(SLOTS.map(slot => [slot.section, firstOf(slot.section)])));
  const kept = inLook.filter(item => !SLOTS.some(slot => firstOf(slot.section)?.id === item.id));
  const selection = [...SLOTS.flatMap(slot => picked[slot.section] ? [picked[slot.section]!] : []), ...kept];
  return <>
    <View>
      <Text style={[font('medium'), styles.label]}>{t('Название')}</Text>
      <TextInput style={[serif('light'), styles.input]} placeholder={t('Название')} placeholderTextColor={colors.muted} value={name} onChangeText={setName} accessibilityLabel={t('Название')}
        multiline scrollEnabled={false} returnKeyType="done" submitBehavior="blurAndSubmit" onSubmitEditing={Keyboard.dismiss} />
    </View>
    {SLOTS.map((slot, n) => {
      const selected = picked[slot.section];
      const list = items.filter(item => item.section === slot.section);
      // The name field's own line closes the first group.
      return <View key={slot.section} style={[styles.slot, n === 0 && styles.firstSlot]}>
        <View style={styles.slotHeader}>
          <Text style={[font('medium'), styles.label]}>{t(slot.title)}</Text>
          <Text style={[selected ? serif('regular') : font('regular'), selected ? styles.slotValue : styles.slotEmpty]}>{selected ? selected.name : t('Не выбрано')}</Text>
        </View>
        {list.length ? <SheetStrip showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {list.map(item => {
            const active = selected?.id === item.id;
            return <AppPressable key={item.id} haptics="selection" accessibilityRole="button" accessibilityLabel={item.name} accessibilityState={{ selected: active }} style={styles.card}
              onPress={() => setPicked(current => ({ ...current, [slot.section]: active ? undefined : item }))}>
              <View style={[styles.ring, { borderColor: active ? colors.text : 'transparent' }]}>
                <View style={styles.tile}>
                  <PaperSurface paper={paperFor(item)} />
                  <GarmentImage item={item} print printRadius={2} style={styles.image} />
                </View>
              </View>
              <Text style={[font(active ? 'medium' : 'regular'), styles.cardLabel, { color: active ? colors.text : colors.muted }]} numberOfLines={2}>{item.name}</Text>
            </AppPressable>;
          })}
        </SheetStrip> : <Text style={[font('regular'), styles.none]}>{t('Нет вещей в этой категории')}</Text>}
      </View>;
    })}
    <View style={styles.actions}>
      <PillButton label={t('Сохранить')} style={styles.grow} onPress={() => {
        const ids = selection.map(item => item.id);
        // Nothing picked differently: pieces gone from the wardrobe since aren't a change of the look.
        const same = ids.length === inLook.length && ids.every(id => inLook.some(item => item.id === id));
        onSave(name.trim() || title, same ? itemIds : ids);
      }} />
      <PillButton variant="secondary" label={t('Отмена')} style={styles.grow} onPress={onCancel} />
    </View>
  </>;
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  label: { fontSize: 13, lineHeight: 18, color: c.muted },
  input: { fontSize: 24, lineHeight: 30, color: c.text, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  slot: { gap: 10, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  firstSlot: { borderTopWidth: 0, paddingTop: 2 },
  slotHeader: { gap: 2 },
  slotValue: { color: c.text, fontSize: 18, lineHeight: 23 },
  slotEmpty: { color: c.muted, fontSize: 15, lineHeight: 22 },
  row: { gap: 10, paddingBottom: 2 },
  card: { width: 92, gap: 6 },
  ring: { borderRadius: RADII.print + 3, borderWidth: 2, padding: 2 },
  tile: { height: 100, borderRadius: RADII.print, overflow: 'hidden' },
  image: { position: 'absolute', left: 8, top: 8, right: 8, bottom: 8 },
  cardLabel: { fontSize: 12, lineHeight: 16 },
  none: { fontSize: 13, lineHeight: 18, color: c.muted },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  grow: { flex: 1 }
});
