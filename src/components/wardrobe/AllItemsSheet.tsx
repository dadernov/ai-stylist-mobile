import { memo, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Search } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePieceAspect } from '../studio/Garment';
import { font } from '../studio/studio';
import { SheetFlatList } from '../ui/FormScrollView';
import { Spot } from '../stage/Spot';
import { StageSheet } from '../stage/StageSheet';
import { useStageColors } from '../stage/tokens';
import { categoryWords } from './collection';

const GAP = 12;
/** The sheet's side padding (StudioSheet's body). */
const SIDE = 20;

/** One garment in the grid: standing in a soft light on the stage's colour, its name under it in plain text. */
const Tile = memo(function Tile({ item, width, onPick }: { item: WardrobeItem; width: number; onPick: (item: WardrobeItem) => void }) {
  const c = useStageColors();
  const aspect = usePieceAspect(item);
  const height = Math.round(width * 1.18);
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={item.name} onPress={() => onPick(item)} style={{ width }}>
      <View style={[styles.frame, { width, height, backgroundColor: c.ground }]}>
        <Spot uri={item.imageUri} aspect={aspect ?? null} width={width * 0.78} height={height * 0.8} reflection={false}
          style={{ position: 'absolute', left: width * 0.11, top: height * 0.07 }} />
      </View>
      <Text style={[font('medium'), styles.name, { color: c.ink }]} numberOfLines={2}>{item.name}</Text>
    </AppPressable>
  );
});

/**
 * «Все вещи»: the easy way to find a garment. The same category words as on the stage and a search line on top, then
 * the wardrobe as a grid of garments standing in a soft light (two columns on a phone), each named in plain text. A
 * garment tapped comes into the light on the stage and its card opens.
 */
export function AllItemsSheet({ visible, collection, sections, onClose, onPick }: {
  visible: boolean; collection: WardrobeItem[]; sections: string[]; onClose: () => void; onPick: (item: WardrobeItem) => void;
}) {
  const t = useT();
  const c = useStageColors();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [section, setSection] = useState('Все');
  const words = useMemo(() => categoryWords(collection, sections), [collection, sections]);
  const inner = Math.min(width, 600) - SIDE * 2;
  const columns = inner >= 520 ? 3 : 2;
  const tile = Math.floor((inner - GAP * (columns - 1)) / columns);
  const found = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase();
    return collection.filter(item => (section === 'Все' || item.section === section)
      && (!wanted || `${item.name} ${item.category} ${item.color} ${t(item.category || '')} ${t(item.color || '')}`.toLocaleLowerCase().includes(wanted)));
  }, [collection, query, section, t]);
  return (
    <StageSheet visible={visible} title={t('Все вещи')} onClose={onClose} height="90%" scroll={false}>
      <View style={[styles.search, { borderColor: c.edge }]}>
        <Search size={17} strokeWidth={1.7} color={c.soft} />
        <TextInput value={query} onChangeText={setQuery} placeholder={t('Найти вещь')} placeholderTextColor={c.soft}
          style={[font('regular'), styles.input, { color: c.ink }]} returnKeyType="done" accessibilityLabel={t('Найти вещь')} />
      </View>
      {words.length > 2 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.wordList} contentContainerStyle={styles.words} keyboardShouldPersistTaps="handled">
          {words.map(word => {
            const on = section === word;
            return (
              <AppPressable key={word || '—'} haptics="selection" accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={8}
                onPress={() => setSection(word)} style={styles.word}>
                <Text style={[font(on ? 'semibold' : 'regular'), styles.wordText, { color: on ? c.ink : c.soft }]}>{t(word)}</Text>
                <View style={[styles.underline, { backgroundColor: on ? c.tally : 'transparent' }]} />
              </AppPressable>
            );
          })}
        </ScrollView>
      ) : null}
      <SheetFlatList key={`grid:${columns}`} data={found} numColumns={columns} keyExtractor={item => item.id} columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        renderItem={({ item }) => <Tile item={item} width={tile} onPick={onPick} />}
        ListEmptyComponent={<Text style={[font('regular'), styles.none, { color: c.soft }]}>{t('Ничего не нашлось. Попробуй другое слово.')}</Text>} />
    </StageSheet>
  );
}

const styles = StyleSheet.create({
  // A line to write on, not a field in a box.
  search: { height: 46, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1 },
  input: { flex: 1, fontSize: 16, height: '100%' },
  // Its own height: the grid under it takes the rest of the sheet, the words are never squeezed.
  wordList: { flexGrow: 0, flexShrink: 0, height: 48, marginHorizontal: -SIDE },
  words: { gap: 20, paddingHorizontal: SIDE, minHeight: 44, alignItems: 'center' },
  word: { minHeight: 40, justifyContent: 'center' },
  wordText: { fontSize: 15, lineHeight: 20 },
  // The active word: a short red line under it (light, not a fill).
  underline: { height: 2, marginTop: 4, borderRadius: 1 },
  list: { gap: 18, paddingTop: 8, paddingBottom: 16 },
  frame: { borderRadius: 2, overflow: 'hidden' },
  name: { fontSize: 15, lineHeight: 20, marginTop: 8 },
  none: { fontSize: 15, lineHeight: 22, paddingTop: 10 }
});
