import { memo, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Search } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePieceAspect } from '../studio/Garment';
import { font } from '../studio/studio';
import { SheetFlatList } from '../ui/FormScrollView';
import { HANGER_GEOMETRY } from '../room/materials';
import { Hanger, hangerHeightFor, Rail } from '../room/Rail';
import { closetColumns, closetRows, mountFor } from '../room/railHang';
import { RoomSheet } from '../room/RoomSheet';
import { useRoomColors } from '../room/tokens';

const GAP = 10;
/** The room above each rod for the section tags. */
const TAG_HEIGHT = 22;

/** One small hanger in the closet, with the piece's name under it and, at the start of a section, its divider tag above. */
const ClosetHanger = memo(function ClosetHanger({ item, width, garmentHeight, tag, onPick }: {
  item: WardrobeItem; width: number; garmentHeight: number; tag: { section: string; count: number } | null; onPick: (item: WardrobeItem) => void;
}) {
  const t = useT();
  const c = useRoomColors();
  const aspect = usePieceAspect(item);
  const hangerWidth = Math.round(width * 0.86);
  return (
    <View style={{ width }}>
      {/* A section's divider: a brass ring and its name, hung on the rod where the section starts. */}
      <View style={styles.tagRow}>
        {tag ? <>
          <View style={[styles.ring, { borderColor: c.brass }]} />
          <Text style={[font('medium'), styles.tag, { color: c.ink }]} numberOfLines={1}>{t(tag.section || 'Другое')} <Text style={[font('regular'), { color: c.soft }]}>{tag.count}</Text></Text>
        </> : null}
      </View>
      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={item.name} onPress={() => onPick(item)} style={{ alignItems: 'center' }}>
        <Hanger width={hangerWidth} garmentHeight={garmentHeight} uri={item.imageUri} aspect={aspect ?? null} mount={mountFor(item.section)} />
        <Text style={[font('regular'), styles.name, { color: c.ink }]} numberOfLines={2}>{item.name}</Text>
      </AppPressable>
    </View>
  );
});

/**
 * «Все вещи»: the whole wardrobe seen from afar, as in a closet: rows of small hangers on brass rods, sorted by section,
 * a divider tag (a brass ring and the section's name) where each section starts. A search line on top. A piece tapped
 * comes into focus on the rail and its card opens.
 */
export function ClosetView({ visible, items, sections, onClose, onPick }: {
  visible: boolean; items: WardrobeItem[]; sections: string[]; onClose: () => void; onPick: (item: WardrobeItem) => void;
}) {
  const t = useT();
  const c = useRoomColors();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const inner = Math.min(width, 600) - 40;
  const { columns, cell } = closetColumns(inner, GAP);
  const hangerWidth = Math.round(cell * 0.86);
  const garmentHeight = Math.round(cell * 1.18);
  const rodY = TAG_HEIGHT + Math.round((hangerWidth / HANGER_GEOMETRY.aspect) * HANGER_GEOMETRY.hookY - 3);
  const found = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase();
    return wanted ? items.filter(entry => `${entry.name} ${entry.category} ${entry.color} ${t(entry.category || '')} ${t(entry.color || '')}`.toLocaleLowerCase().includes(wanted)) : items;
  }, [items, query, t]);
  const rows = useMemo(() => closetRows(found, sections, columns), [found, sections, columns]);
  return (
    <RoomSheet visible={visible} title={t('Все вещи')} subtitle={t('Вещей: {count}', { count: items.length })} onClose={onClose} height="90%" scroll={false}>
      <View style={[styles.search, { borderColor: c.edge }]}>
        <Search size={16} strokeWidth={1.6} color={c.soft} />
        <TextInput value={query} onChangeText={setQuery} placeholder={t('Найти вещь')} placeholderTextColor={c.soft}
          style={[font('regular'), styles.input, { color: c.ink }]} returnKeyType="done" accessibilityLabel={t('Найти вещь')} />
      </View>
      <SheetFlatList data={rows} keyExtractor={row => row.key} showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.list}
        renderItem={({ item: row }) => (
          <View style={{ height: TAG_HEIGHT + hangerHeightFor(hangerWidth, garmentHeight) + 40 }}>
            <Rail width={inner + 40} height={6} style={{ position: 'absolute', left: -20, top: rodY }} />
            <View style={[styles.hangers, { gap: GAP }]}>
              {row.cells.map(({ item: entry, tag }) => <ClosetHanger key={entry.id} item={entry} tag={tag} width={cell} garmentHeight={garmentHeight} onPick={onPick} />)}
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={[font('regular'), styles.none, { color: c.soft }]}>{t('Ничего не нашлось. Попробуй другое слово.')}</Text>} />
    </RoomSheet>
  );
}

const styles = StyleSheet.create({
  // A line to write on, not a field in a box.
  search: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1 },
  input: { flex: 1, fontSize: 15, height: '100%' },
  list: { paddingTop: 14, paddingBottom: 12, gap: 8 },
  hangers: { flexDirection: 'row' },
  tagRow: { height: TAG_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 2 },
  ring: { width: 9, height: 9, borderRadius: 4.5, borderWidth: 1.8 },
  tag: { fontSize: 12.5, lineHeight: 16, flexShrink: 1 },
  name: { fontSize: 12.5, lineHeight: 16, textAlign: 'center', marginTop: 4, paddingHorizontal: 2 },
  none: { fontSize: 15, lineHeight: 22, paddingTop: 10 }
});
