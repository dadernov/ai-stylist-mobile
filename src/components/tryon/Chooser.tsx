import { memo, useMemo, useState } from 'react';
import { FlatList, Image, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { RADIUS, TYPE } from '../../constants/theme';
import { ChoiceRow } from '../kit/ChoiceRow';
import { EmptyState } from '../kit/EmptyState';
import { SearchField } from '../kit/SearchField';
import { Tile } from '../kit/Tile';
import { font } from '../kit/text';
import { isCutout } from '../../domain/cutout';
import { usePalette } from '../kit/palette';
import { Check, Shirt } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePieceAspect } from '../studio/Garment';
import { fitBox } from '../studio/railMotion';

/** A garment the chooser offers: whether the try-on can dress it, and why not when it cannot. */
export type PickItem = { item: WardrobeItem; disabled: boolean; status?: string };

/** Three squares a row on every phone (320 to 430 pt). */
export const CHOOSER_COLUMNS = 3;
export const CHOOSER_GAP = 10;
const ALL = '__all__';

/** The side of a square for a grid `width` wide. */
export const chooserCell = (width: number) => Math.floor((width - CHOOSER_GAP * (CHOOSER_COLUMNS - 1)) / CHOOSER_COLUMNS);

/**
 * One garment: a square tile with the whole picture in it, its name under it. Chosen: a frame in the ink and a check in the
 * corner. One the try-on cannot dress is dimmed, says why under its name, and cannot be chosen.
 */
const Cell = memo(function Cell({ entry, chosen, side, onToggle }: { entry: PickItem; chosen: boolean; side: number; onToggle: (item: WardrobeItem) => void }) {
  const t = useT();
  const c = usePalette();
  const { item, disabled, status } = entry;
  const aspect = usePieceAspect(item);
  // A picture that cannot be read cannot be measured either: said under the name, no second load to find it out.
  const failed = Boolean(item.imageUri) && aspect === null;
  const cutout = isCutout(item.imageUri);
  const box = fitBox(aspect, side * (cutout ? 0.8 : 0.7), side * (cutout ? 0.8 : 0.72));
  return (
    <AppPressable haptics="selection" accessibilityRole="checkbox" accessibilityLabel={item.name} accessibilityHint={status}
      accessibilityState={{ checked: chosen, disabled }} disabled={disabled} onPress={() => onToggle(item)} style={{ width: side }}>
      <Tile radius={RADIUS.control} style={{ width: side, height: side, opacity: disabled ? 0.4 : 1 }}>
        <View style={styles.picture} pointerEvents="none">
          {item.imageUri && !failed ? (cutout
            ? <Image source={{ uri: item.imageUri }} resizeMode="contain" fadeDuration={0} style={{ width: box.width, height: box.height }} />
            : <Image source={{ uri: item.imageUri }} resizeMode="contain" fadeDuration={0} style={{ width: box.width, height: box.height, borderRadius: RADIUS.mark }} />)
            : <Shirt size={26} strokeWidth={1.4} color={c.soft} />}
        </View>
        {chosen ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frame, { borderColor: c.ink }]} /> : null}
        {chosen ? (
          <View pointerEvents="none" style={[styles.check, { backgroundColor: c.primary }]}>
            <Check size={13} strokeWidth={2.6} color={c.onPrimary} />
          </View>
        ) : null}
      </Tile>
      <Text style={[font(chosen ? 'medium' : 'regular'), styles.name, { color: disabled ? c.soft : c.ink }]} numberOfLines={2}>{item.name}</Text>
      {status || failed ? <Text style={[font('regular'), styles.status, { color: c.soft }]} numberOfLines={2}>{failed ? t('Фото недоступно') : status}</Text> : null}
    </AppPressable>
  );
});

/**
 * «Примерка» before a try-on: the whole wardrobe to choose from, in place of the photo. A search line (a long wardrobe),
 * the sections as a row of choices, then the garments as squares, three a row, scrolling down; a tap chooses or
 * takes off (the room's rules decide what a new piece replaces). The bar under it is the screen's (FittingRoom).
 */
export function Chooser({ entries, selectedIds, onToggle, empty, emptyAction }: {
  entries: PickItem[]; selectedIds: string[]; onToggle: (item: WardrobeItem) => void;
  /** An empty wardrobe: what is said in place of the grid. */
  empty: string;
  /** …and the way out of it (to the wardrobe, to add the first garment): an empty room is never a dead end. */
  emptyAction?: { label: string; onPress: () => void };
}) {
  const t = useT();
  const c = usePalette();
  const [query, setQuery] = useState('');
  const [section, setSection] = useState(ALL);
  const [width, setWidth] = useState(0);
  const chosen = useMemo(() => new Set(selectedIds), [selectedIds]);
  const sections = useMemo(() => [...new Set(entries.map(entry => entry.item.section || ''))], [entries]);
  // The section shown gone from the wardrobe: back to all of it.
  const current = section === ALL || sections.includes(section) ? section : ALL;
  const shown = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase();
    return entries.filter(({ item }) => (current === ALL || (item.section || '') === current)
      && (!wanted || `${item.name} ${item.category} ${item.color} ${t(item.category || '')} ${t(item.color || '')}`.toLocaleLowerCase().includes(wanted)));
  }, [entries, query, current, t]);
  const side = width ? chooserCell(width) : 0;
  const total = entries.length;
  // A short phone keeps the height for the garments: the search comes only with a long wardrobe.
  const short = useWindowDimensions().height < 700;
  return (
    <View style={styles.chooser}>
      {total > (short ? 24 : 6) ? (
        <SearchField label={t('Найти вещь')} value={query} onChange={setQuery} style={styles.search} />
      ) : null}
      {sections.length > 1 ? <ChoiceRow options={[ALL, ...sections].map(value => ({ value, label: value === ALL ? t('Все') : t(value || 'Другое') }))} value={current} onChange={setSection} /> : null}
      <View style={styles.listBox} onLayout={event => { const next = Math.floor(event.nativeEvent.layout.width); setWidth(value => (value === next ? value : next)); }}>
        {side ? (
          <FlatList data={shown} key={`grid${side}`} numColumns={CHOOSER_COLUMNS} keyExtractor={entry => entry.item.id} extraData={chosen}
            showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} initialNumToRender={12} windowSize={7}
            columnWrapperStyle={styles.columns} contentContainerStyle={styles.list}
            renderItem={({ item: entry }) => <Cell entry={entry} chosen={chosen.has(entry.item.id)} side={side} onToggle={onToggle} />}
            ListEmptyComponent={total ? <Text style={[TYPE.body, styles.none, { color: c.soft }]}>{t('Ничего не найдено')}</Text>
              : <EmptyState icon={Shirt} title={empty} actionLabel={emptyAction?.label} onAction={emptyAction?.onPress} />} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chooser: { flex: 1 },
  search: { marginTop: 8, marginBottom: 8 },
  listBox: { flex: 1, minHeight: 60 },
  list: { paddingTop: 8, paddingBottom: 16, gap: 16 },
  columns: { gap: CHOOSER_GAP },
  frame: { borderWidth: 2, borderRadius: RADIUS.control, borderCurve: 'continuous' },
  picture: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  check: { position: 'absolute', right: 6, top: 6, width: 22, height: 22, borderRadius: RADIUS.mark, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 13, lineHeight: 17, marginTop: 6 },
  status: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  none: { paddingTop: 10 }
});
