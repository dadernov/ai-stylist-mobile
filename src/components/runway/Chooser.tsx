import { memo, useMemo, useState } from 'react';
import { FlatList, Image, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { FadeRow } from '../stage/FadeRow';
import { Check, Plus, Search, Shirt, X } from 'lucide-react-native';
import { StageButton } from '../stage/StageButton';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePieceAspect } from '../studio/Garment';
import { fitBox } from '../studio/railMotion';
import { font, isCutout } from '../studio/studio';
import { StageColors, useStageColors } from '../stage/tokens';

/** A garment the chooser offers: whether the try-on can dress it, and why not when it cannot. */
export type PickItem = { item: WardrobeItem; disabled: boolean; status?: string };

/** Three squares a row on every phone (320 to 430 pt). */
export const CHOOSER_COLUMNS = 3;
export const CHOOSER_GAP = 10;
const ALL = '__all__';

/** The side of a square for a grid `width` wide. */
export const chooserCell = (width: number) => Math.floor((width - CHOOSER_GAP * (CHOOSER_COLUMNS - 1)) / CHOOSER_COLUMNS);

const tileLight = (c: StageColors) => (c.show ? ['#26262A', '#141416'] as const : ['#FFFFFF', '#ECEBE7'] as const);

/**
 * One garment: a lit square with the whole picture in it, its name under it. Chosen: a red 1 px frame and a check in the
 * corner. One the try-on cannot dress is dimmed, says why under its name, and cannot be chosen.
 */
const Cell = memo(function Cell({ entry, chosen, side, onToggle }: { entry: PickItem; chosen: boolean; side: number; onToggle: (item: WardrobeItem) => void }) {
  const t = useT();
  const c = useStageColors();
  const { item, disabled, status } = entry;
  const aspect = usePieceAspect(item);
  // A picture that cannot be read cannot be measured either: said under the name, no second load to find it out.
  const failed = Boolean(item.imageUri) && aspect === null;
  const cutout = isCutout(item.imageUri);
  const box = fitBox(aspect, side * (cutout ? 0.8 : 0.7), side * (cutout ? 0.8 : 0.72));
  return (
    <AppPressable haptics="selection" accessibilityRole="checkbox" accessibilityLabel={item.name} accessibilityHint={status}
      accessibilityState={{ checked: chosen, disabled }} disabled={disabled} onPress={() => onToggle(item)} style={{ width: side }}>
      <View style={[styles.tile, { width: side, height: side, borderColor: chosen ? c.tally : c.line, opacity: disabled ? 0.4 : 1 }]}>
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
            <Check size={13} strokeWidth={2.6} color={c.primaryInk} />
          </View>
        ) : null}
      </View>
      <Text style={[font(chosen ? 'medium' : 'regular'), styles.name, { color: disabled ? c.soft : c.ink }]} numberOfLines={2}>{item.name}</Text>
      {status || failed ? <Text style={[font('regular'), styles.status, { color: c.soft }]} numberOfLines={2}>{failed ? t('Фото недоступно') : status}</Text> : null}
    </AppPressable>
  );
});

/**
 * «Примерка» before a try-on: the whole wardrobe to choose from, in place of the photo. A search line (a long wardrobe),
 * the sections as a row of plain words, then the garments as squares, three a row, scrolling down; a tap chooses or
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
  const c = useStageColors();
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
  return (
    <View style={styles.chooser}>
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
        <FadeRow style={styles.wordList} contentContainerStyle={styles.words}>
          {[ALL, ...sections].map(value => {
            const on = value === current;
            return (
              <AppPressable key={value || '—'} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={8}
                onPress={() => setSection(value)} style={styles.word}>
                <Text style={[font(on ? 'semibold' : 'regular'), styles.wordText, { color: on ? c.ink : c.soft }]}>{value === ALL ? t('Все') : t(value || 'Другое')}</Text>
                <View style={[styles.underline, { backgroundColor: on ? c.tally : 'transparent' }]} />
              </AppPressable>
            );
          })}
        </FadeRow>
      ) : null}
      <View style={styles.listBox} onLayout={event => { const next = Math.floor(event.nativeEvent.layout.width); setWidth(value => (value === next ? value : next)); }}>
        {side ? (
          <FlatList data={shown} key={`grid${side}`} numColumns={CHOOSER_COLUMNS} keyExtractor={entry => entry.item.id} extraData={chosen}
            showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} initialNumToRender={12} windowSize={7}
            columnWrapperStyle={styles.columns} contentContainerStyle={styles.list}
            renderItem={({ item: entry }) => <Cell entry={entry} chosen={chosen.has(entry.item.id)} side={side} onToggle={onToggle} />}
            ListEmptyComponent={<View style={styles.emptyBox}>
              <Text style={[font('regular'), styles.none, { color: c.soft }]}>{total ? t('Ничего не найдено') : empty}</Text>
              {!total && emptyAction ? <StageButton variant="secondary" icon={Plus} label={emptyAction.label} onPress={emptyAction.onPress} style={styles.emptyButton} /> : null}
            </View>} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chooser: { flex: 1 },
  // A line to write on, not a field in a box.
  search: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, marginTop: 4 },
  input: { flex: 1, minWidth: 0, fontSize: 15, height: '100%' },
  clear: { padding: 6 },
  // The sections: plain words edge to edge, the one shown underlined with a red line of light (as in Гардероб).
  wordList: { flexGrow: 0, flexShrink: 0, height: 48, marginHorizontal: -20 },
  words: { gap: 20, paddingHorizontal: 20, minHeight: 44, alignItems: 'center' },
  word: { minHeight: 40, justifyContent: 'center' },
  wordText: { fontSize: 15, lineHeight: 20 },
  underline: { height: 2, marginTop: 4, borderRadius: 1 },
  listBox: { flex: 1, minHeight: 120 },
  list: { paddingTop: 8, paddingBottom: 16, gap: 16 },
  columns: { gap: CHOOSER_GAP },
  tile: { borderRadius: 2, borderWidth: 1, overflow: 'hidden' },
  picture: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  print: { backgroundColor: '#F2F0EB', padding: 2, borderRadius: 1 },
  check: { position: 'absolute', right: 6, top: 6, width: 22, height: 22, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 13, lineHeight: 17, marginTop: 6 },
  status: { fontSize: 12, lineHeight: 16, marginTop: 2 },
  none: { fontSize: 15, lineHeight: 22, paddingTop: 10 },
  emptyBox: { gap: 14, alignItems: 'flex-start' },
  emptyButton: { alignSelf: 'flex-start', paddingHorizontal: 18 }
});
