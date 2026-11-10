import { memo, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePieceAspect } from '../studio/Garment';
import { font, mono } from '../studio/studio';
import { SheetFlatList } from '../ui/FormScrollView';
import { formatExit } from '../stage/ExitNumber';
import { noteJoin, ShowNote } from '../stage/ShowNote';
import { Spot } from '../stage/Spot';
import { StageSheet } from '../stage/StageSheet';
import { useStageColors } from '../stage/tokens';
import { sectionRuns } from './collection';

const THUMB = { width: 52, height: 64 };

type Row =
  | { kind: 'section'; key: string; section: string; count: number }
  | { kind: 'item'; key: string; item: WardrobeItem; number: number };

/** One garment in the line-up: its number in mono, a small lit thumbnail, its name and its facts. */
const LineupRow = memo(function LineupRow({ item, number, total, onPick }: { item: WardrobeItem; number: number; total: number; onPick: (item: WardrobeItem) => void }) {
  const t = useT();
  const c = useStageColors();
  const aspect = usePieceAspect(item);
  const facts = noteJoin(item.category && item.category !== 'Не определено' ? t(item.category) : '',
    item.color && item.color !== 'Не определено' && !item.color.startsWith('#') ? t(item.color) : '');
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={item.name} onPress={() => onPick(item)}
      style={[styles.row, { borderBottomColor: c.line }]}>
      <Text style={[mono(500), styles.number, { color: c.soft }]}>{formatExit(number, total)}</Text>
      <View style={[styles.thumb, { backgroundColor: c.show ? '#0B0B0C' : '#E8E7E3' }]}>
        <Spot uri={item.imageUri} aspect={aspect ?? null} width={THUMB.width - 8} height={THUMB.height - 12} reflection={false} style={styles.thumbSpot} />
      </View>
      <View style={styles.text}>
        <Text style={[font('medium'), styles.name, { color: c.ink }]} numberOfLines={2}>{item.name}</Text>
        {facts ? <ShowNote tone="faint" size={9}>{facts}</ShowNote> : null}
      </View>
    </AppPressable>
  );
});

/**
 * «Все вещи»: the line-up. The whole collection in show order, grouped by section under a mono heading, each garment a
 * numbered row with a small lit thumbnail; a search line on top. A garment tapped comes into the light on the stage and
 * its card opens.
 */
export function LineupSheet({ visible, collection, sections, onClose, onPick }: {
  visible: boolean; collection: WardrobeItem[]; sections: string[]; onClose: () => void; onPick: (item: WardrobeItem) => void;
}) {
  const t = useT();
  const c = useStageColors();
  const [query, setQuery] = useState('');
  // Each opening starts with the whole line-up, not the last search.
  useEffect(() => { if (visible) setQuery(''); }, [visible]);
  const total = collection.length;
  const rows = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase();
    const numbered = collection.map((item, at) => ({ item, number: at + 1 }));
    const found = wanted ? numbered.filter(({ item }) => `${item.name} ${item.category} ${item.color} ${t(item.category || '')} ${t(item.color || '')}`.toLocaleLowerCase().includes(wanted)) : numbered;
    const out: Row[] = [];
    for (const run of sectionRuns(found.map(entry => entry.item))) {
      out.push({ kind: 'section', key: `s:${run.section}:${run.from}`, section: run.section, count: run.count });
      for (const entry of found.slice(run.from, run.to + 1)) out.push({ kind: 'item', key: entry.item.id, item: entry.item, number: entry.number });
    }
    return out;
  }, [collection, query, t]);
  return (
    <StageSheet visible={visible} title={t('Все вещи')} subtitle={t('Вещей: {count}', { count: total })} onClose={onClose} height="90%" scroll={false}>
      <View style={[styles.search, { borderColor: c.edge }]}>
        <Search size={16} strokeWidth={1.6} color={c.soft} />
        <TextInput value={query} onChangeText={setQuery} placeholder={t('Найти вещь')} placeholderTextColor={c.soft}
          style={[font('regular'), styles.input, { color: c.ink }]} returnKeyType="done" accessibilityLabel={t('Найти вещь')} />
      </View>
      <SheetFlatList data={rows} keyExtractor={row => row.key} showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.list}
        renderItem={({ item: row }) => row.kind === 'section'
          ? <ShowNote tone="ink" style={styles.section}>{noteJoin(t(row.section || 'Другое'), String(row.count))}</ShowNote>
          : <LineupRow item={row.item} number={row.number} total={total} onPick={onPick} />}
        ListEmptyComponent={<Text style={[font('regular'), styles.none, { color: c.soft }]}>{t('Ничего не нашлось. Попробуй другое слово.')}</Text>} />
    </StageSheet>
  );
}

const styles = StyleSheet.create({
  // A line to write on, not a field in a box.
  search: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1 },
  input: { flex: 1, fontSize: 15, height: '100%' },
  list: { paddingTop: 6, paddingBottom: 12 },
  section: { marginTop: 18, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  number: { width: 30, fontSize: 13, lineHeight: 18, letterSpacing: 1 },
  thumb: { width: THUMB.width, height: THUMB.height, borderRadius: 2, overflow: 'hidden' },
  thumbSpot: { position: 'absolute', left: 4, top: 4 },
  text: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontSize: 15, lineHeight: 20 },
  none: { fontSize: 15, lineHeight: 22, paddingTop: 10 }
});
