import { memo, useEffect, useMemo, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Check, Search, Shirt, X } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePieceAspect } from '../studio/Garment';
import { fitBox } from '../studio/railMotion';
import { font, isCutout } from '../studio/studio';
import { SheetFlatList } from '../ui/FormScrollView';
import { StageButton } from '../stage/StageButton';
import { StageSheet } from '../stage/StageSheet';
import { StageColors, useStageColors } from '../stage/tokens';

/** A garment the picker offers: whether the try-on can dress it, and why not when it cannot. */
export type PickItem = { item: WardrobeItem; disabled: boolean; status?: string };

const COLUMNS = 3;
const GAP = 10;
/** The tile's shape: a little taller than wide, as a garment mostly is. */
const TILE_ASPECT = 0.84;
const ALL = '__all__';

const tileLight = (c: StageColors) => (c.show ? ['#26262A', '#141416'] as const : ['#FFFFFF', '#ECEBE7'] as const);

/**
 * One garment in the grid: a lit tile with the picture, its name under it. Chosen: a red 1 px frame and a check in the
 * corner. One the try-on cannot dress is dimmed, and says why under its name.
 */
const Cell = memo(function Cell({ entry, chosen, width, onToggle }: { entry: PickItem; chosen: boolean; width: number; onToggle: (item: WardrobeItem) => void }) {
  const t = useT();
  const c = useStageColors();
  const { item, disabled, status } = entry;
  const aspect = usePieceAspect(item);
  // A picture that cannot be read cannot be measured either: said under the name, no second load to find it out.
  const failed = Boolean(item.imageUri) && aspect === null;
  const height = Math.round(width / TILE_ASPECT);
  const cutout = isCutout(item.imageUri);
  const box = fitBox(aspect, width * (cutout ? 0.8 : 0.7), height * (cutout ? 0.8 : 0.72));
  return (
    <AppPressable haptics="selection" accessibilityRole="checkbox" accessibilityLabel={item.name} accessibilityHint={status}
      accessibilityState={{ checked: chosen, disabled }} disabled={disabled} onPress={() => onToggle(item)} style={{ width }}>
      <View style={[styles.tile, { width, height, borderColor: chosen ? c.tally : c.line, opacity: disabled ? 0.4 : 1 }]}>
        <LinearGradient colors={tileLight(c)} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={styles.picture} pointerEvents="none">
          {item.imageUri && !failed ? (cutout
            ? <Image source={{ uri: item.imageUri }} resizeMode="contain" fadeDuration={0} style={{ width: box.width, height: box.height }} />
            : <View style={[styles.print, { width: box.width + 4, height: box.height + 4 }]}>
                <Image source={{ uri: item.imageUri }} resizeMode="contain" fadeDuration={0} style={{ width: box.width, height: box.height }} />
              </View>)
            : <Shirt size={26} strokeWidth={1.2} color={c.soft} />}
        </View>
        {chosen ? (
          <View pointerEvents="none" style={[styles.check, { backgroundColor: c.primaryFill }]}>
            <Check size={12} strokeWidth={2.6} color={c.primaryInk} />
          </View>
        ) : null}
      </View>
      <Text style={[font(chosen ? 'medium' : 'regular'), styles.name, { color: disabled ? c.soft : c.ink }]} numberOfLines={2}>{item.name}</Text>
      {status || failed ? <Text style={[font('regular'), styles.status, { color: c.soft }]} numberOfLines={2}>{failed ? t('Фото недоступно') : status}</Text> : null}
    </AppPressable>
  );
});

/**
 * The garments to try on: a search line, the sections as a row of plain words, the wardrobe as a grid of three; a tap
 * chooses or takes off (the room's rules decide what a new piece replaces). Something chosen: «Очистить» and
 * «Примерить · N вещи» at the foot, the layers note above them when it applies.
 */
export function PickerSheet({ visible, entries, selectedIds, layersHint, tryOnLabel, onToggle, onClear, onClose, onTryOn, emptyAction }: {
  visible: boolean; entries: PickItem[]; selectedIds: string[]; layersHint: boolean;
  /** «Примерить · 3 вещи», in the plural the count takes. */
  tryOnLabel: string;
  onToggle: (item: WardrobeItem) => void; onClear: () => void; onClose: () => void; onTryOn: () => void;
  /** An empty wardrobe: the way to put the first pieces in. */
  emptyAction?: { label: string; onPress: () => void };
}) {
  const t = useT();
  const c = useStageColors();
  const [query, setQuery] = useState('');
  const [section, setSection] = useState(ALL);
  const [width, setWidth] = useState(0);
  // Each opening starts with the whole wardrobe, not the last search.
  useEffect(() => { if (visible) { setQuery(''); setSection(ALL); } }, [visible]);
  const chosen = useMemo(() => new Set(selectedIds), [selectedIds]);
  const sections = useMemo(() => [...new Set(entries.map(entry => entry.item.section || ''))], [entries]);
  const shown = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase();
    return entries.filter(({ item }) => (section === ALL || (item.section || '') === section)
      && (!wanted || `${item.name} ${item.category} ${item.color} ${t(item.category || '')} ${t(item.color || '')}`.toLocaleLowerCase().includes(wanted)));
  }, [entries, query, section, t]);
  const cell = width ? Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS) : 0;
  const count = selectedIds.length;
  const total = entries.length;
  return (
    <StageSheet visible={visible} title={t('Вещи для примерки')} onClose={onClose} height="90%" scroll={false}>
      {total > 6 ? (
        <View style={[styles.search, { borderColor: c.edge }]}>
          <Search size={16} strokeWidth={1.6} color={c.soft} />
          <TextInput value={query} onChangeText={setQuery} placeholder={t('Найти вещь')} placeholderTextColor={c.soft}
            style={[font('regular'), styles.input, { color: c.ink }]} returnKeyType="done" accessibilityLabel={t('Найти вещь')} />
          {query ? <AppPressable accessibilityRole="button" accessibilityLabel={t('Очистить поиск')} onPress={() => setQuery('')} hitSlop={10} style={styles.clear}>
            <X size={16} strokeWidth={1.6} color={c.soft} />
          </AppPressable> : null}
        </View>
      ) : null}
      {sections.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.wordsScroller} contentContainerStyle={styles.words}>
          {[ALL, ...sections].map(value => {
            const on = value === section;
            return (
              <AppPressable key={value || '—'} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={{ top: 8, bottom: 8 }}
                onPress={() => setSection(value)} style={styles.word}>
                {on ? <View style={[styles.wordDot, { backgroundColor: c.tally }]} /> : null}
                <Text style={[font(on ? 'medium' : 'regular'), styles.wordText, { color: on ? c.ink : c.soft }]}>{value === ALL ? t('Все') : t(value || 'Другое')}</Text>
              </AppPressable>
            );
          })}
        </ScrollView>
      ) : null}
      <View style={styles.listBox} onLayout={event => { const next = Math.floor(event.nativeEvent.layout.width); setWidth(value => (value === next ? value : next)); }}>
        {cell ? (
          <SheetFlatList data={shown} key={`grid${cell}`} numColumns={COLUMNS} keyExtractor={entry => entry.item.id} extraData={chosen}
            showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            columnWrapperStyle={styles.columns} contentContainerStyle={styles.list}
            renderItem={({ item: entry }) => <Cell entry={entry} chosen={chosen.has(entry.item.id)} width={cell} onToggle={onToggle} />}
            ListEmptyComponent={<View style={styles.none}>
              <Text style={[font('regular'), styles.noneText, { color: c.soft }]}>{t(total ? 'Ничего не найдено' : 'Гардероб пока пуст')}</Text>
              {!total && emptyAction ? <StageButton variant="secondary" label={emptyAction.label} onPress={emptyAction.onPress} /> : null}
            </View>} />
        ) : null}
      </View>
      {count ? (
        <View style={[styles.foot, { borderTopColor: c.line }]}>
          {layersHint ? <Text style={[font('regular'), styles.hint, { color: c.soft }]}>
            {t('До четырёх слоёв верха: они надеваются в естественном порядке. Например, футболка окажется под лонгсливом, а куртка — поверх всего.')}
          </Text> : null}
          <View style={styles.footRow}>
            <StageButton variant="secondary" label={t('Очистить')} onPress={onClear} />
            <StageButton label={tryOnLabel} onPress={onTryOn} style={styles.tryOn} />
          </View>
        </View>
      ) : null}
    </StageSheet>
  );
}

const styles = StyleSheet.create({
  // A line to write on, not a field in a box.
  search: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1 },
  input: { flex: 1, minWidth: 0, fontSize: 15, height: '100%' },
  clear: { padding: 6 },
  wordsScroller: { flexGrow: 0, marginHorizontal: -20 },
  words: { gap: 20, paddingHorizontal: 20, alignItems: 'center', minHeight: 40 },
  word: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40 },
  wordDot: { width: 5, height: 5, borderRadius: 2.5 },
  wordText: { fontSize: 15, lineHeight: 20 },
  listBox: { flex: 1, minHeight: 120 },
  list: { paddingTop: 4, paddingBottom: 12, gap: 16 },
  columns: { gap: GAP },
  tile: { borderRadius: 2, borderWidth: 1, overflow: 'hidden' },
  picture: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  print: { backgroundColor: '#F2F0EB', padding: 2, borderRadius: 1 },
  check: { position: 'absolute', right: 5, top: 5, width: 20, height: 20, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 13, lineHeight: 17, marginTop: 6 },
  status: { fontSize: 12, lineHeight: 16, marginTop: 2 },
  none: { gap: 14, paddingTop: 10 },
  noneText: { fontSize: 15, lineHeight: 22 },
  foot: { gap: 10, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  footRow: { flexDirection: 'row', gap: 10 },
  tryOn: { flex: 1 },
  hint: { fontSize: 13, lineHeight: 18 }
});
