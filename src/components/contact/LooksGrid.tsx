import { memo, useCallback, useMemo, useRef } from 'react';
import { ActivityIndicator, Animated, FlatList, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { PhotoShade } from '../stage/PhotoShade';
import { useStageColors } from '../stage/tokens';
import { font, useReducedMotion } from '../studio/studio';
import { Board } from '../lineup/Board';
import { gridGeometry, gridRows, GRID_GAP, HERO_CAPTION } from './contact';

const NATIVE = Platform.OS !== 'web';
/** The board's margin inside its frame. */
const BOARD_INSET = 6;
const AnimatedFlatList = Animated.createAnimatedComponent(FlatList<GridLook[]>);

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
 * «Образы» as two columns (B): the newest look first as the hero across the whole width (its photograph edge to edge of
 * the content, the name and the day on a soft shade at its foot), then the rest in two columns of portrait frames, the
 * name and one soft line under each. The right column starts a little lower, under the count, and rises into line as the
 * list scrolls: a gentle parallax on the native side (`Animated.event`, transform only). Every row has one height, so the
 * list never measures while it scrolls; the pictures are sized to the column.
 */
export function LooksGrid({ data, width, onOpen, count }: {
  data: GridLook[]; width: number; onOpen: (key: string) => void;
  /** Said over the right column («12 образов»): how many there are. */
  count?: string;
}) {
  const g = useMemo(() => gridGeometry(width), [width]);
  const c = useStageColors();
  const reduced = useReducedMotion();
  const rows = useMemo(() => gridRows(data), [data]);
  const scrollY = useRef(new Animated.Value(0)).current;
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: NATIVE }), [scrollY]);
  // The right column: `stagger` lower at the top, in line with the left one after `travel` points of scroll. Held still
  // under reduced motion.
  const rise = useMemo(() => (reduced ? g.stagger : scrollY.interpolate({ inputRange: [0, g.travel], outputRange: [g.stagger, 0], extrapolate: 'clamp' })), [reduced, scrollY, g.stagger, g.travel]);
  const getItemLayout = useCallback((_: unknown, index: number) => ({ length: g.rowHeight, offset: g.heroBlock + g.rowHeight * index, index }), [g.rowHeight, g.heroBlock]);
  const hero = data[0];
  return (
    <AnimatedFlatList data={rows} keyExtractor={row => row[0].key} style={styles.list} contentContainerStyle={{ paddingBottom: 16 + g.stagger }}
      getItemLayout={getItemLayout} initialNumToRender={4} maxToRenderPerBatch={4} windowSize={7}
      showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16}
      ListHeaderComponent={hero ? <Hero look={hero} geometry={g} onOpen={onOpen} /> : undefined}
      renderItem={({ item: row, index }) => (
        <View style={[styles.row, { height: g.rowHeight }]}>
          <Cell look={row[0]} geometry={g} onOpen={onOpen} />
          {row[1] ? (
            <Animated.View style={{ transform: [{ translateY: rise }] }}>
              {/* Over the right column, in the room its stagger leaves: how many looks there are. */}
              {index === 0 && count ? <Text style={[font('semibold'), styles.count, { top: -g.stagger + 4, color: c.ink }]} numberOfLines={1}>{count}</Text> : null}
              <Cell look={row[1]} geometry={g} onOpen={onOpen} />
            </Animated.View>
          ) : null}
        </View>
      )} />
  );
}

/** The newest look, large: the photograph whole across the content, or its board; its name and day on its foot. */
const Hero = memo(function Hero({ look, geometry, onOpen }: { look: GridLook; geometry: Geometry; onOpen: (key: string) => void }) {
  const c = useStageColors();
  const { heroWidth, heroHeight } = geometry;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={[look.name, look.note].filter(Boolean).join('. ')}
      onPress={() => onOpen(look.key)} style={[styles.hero, { width: heroWidth, height: heroHeight, backgroundColor: look.uri ? c.raised : c.show ? c.ground : c.surface, borderColor: look.uri ? 'transparent' : c.line }]}>
      {look.uri ? (
        <Image source={{ uri: look.uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: heroWidth, height: heroHeight }} />
      ) : (
        <View style={styles.board}><Board items={look.items} width={heroWidth - 2 - BOARD_INSET * 2} height={heroHeight - 2 - BOARD_INSET * 2 - HERO_CAPTION} names={false} /></View>
      )}
      <PhotoShade edge="bottom" style={{ bottom: 0, height: Math.round(heroHeight * 0.36) }} strength={look.uri ? 1 : 0} />
      <View style={styles.heroCaption}>
        <Text style={[font('semibold'), styles.heroName, { color: c.ink }]} numberOfLines={2}>{look.name}</Text>
        {look.note ? <Note look={look} /> : null}
      </View>
      {look.busy ? <Busy /> : null}
    </AppPressable>
  );
});

const Cell = memo(function Cell({ look, geometry, onOpen }: { look: GridLook; geometry: Geometry; onOpen: (key: string) => void }) {
  const c = useStageColors();
  const { cellWidth, frameHeight, nameHeight, noteHeight, captionGap } = geometry;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={[look.name, look.note].filter(Boolean).join('. ')}
      onPress={() => onOpen(look.key)} style={{ width: cellWidth }}>
      <View style={[styles.frame, { height: frameHeight, borderColor: look.uri ? 'transparent' : c.line, backgroundColor: look.uri ? c.raised : c.show ? c.ground : c.surface }]}>
        {look.uri ? (
          <Image source={{ uri: look.uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: cellWidth, height: frameHeight }} />
        ) : (
          // No try-on: the look's board, small and without names, in the same frame as a photograph.
          <View style={styles.board}><Board items={look.items} width={cellWidth - 2 - BOARD_INSET * 2} height={frameHeight - 2 - BOARD_INSET * 2} names={false} /></View>
        )}
        {look.busy ? <Busy /> : null}
      </View>
      <View style={{ height: nameHeight + noteHeight, marginTop: captionGap }}>
        <Text style={[font('medium'), styles.name, { color: c.ink }]} numberOfLines={1}>{look.name}</Text>
        {look.note ? <Note look={look} /> : null}
      </View>
    </AppPressable>
  );
});

/** The soft line under a name; the red dot before it when something went wrong. */
function Note({ look }: { look: GridLook }) {
  const c = useStageColors();
  return (
    <View style={styles.noteRow}>
      {look.alert ? <View style={[styles.dot, { backgroundColor: c.tally }]} /> : null}
      <Text style={[font('regular'), styles.note, { color: c.soft }]} numberOfLines={1}>{look.note}</Text>
    </View>
  );
}

function Busy() {
  const c = useStageColors();
  return <View style={[styles.busy, { backgroundColor: c.surface }]}><ActivityIndicator size="small" color={c.ink} /></View>;
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  row: { flexDirection: 'row', gap: GRID_GAP, alignItems: 'flex-start' },
  hero: { borderRadius: 2, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, marginBottom: 22 },
  heroCaption: { position: 'absolute', left: 16, right: 16, bottom: 14, gap: 2 },
  heroName: { fontSize: 20, lineHeight: 25, letterSpacing: -0.3 },
  frame: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  board: { position: 'absolute', left: BOARD_INSET, top: BOARD_INSET },
  busy: { position: 'absolute', right: 8, top: 8, width: 32, height: 32, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', left: 0, right: 0, fontSize: 15, lineHeight: 20 },
  name: { fontSize: 15, lineHeight: 20 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 18 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  note: { flexShrink: 1, fontSize: 13, lineHeight: 18 }
});
