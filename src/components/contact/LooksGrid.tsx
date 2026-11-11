import { memo, useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, Image, StyleSheet, Text, View } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { useStageColors } from '../stage/tokens';
import { font } from '../studio/studio';
import { Board } from '../lineup/Board';
import { gridGeometry, GRID_GAP } from './contact';

/** The board's margin inside its frame. */
const BOARD_INSET = 6;

/** One look in the grid: its try-on photograph, or its pieces as a small board; its name and one line. */
export type GridLook = {
  key: string;
  uri?: string | null;
  items: WardrobeItem[];
  name: string;
  /** One soft line under the name: a date, how many pieces, or what is happening to a try-on. */
  note?: string;
  /** The note says something went wrong: the red dot before it. */
  alert?: boolean;
  /** A try-on under way: a small spinner on the frame. */
  busy?: boolean;
};

type Geometry = ReturnType<typeof gridGeometry>;

/**
 * «Образы» as a plain grid: two columns of frames (a thin frame, the photograph whole in it or the look's board without
 * names), the name under each in Golos, a soft line under the name. Rows of one height in one FlatList: nothing is
 * measured while it scrolls, the pictures are small.
 */
export function LooksGrid({ data, width, onOpen }: { data: GridLook[]; width: number; onOpen: (key: string) => void }) {
  const g = useMemo(() => gridGeometry(width), [width]);
  const rows = useMemo(() => {
    const out: GridLook[][] = [];
    for (let at = 0; at < data.length; at += g.columns) out.push(data.slice(at, at + g.columns));
    return out;
  }, [data, g.columns]);
  const getItemLayout = useCallback((_: unknown, index: number) => ({ length: g.rowHeight, offset: g.rowHeight * index, index }), [g.rowHeight]);
  return (
    <FlatList data={rows} keyExtractor={row => row[0].key} style={styles.list} contentContainerStyle={styles.content}
      getItemLayout={getItemLayout} initialNumToRender={4} maxToRenderPerBatch={4} windowSize={7}
      showsVerticalScrollIndicator={false}
      renderItem={({ item: row }) => (
        <View style={[styles.row, { height: g.rowHeight }]}>
          {row.map(look => <Cell key={look.key} look={look} geometry={g} onOpen={onOpen} />)}
        </View>
      )} />
  );
}

const Cell = memo(function Cell({ look, geometry, onOpen }: { look: GridLook; geometry: Geometry; onOpen: (key: string) => void }) {
  const c = useStageColors();
  const { cellWidth, frameHeight, nameHeight, noteHeight, captionGap } = geometry;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={[look.name, look.note].filter(Boolean).join('. ')}
      onPress={() => onOpen(look.key)} style={{ width: cellWidth }}>
      <View style={[styles.frame, { height: frameHeight, borderColor: c.line, backgroundColor: look.uri ? c.raised : c.show ? c.ground : c.surface }]}>
        {look.uri ? (
          <Image source={{ uri: look.uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: cellWidth - 2, height: frameHeight - 2 }} />
        ) : (
          // No try-on: the look's board, small and without names, in the same frame as a photograph.
          <View style={styles.board}><Board items={look.items} width={cellWidth - 2 - BOARD_INSET * 2} height={frameHeight - 2 - BOARD_INSET * 2} names={false} /></View>
        )}
        {look.busy ? <View style={[styles.busy, { backgroundColor: c.surface }]}><ActivityIndicator size="small" color={c.ink} /></View> : null}
      </View>
      <View style={{ height: nameHeight + noteHeight, marginTop: captionGap }}>
        <Text style={[font('medium'), styles.name, { color: c.ink }]} numberOfLines={2}>{look.name}</Text>
        {look.note ? (
          <View style={[styles.noteRow, { height: noteHeight }]}>
            {look.alert ? <View style={[styles.dot, { backgroundColor: c.tally }]} /> : null}
            <Text style={[font('regular'), styles.note, { color: c.soft }]} numberOfLines={1}>{look.note}</Text>
          </View>
        ) : null}
      </View>
    </AppPressable>
  );
});

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingBottom: 16 },
  row: { flexDirection: 'row', gap: GRID_GAP },
  frame: { borderWidth: 1, borderRadius: 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  board: { position: 'absolute', left: BOARD_INSET, top: BOARD_INSET },
  busy: { position: 'absolute', right: 8, bottom: 8, width: 32, height: 32, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, lineHeight: 20 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  note: { flexShrink: 1, fontSize: 13, lineHeight: 18 }
});
