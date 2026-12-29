import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Check, Trash2 } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useLanguage, useT } from '../../constants/i18n';
import { plural } from '../../domain/plural';
import { canTryOn } from '../onboarding/firstLookLogic';
import { Button } from '../kit/Button';
import { font } from '../kit/text';
import { RADIUS } from '../../constants/theme';
import { ChoiceRow } from '../kit/ChoiceRow';
import { SearchField } from '../kit/SearchField';
import { Spot } from '../kit/Spot';
import { Tile } from '../kit/Tile';
import { Sheet } from '../kit/Sheet';
import { usePalette } from '../kit/palette';
import { AppPressable } from '../AppPressable';
import { usePieceAspect } from '../studio/Garment';
import { SheetFlatList } from '../ui/FormScrollView';
import { categoryWords } from './collection';

const GAP = 12;
/** The sheet's side padding (Sheet's body). */
const SIDE = 20;

/**
 * One garment in the grid: on its tile, its name under it in plain text. A garment the
 * try-on can dress has a check square at its corner (44 pt to touch): it puts it in the choice; while anything is chosen
 * a tap anywhere on it does, else a tap opens it. While garments are marked to be deleted every one has the square and a tap
 * marks it; a marked one fades, as if on its way out.
 */
const Garment = memo(function Garment({ item, width, chosen, choosing, leaving = false, onPick, onChoose }: {
  item: WardrobeItem; width: number; chosen: boolean; choosing: boolean; leaving?: boolean; onPick: (item: WardrobeItem) => void; onChoose?: (item: WardrobeItem) => void;
}) {
  const t = useT();
  const c = usePalette();
  const aspect = usePieceAspect(item);
  const height = Math.round(width * 1.18);
  const choosable = Boolean(onChoose) && (leaving || canTryOn(item));
  return (
    <View style={{ width }}>
      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={item.name} accessibilityState={choosable ? { selected: chosen } : undefined}
        accessibilityHint={choosing && choosable ? t(chosen ? 'Убрать из выбора' : leaving ? 'Отметить для удаления' : 'Выбрать для примерки') : undefined}
        onPress={() => (choosing && choosable ? onChoose?.(item) : onPick(item))}>
        <Tile radius={RADIUS.control} style={{ width, height }}>
          <Spot uri={item.imageUri} aspect={aspect ?? null} width={width * 0.78} height={height * 0.8} style={{ position: 'absolute', left: width * 0.11, top: height * 0.08, opacity: leaving && chosen ? 0.35 : 1 }} />
          {chosen ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frame, { borderColor: c.ink }]} /> : null}
        </Tile>
        <Text style={[font(chosen ? 'semibold' : 'medium'), styles.name, { color: c.ink }]} numberOfLines={2}>{item.name}</Text>
      </AppPressable>
      {choosable ? (
        <AppPressable haptics="selection" accessibilityRole="checkbox" accessibilityState={{ checked: chosen }}
          accessibilityLabel={t(leaving ? 'Отметить для удаления: {name}' : 'Выбрать для примерки: {name}', { name: item.name })} onPress={() => onChoose?.(item)} style={styles.checkTouch}>
          <View style={[styles.check, chosen ? { backgroundColor: c.primary, borderColor: c.primary } : { borderColor: c.edge, backgroundColor: c.surface }]}>
            {chosen ? <Check size={14} strokeWidth={2.4} color={c.onPrimary} /> : null}
          </View>
        </AppPressable>
      ) : null}
    </View>
  );
});

/**
 * «Все вещи»: the easy way to find a garment. The same category words as on the stage and a search line on top, then
 * the wardrobe as a grid of garments on tiles (two columns on a phone), each named in plain text. A
 * garment tapped comes into the light on the stage and its card opens. «Удалить» turns the taps into marks and the bar under
 * the grid into «Отмена» · «Удалить N вещей», so a wardrobe is cleaned in one go.
 */
export function AllItemsSheet({ visible, collection, sections, onClose, onPick, chosenIds = [], onChoose, onClearChoice, onTryOnChoice, onDelete }: {
  visible: boolean; collection: WardrobeItem[]; sections: string[]; onClose: () => void; onPick: (item: WardrobeItem) => void;
  /** The choice for one try-on, shared with the stage: the checks, and the bar «Сбросить» · «Примерить N вещи» under the grid. */
  chosenIds?: string[]; onChoose?: (item: WardrobeItem) => void; onClearChoice?: () => void; onTryOnChoice?: () => void;
  /** Deleting, asked first by the screen; `after` runs once they are gone. */
  onDelete?: (ids: string[], after?: () => void) => void;
}) {
  const t = useT();
  const { lang } = useLanguage();
  // The garments marked to be deleted; null while nothing is being deleted. Closed, the marks are forgotten.
  const [leaving, setLeaving] = useState<string[] | null>(null);
  useEffect(() => { if (!visible) setLeaving(null); }, [visible]);
  const mark = useCallback((item: WardrobeItem) => setLeaving(marks => (marks || []).includes(item.id) ? marks!.filter(id => id !== item.id) : [...(marks || []), item.id]), []);
  const chosen = useMemo(() => new Set(leaving || chosenIds), [leaving, chosenIds]);
  const count = chosenIds.length;
  const c = usePalette();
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
    <Sheet visible={visible} title={t('Все вещи')} onClose={onClose} height="90%" scroll={false}>
      <SearchField label={t('Найти вещь')} value={query} onChange={setQuery} />
      {words.length > 2 ? <ChoiceRow options={words.map(word => ({ value: word, label: t(word) }))} value={section} onChange={setSection} side={SIDE} /> : null}
      {/* How many, and the way to clean up; while garments are marked, what to do instead. */}
      {collection.length && onDelete ? (
        <View style={styles.tools}>
          <Text style={[font('regular'), styles.count, { color: c.soft }]} numberOfLines={1}>{leaving ? t('Отметь лишние вещи')
            : t(plural(found.length, lang, { one: '{count} вещь', few: '{count} вещи', many: '{count} вещей' }), { count: found.length })}</Text>
          {leaving ? null : <Button variant="link" icon={Trash2} label={t('Удалить')} onPress={() => setLeaving([])} />}
        </View>
      ) : null}
      <SheetFlatList key={`grid:${columns}`} data={found} numColumns={columns} keyExtractor={item => item.id} columnWrapperStyle={{ gap: GAP }}
        style={styles.grid} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        renderItem={({ item }) => <Garment item={item} width={tile} chosen={chosen.has(item.id)} choosing={Boolean(leaving) || count > 0} leaving={Boolean(leaving)} onPick={onPick} onChoose={leaving ? mark : onChoose} />}
        ListEmptyComponent={<Text style={[font('regular'), styles.none, { color: c.soft }]}>{t('Ничего не нашлось. Попробуй другое слово.')}</Text>} />
      {/* The choice's bar, under the grid while anything is chosen: the same as on the stage. */}
      {leaving ? (
        <View style={[styles.bar, { borderTopColor: c.line }]}>
          <Button variant="secondary" label={t('Отмена')} onPress={() => setLeaving(null)} compact={width < 360} style={styles.reset} />
          <Button label={!leaving.length ? t('Удалить') : width < 360 ? t('Удалить {count}', { count: leaving.length })
            : t(plural(leaving.length, lang, { one: 'Удалить {count} вещь', few: 'Удалить {count} вещи', many: 'Удалить {count} вещей' }), { count: leaving.length })}
            disabled={!leaving.length} onPress={() => onDelete?.(leaving, () => setLeaving(null))} compact={width < 360} style={styles.even} />
        </View>
      ) : count && onTryOnChoice ? (
        <View style={[styles.bar, { borderTopColor: c.line }]}>
          <Button variant="secondary" label={t('Сбросить')} onPress={() => onClearChoice?.()} compact={width < 360} style={styles.reset} />
          <Button label={width < 360 ? t('Примерить {count}', { count })
            : t(plural(count, lang, { one: 'Примерить {count} вещь', few: 'Примерить {count} вещи', many: 'Примерить {count} вещей' }), { count })}
            onPress={onTryOnChoice} compact={width < 360} style={styles.even} />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 28 },
  count: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20 },
  grid: { flex: 1 },
  list: { gap: 18, paddingTop: 8, paddingBottom: 16 },
  frame: { borderWidth: 2, borderRadius: RADIUS.control, borderCurve: 'continuous' },
  checkTouch: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  check: { width: 24, height: 24, borderRadius: RADIUS.mark, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', gap: 10, paddingTop: 10, paddingBottom: 8, borderTopWidth: StyleSheet.hairlineWidth },
  reset: { flex: 0.62 },
  even: { flex: 1 },
  name: { fontSize: 15, lineHeight: 20, marginTop: 8 },
  none: { fontSize: 15, lineHeight: 22, paddingTop: 10 }
});
