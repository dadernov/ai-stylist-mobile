import { memo, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Check, Search } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useLanguage, useT } from '../../constants/i18n';
import { plural } from '../../domain/plural';
import { canTryOn } from '../onboarding/firstLookLogic';
import { StageButton } from '../stage/StageButton';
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

/**
 * One garment in the grid: standing in a soft light on the stage's colour, its name under it in plain text. A garment the
 * try-on can dress has a check square at its corner (44 pt to touch): it puts it in the choice; while anything is chosen
 * a tap anywhere on it does, else a tap opens it.
 */
const Tile = memo(function Tile({ item, width, chosen, choosing, onPick, onChoose }: {
  item: WardrobeItem; width: number; chosen: boolean; choosing: boolean; onPick: (item: WardrobeItem) => void; onChoose?: (item: WardrobeItem) => void;
}) {
  const t = useT();
  const c = useStageColors();
  const aspect = usePieceAspect(item);
  const height = Math.round(width * 1.18);
  const choosable = Boolean(onChoose) && canTryOn(item);
  return (
    <View style={{ width }}>
      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={item.name} accessibilityState={choosable ? { selected: chosen } : undefined}
        accessibilityHint={choosing && choosable ? t(chosen ? 'Убрать из выбора' : 'Выбрать для примерки') : undefined}
        onPress={() => (choosing && choosable ? onChoose?.(item) : onPick(item))}>
        <View style={[styles.frame, { width, height, backgroundColor: c.ground, borderColor: chosen ? c.ink : 'transparent' }]}>
          <Spot uri={item.imageUri} aspect={aspect ?? null} width={width * 0.78} height={height * 0.8} reflection={false}
            style={{ position: 'absolute', left: width * 0.11, top: height * 0.07 }} />
        </View>
        <Text style={[font(chosen ? 'semibold' : 'medium'), styles.name, { color: c.ink }]} numberOfLines={2}>{item.name}</Text>
      </AppPressable>
      {choosable ? (
        <AppPressable haptics="selection" accessibilityRole="checkbox" accessibilityState={{ checked: chosen }}
          accessibilityLabel={t('Выбрать для примерки: {name}', { name: item.name })} onPress={() => onChoose?.(item)} style={styles.checkTouch}>
          <View style={[styles.check, chosen ? { backgroundColor: c.primaryFill, borderColor: c.primaryFill } : { borderColor: c.edge, backgroundColor: c.ground }]}>
            {chosen ? <Check size={14} strokeWidth={2.4} color={c.primaryInk} /> : null}
          </View>
        </AppPressable>
      ) : null}
    </View>
  );
});

/**
 * «Все вещи»: the easy way to find a garment. The same category words as on the stage and a search line on top, then
 * the wardrobe as a grid of garments standing in a soft light (two columns on a phone), each named in plain text. A
 * garment tapped comes into the light on the stage and its card opens.
 */
export function AllItemsSheet({ visible, collection, sections, onClose, onPick, chosenIds = [], onChoose, onClearChoice, onTryOnChoice }: {
  visible: boolean; collection: WardrobeItem[]; sections: string[]; onClose: () => void; onPick: (item: WardrobeItem) => void;
  /** The choice for one try-on, shared with the stage: the checks, and the bar «Сбросить» · «Примерить · N вещи» under the grid. */
  chosenIds?: string[]; onChoose?: (item: WardrobeItem) => void; onClearChoice?: () => void; onTryOnChoice?: () => void;
}) {
  const t = useT();
  const { lang } = useLanguage();
  const chosen = useMemo(() => new Set(chosenIds), [chosenIds]);
  const count = chosenIds.length;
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
        style={styles.grid} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        renderItem={({ item }) => <Tile item={item} width={tile} chosen={chosen.has(item.id)} choosing={count > 0} onPick={onPick} onChoose={onChoose} />}
        ListEmptyComponent={<Text style={[font('regular'), styles.none, { color: c.soft }]}>{t('Ничего не нашлось. Попробуй другое слово.')}</Text>} />
      {/* The choice's bar, under the grid while anything is chosen: the same as on the stage. */}
      {count && onTryOnChoice ? (
        <View style={[styles.bar, { borderTopColor: c.line }]}>
          <StageButton variant="secondary" label={t('Сбросить')} onPress={() => onClearChoice?.()} compact={width < 360} style={styles.reset} />
          <StageButton label={width < 360 ? t('Примерить · {count}', { count })
            : t(plural(count, lang, { one: 'Примерить · {count} вещь', few: 'Примерить · {count} вещи', many: 'Примерить · {count} вещей' }), { count })}
            onPress={onTryOnChoice} compact={width < 360} style={styles.even} />
        </View>
      ) : null}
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
  grid: { flex: 1 },
  list: { gap: 18, paddingTop: 8, paddingBottom: 16 },
  frame: { borderRadius: 2, overflow: 'hidden', borderWidth: 1 },
  checkTouch: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  check: { width: 24, height: 24, borderRadius: 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', gap: 10, paddingTop: 10, paddingBottom: 8, borderTopWidth: StyleSheet.hairlineWidth },
  reset: { flex: 0.62 },
  even: { flex: 1 },
  name: { fontSize: 15, lineHeight: 20, marginTop: 8 },
  none: { fontSize: 15, lineHeight: 22, paddingTop: 10 }
});
