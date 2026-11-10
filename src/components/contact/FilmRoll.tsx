import { memo, useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { FilmFrame } from '../stage/FilmFrame';
import { mono } from '../studio/studio';
import { Figure } from '../lineup/Figure';
import { filmGeometry, STRIP_GAP, strips } from './contact';
import { PRINT_GROUND } from './FrameStage';

/** Film base: a contact sheet is film in both lights. */
const FILM = '#111113';

/** One frame on the roll: a photograph, or a look's pieces printed as a small figure; a try-on under way is marked. */
export type RollFrame = {
  key: string;
  number: number;
  uri?: string | null;
  aspect?: number | null;
  items: WardrobeItem[];
  /** A try-on not finished: under way, failed, or waiting for its check. */
  mark?: 'pending' | 'failed' | 'retry';
  label: string;
};

type Props = {
  frames: RollFrame[];
  selected: string | null;
  onSelect: (key: string) => void;
  /** Printed along the film's top edge on every other frame. */
  stock: string;
};

/**
 * The roll: strips of film, one under another, each as wide as the screen, frames side by side with their sprockets and
 * edge numbers, the chosen one framed in red. One FlatList of strips of one height (it never measures while scrolling),
 * small pictures, no JS per frame while it scrolls.
 */
export function FilmRoll({ frames, selected, onSelect, stock }: Props) {
  const { width } = useWindowDimensions();
  const g = useMemo(() => filmGeometry(width), [width]);
  const rows = useMemo(() => strips(frames.length, g.columns), [frames.length, g.columns]);
  const getItemLayout = useCallback((_: unknown, index: number) => ({ length: g.rowHeight, offset: g.rowHeight * index, index }), [g.rowHeight]);
  return (
    <FlatList data={rows} keyExtractor={row => frames[row[0]]?.key ?? String(row[0])} style={styles.list} contentContainerStyle={styles.content}
      getItemLayout={getItemLayout} initialNumToRender={4} maxToRenderPerBatch={4} windowSize={5}
      showsVerticalScrollIndicator={false}
      renderItem={({ item: row }) => {
        const inRow = row.map(at => frames[at]);
        return <Strip frames={inRow} chosen={inRow.some(frame => frame.key === selected) ? selected : null} onSelect={onSelect} stock={stock}
          width={width} geometry={g} />;
      }} />
  );
}

type Geometry = ReturnType<typeof filmGeometry>;

/** One strip of film: its frames from the left, the film running on to both edges of the screen. */
type StripProps = { frames: RollFrame[]; chosen: string | null; onSelect: (key: string) => void; stock: string; width: number; geometry: Geometry };
/** The row's frames are a new array every render: the strip compares them one by one. */
const sameStrip = (a: StripProps, b: StripProps) => a.chosen === b.chosen && a.onSelect === b.onSelect && a.stock === b.stock && a.width === b.width
  && a.geometry === b.geometry && a.frames.length === b.frames.length && a.frames.every((frame, at) => frame === b.frames[at]);
const Strip = memo(function Strip({ frames, chosen, onSelect, stock, width, geometry }: StripProps) {
  const { frameWidth, photoHeight, stripHeight, inset } = geometry;
  return (
    <View style={[styles.strip, { width, height: stripHeight, paddingLeft: inset }]}>
      {frames.map(frame => (
        <AppPressable key={frame.key} haptics="selection" feedback={false} accessibilityRole="button" accessibilityLabel={frame.label}
          accessibilityState={{ selected: frame.key === chosen }} onPress={() => onSelect(frame.key)}>
          <FilmFrame uri={frame.uri || undefined} aspect={frame.aspect} width={frameWidth} photoHeight={photoHeight} number={frame.number}
            edge={frame.number % 2 === 1 ? stock : undefined} selected={frame.key === chosen} />
          {!frame.uri ? (
            // A look with no photograph: its figure, printed small on the light ground.
            <View pointerEvents="none" style={[styles.print, { left: 4, top: 20, width: frameWidth - 8, height: photoHeight }]}>
              <Figure items={frame.items} width={frameWidth - 14} height={photoHeight - 10} light="studio" />
            </View>
          ) : null}
          {frame.mark ? (
            <View pointerEvents="none" style={[styles.mark, { left: 4, top: 20 + photoHeight - 18, width: frameWidth - 8 }]}>
              {frame.mark === 'pending' ? <ActivityIndicator size="small" color="#0C0C0D" style={styles.spinner} />
                : <Text style={[mono(500), styles.markText]}>{frame.mark === 'failed' ? '✕' : '?'}</Text>}
            </View>
          ) : null}
        </AppPressable>
      ))}
    </View>
  );
}, sameStrip);

/**
 * An unexposed strip: empty frames with their numbers printed on the edge, waiting for the first shot. Shown on an empty
 * roll, and while the journal is read.
 */
export function UnexposedStrip({ count = 0 }: { count?: number }) {
  const { width } = useWindowDimensions();
  const g = filmGeometry(width);
  const n = count || g.columns;
  return (
    <View style={[styles.strip, { width, height: g.stripHeight, paddingLeft: g.inset, alignSelf: 'center' }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: Math.min(n, g.columns) }, (_, k) => (
        <FilmFrame key={k} width={g.frameWidth} photoHeight={g.photoHeight} number={k + 1} edge={k % 2 === 0 ? 'TRYLOOK 400' : undefined} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, marginHorizontal: -16 },
  content: { paddingBottom: 12 },
  strip: { flexDirection: 'row', backgroundColor: FILM, marginBottom: STRIP_GAP },
  print: { position: 'absolute', backgroundColor: PRINT_GROUND, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 4, overflow: 'hidden' },
  mark: { position: 'absolute', height: 16, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 3 },
  spinner: { transform: [{ scale: 0.6 }] },
  markText: { fontSize: 10, lineHeight: 13, color: '#0C0C0D', backgroundColor: PRINT_GROUND, paddingHorizontal: 3 }
});

