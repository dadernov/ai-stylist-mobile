import { useMemo, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { useT } from '../constants/i18n';
import { WardrobeItem } from '../data/mock';
import { AppPressable } from './AppPressable';
import { StageButton } from './stage/StageButton';
import { StageColors, useStageColors } from './stage/tokens';
import { GarmentImage } from './studio/Garment';
import { font } from './studio/studio';
import { SheetStrip } from './ui/FormScrollView';

const SLOTS: { section: string; title: string }[] = [
  { section: 'Верх', title: 'Верх' }, { section: 'Низ', title: 'Низ' }, { section: 'Обувь', title: 'Обувь' },
  { section: 'Верхняя одежда', title: 'Верхняя одежда' }, { section: 'Сумки', title: 'Сумка' }
];

/**
 * A favourite's name and pieces, one piece per section. A second layer or an accessory has no row here: it stays in the
 * look as it was. Each section a mono note and a strip of squared tiles, the chosen one framed in red (light, 1 px).
 */
export function LookEditor({ title, itemIds, items, onSave, onCancel }: {
  title: string; itemIds: string[]; items: WardrobeItem[]; onSave: (title: string, itemIds: string[]) => void; onCancel: () => void;
}) {
  const t = useT();
  const c = useStageColors();
  const styles = useMemo(() => makeStyles(c), [c]);
  const [name, setName] = useState(title);
  const inLook = useMemo(() => [...new Set(itemIds)].map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[], [itemIds, items]);
  const firstOf = (section: string) => inLook.find(item => item.section === section);
  const [picked, setPicked] = useState<Record<string, WardrobeItem | undefined>>(() => Object.fromEntries(SLOTS.map(slot => [slot.section, firstOf(slot.section)])));
  const kept = inLook.filter(item => !SLOTS.some(slot => firstOf(slot.section)?.id === item.id));
  const selection = [...SLOTS.flatMap(slot => picked[slot.section] ? [picked[slot.section]!] : []), ...kept];
  return <>
    <View>
      <Text style={[font('medium'), styles.label]}>{t('Название')}</Text>
      <TextInput style={[font('semibold'), styles.input]} placeholder={t('Название')} placeholderTextColor={c.faint} value={name} onChangeText={setName} accessibilityLabel={t('Название')}
        multiline scrollEnabled={false} returnKeyType="done" submitBehavior="blurAndSubmit" onSubmitEditing={Keyboard.dismiss} />
    </View>
    {SLOTS.map((slot, n) => {
      const selected = picked[slot.section];
      const list = items.filter(item => item.section === slot.section);
      // The name field's own line closes the first group.
      return <View key={slot.section} style={[styles.slot, n === 0 && styles.firstSlot]}>
        <View style={styles.slotHeader}>
          <Text style={[font('medium'), styles.label]}>{t(slot.title)}</Text>
          <Text style={[selected ? font('semibold') : font('regular'), selected ? styles.slotValue : styles.slotEmpty]}>{selected ? selected.name : t('Не выбрано')}</Text>
        </View>
        {list.length ? <SheetStrip showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {list.map(item => {
            const active = selected?.id === item.id;
            return <AppPressable key={item.id} haptics="selection" accessibilityRole="button" accessibilityLabel={item.name} accessibilityState={{ selected: active }} style={styles.card}
              onPress={() => setPicked(current => ({ ...current, [slot.section]: active ? undefined : item }))}>
              <View style={[styles.tile, { borderColor: active ? c.tally : 'transparent' }]}>
                <GarmentImage item={item} print printRadius={1} style={styles.image} />
              </View>
              <Text style={[font(active ? 'medium' : 'regular'), styles.cardLabel, { color: active ? c.ink : c.soft }]} numberOfLines={2}>{item.name}</Text>
            </AppPressable>;
          })}
        </SheetStrip> : <Text style={[font('regular'), styles.none]}>{t('Нет вещей в этой категории')}</Text>}
      </View>;
    })}
    <View style={styles.actions}>
      <StageButton label={t('Сохранить')} style={styles.grow} onPress={() => {
        const ids = selection.map(item => item.id);
        // Nothing picked differently: pieces gone from the wardrobe since aren't a change of the look.
        const same = ids.length === inLook.length && ids.every(id => inLook.some(item => item.id === id));
        onSave(name.trim() || title, same ? itemIds : ids);
      }} />
      <StageButton variant="secondary" label={t('Отмена')} style={styles.grow} onPress={onCancel} />
    </View>
  </>;
}

const makeStyles = (c: StageColors) => StyleSheet.create({
  label: { fontSize: 14, lineHeight: 19, color: c.soft },
  input: { fontSize: 24, lineHeight: 30, color: c.ink, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.edge },
  slot: { gap: 10, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  firstSlot: { borderTopWidth: 0, paddingTop: 2 },
  slotHeader: { gap: 4 },
  slotValue: { color: c.ink, fontSize: 18, lineHeight: 23 },
  slotEmpty: { color: c.soft, fontSize: 15, lineHeight: 22 },
  row: { gap: 10, paddingBottom: 2 },
  card: { width: 88, gap: 6 },
  tile: { height: 104, borderRadius: 2, borderWidth: 1, overflow: 'hidden', backgroundColor: c.raised },
  image: { position: 'absolute', left: 8, top: 8, right: 8, bottom: 8 },
  cardLabel: { fontSize: 12, lineHeight: 16 },
  none: { fontSize: 13, lineHeight: 18, color: c.soft },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  grow: { flex: 1 }
});
