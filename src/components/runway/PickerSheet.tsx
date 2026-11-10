import { memo, useEffect, useMemo, useState } from 'react';
import { Image, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePieceAspect } from '../studio/Garment';
import { font, mono } from '../studio/studio';
import { SheetFlatList } from '../ui/FormScrollView';
import { noteJoin, ShowNote } from '../stage/ShowNote';
import { Spot } from '../stage/Spot';
import { StageButton } from '../stage/StageButton';
import { StageSheet } from '../stage/StageSheet';
import { useStageColors } from '../stage/tokens';
import { sectionRuns } from '../wardrobe/collection';

const THUMB = { width: 52, height: 64 };

export type PickRow =
  | { kind: 'section'; key: string; section: string; count: number }
  | { kind: 'item'; key: string; item: WardrobeItem; number: string; status?: string; disabled: boolean };

/**
 * One garment in the picker's line-up, as in the wardrobe's «Все вещи»: its number in mono, a small lit thumbnail, its
 * name and its facts. Chosen, its thumbnail gets the tally's 1 px frame and a red dot lights at the row's end; one the
 * try-on cannot dress is dimmed and says why.
 */
const PickRowView = memo(function PickRowView({ item, number, status, disabled, chosen, onToggle }: {
  item: WardrobeItem; number: string; status?: string; disabled: boolean; chosen: boolean; onToggle: (item: WardrobeItem) => void;
}) {
  const t = useT();
  const c = useStageColors();
  const aspect = usePieceAspect(item);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [item.imageUri]);
  const facts = noteJoin(item.category && item.category !== 'Не определено' ? t(item.category) : '',
    item.color && item.color !== 'Не определено' && !item.color.startsWith('#') ? t(item.color) : '');
  return (
    <AppPressable haptics="selection" accessibilityRole="checkbox" accessibilityLabel={item.name} accessibilityHint={status}
      accessibilityState={{ checked: chosen, disabled }} disabled={disabled} onPress={() => onToggle(item)}
      style={[styles.row, { borderBottomColor: c.line }]}>
      <Text style={[mono(500), styles.number, { color: chosen ? c.ink : c.soft }]}>{number}</Text>
      <View style={[styles.thumb, { backgroundColor: c.show ? '#0B0B0C' : '#E8E7E3', opacity: disabled ? 0.4 : 1 }]}>
        {item.imageUri && !failed
          ? <Spot uri={item.imageUri} aspect={aspect ?? null} width={THUMB.width - 8} height={THUMB.height - 12} reflection={false} style={styles.thumbSpot} />
          : null}
        {/* A picture that will not load says so in words under the name; the thumbnail stays empty. */}
        {item.imageUri && !failed ? <ImageProbe uri={item.imageUri} onError={() => setFailed(true)} /> : null}
        {chosen ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frame, { borderColor: c.tally }]} /> : null}
      </View>
      <View style={[styles.text, { opacity: disabled ? 0.55 : 1 }]}>
        <Text style={[font('medium'), styles.name, { color: c.ink }]} numberOfLines={2}>{item.name}</Text>
        {status || failed ? <ShowNote tone="soft" size={9}>{failed ? t('Фото недоступно') : status}</ShowNote>
          : facts ? <ShowNote tone="faint" size={9}>{facts}</ShowNote> : null}
      </View>
      <View style={[styles.mark, chosen ? { backgroundColor: c.tally, shadowColor: c.tally } : { borderWidth: 1, borderColor: c.edge }]} />
    </AppPressable>
  );
});

/** Loads the picture out of sight only to learn that it fails (Spot draws it, but does not report an error). */
function ImageProbe({ uri, onError }: { uri: string; onError: () => void }) {
  return <Image source={{ uri }} onError={onError} style={styles.probe} />;
}

/**
 * The garments to try on, as the collection's line-up: numbered rows grouped by section (the wardrobe's own numbers), a
 * search line on top; a tap chooses or takes off (the room's rules decide what a new piece replaces). At the foot: how
 * many are chosen, «Очистить», the layers note, and «Примерить» with them.
 */
export function PickerSheet({ visible, rows, selectedIds, layersHint, onToggle, onClear, onClose, onTryOn, emptyAction }: {
  visible: boolean; rows: PickRow[]; selectedIds: string[]; layersHint: boolean;
  onToggle: (item: WardrobeItem) => void; onClear: () => void; onClose: () => void; onTryOn: () => void;
  /** An empty wardrobe: the way to put the first pieces in. */
  emptyAction?: { label: string; onPress: () => void };
}) {
  const t = useT();
  const c = useStageColors();
  const [query, setQuery] = useState('');
  const chosen = useMemo(() => new Set(selectedIds), [selectedIds]);
  const shown = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase();
    if (!wanted) return rows;
    const items = rows.filter((row): row is Extract<PickRow, { kind: 'item' }> => row.kind === 'item'
      && `${row.item.name} ${row.item.category} ${row.item.color} ${t(row.item.category || '')} ${t(row.item.color || '')}`.toLocaleLowerCase().includes(wanted));
    const out: PickRow[] = [];
    for (const run of sectionRuns(items.map(row => row.item))) {
      out.push({ kind: 'section', key: `s:${run.section}:${run.from}`, section: run.section, count: run.count });
      out.push(...items.slice(run.from, run.to + 1));
    }
    return out;
  }, [rows, query, t]);
  const total = rows.filter(row => row.kind === 'item').length;
  const count = selectedIds.length;
  return (
    <StageSheet visible={visible} title={t('Вещи для примерки')} subtitle={t('Выбрано: {count}', { count })} onClose={onClose} height="90%" scroll={false}>
      {total ? (
        <View style={[styles.search, { borderColor: c.edge }]}>
          <Search size={16} strokeWidth={1.6} color={c.soft} />
          <TextInput value={query} onChangeText={setQuery} placeholder={t('Найти вещь')} placeholderTextColor={c.soft}
            style={[font('regular'), styles.input, { color: c.ink }]} returnKeyType="done" accessibilityLabel={t('Найти вещь')} />
          {query ? <AppPressable accessibilityRole="button" accessibilityLabel={t('Очистить поиск')} onPress={() => setQuery('')} hitSlop={10} style={styles.clear}>
            <X size={16} strokeWidth={1.6} color={c.soft} />
          </AppPressable> : null}
        </View>
      ) : null}
      <SheetFlatList data={shown} keyExtractor={row => row.key} extraData={chosen} showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} contentContainerStyle={styles.list}
        renderItem={({ item: row }) => row.kind === 'section'
          ? <ShowNote tone="ink" style={styles.section}>{noteJoin(t(row.section || 'Другое'), String(row.count))}</ShowNote>
          : <PickRowView item={row.item} number={row.number} status={row.status} disabled={row.disabled} chosen={chosen.has(row.item.id)} onToggle={onToggle} />}
        ListEmptyComponent={<View style={styles.none}>
          <Text style={[font('regular'), styles.noneText, { color: c.soft }]}>{t(total ? 'Ничего не найдено' : 'Гардероб пока пуст')}</Text>
          {!total && emptyAction ? <StageButton variant="secondary" label={emptyAction.label} onPress={emptyAction.onPress} /> : null}
        </View>} />
      {total ? (
        <View style={[styles.foot, { borderTopColor: c.line }]}>
          <View style={styles.footLine}>
            <ShowNote tally={count > 0} tone={count ? 'ink' : 'soft'} style={styles.footNote}>{t('Выбрано: {count}', { count })}</ShowNote>
            {count ? <StageButton variant="link" label={t('Очистить')} onPress={onClear} /> : null}
          </View>
          {layersHint ? <Text style={[font('regular'), styles.hint, { color: c.soft }]}>
            {t('До четырёх слоёв верха: они надеваются в естественном порядке. Например, футболка окажется под лонгсливом, а куртка — поверх всего.')}
          </Text> : null}
          {count ? <StageButton label={t('Примерить ({count})', { count })} onPress={onTryOn} /> : null}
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
  list: { paddingTop: 6, paddingBottom: 12 },
  section: { marginTop: 18, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  number: { width: 30, fontSize: 13, lineHeight: 18, letterSpacing: 1 },
  thumb: { width: THUMB.width, height: THUMB.height, borderRadius: 2, overflow: 'hidden' },
  thumbSpot: { position: 'absolute', left: 4, top: 4 },
  frame: { borderWidth: 1, borderRadius: 2 },
  probe: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  text: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontSize: 15, lineHeight: 20, flexShrink: 1 },
  mark: { width: 8, height: 8, borderRadius: 4, marginRight: 4, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  none: { gap: 14, paddingTop: 10 },
  noneText: { fontSize: 15, lineHeight: 22 },
  foot: { gap: 10, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  footLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 24 },
  footNote: { flexShrink: 1 },
  hint: { fontSize: 13, lineHeight: 18 }
});
