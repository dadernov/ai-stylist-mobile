import { memo, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Shirt } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { stageColors, useStageColors } from '../stage/tokens';
import { SHAPE_WAIT_MS } from '../studio/Garment';
import { font, isCutout } from '../studio/studio';
import { useAspects } from '../studio/useAspects';
import { BoardCell, boardGrid, boardPieces, garmentRect, NAMES_MIN_WINDOW, pieceShape, printRect } from './board';

/** A print's paper: the white of a photograph's border, the same in both lights. */
const PRINT_PAPER = '#F2F0EB';

export type BoardProps = {
  items: WardrobeItem[];
  /** The box the board fills: its cells share it equally, nothing scrolls inside it. */
  width: number;
  height: number;
  /** Force a light; by default the theme's. */
  light?: 'show' | 'studio';
  /** The piece the stylist's line names: the red dot before its name (in its cell's corner when names are hidden). */
  named?: string | null;
  /** A cell tapped: its garment. Without it the board takes no touches. */
  onPiece?: (item: WardrobeItem) => void;
  /** Names under the cells: by default on a phone 360 pt and wider. */
  names?: boolean;
  /** A thumbnail (the look of the day's window): no names, no dot. */
  mini?: boolean;
  /** Read out for the board as a whole when it takes no touches. */
  accessibilityLabel?: string;
};

/**
 * «Разворот»: a look as a magazine «get the look» board. Every garment in its own equal cell (two columns up to four
 * pieces, three from five), in the body's order, hairlines between the cells; each cut-out whole and centred in its cell,
 * all with the same visual weight (board.ts garmentFit, from the server's cutoutMeta when known), its name under it; a
 * photograph with its own ground as a small framed print. Nothing overlaps, nothing is turned or «worn».
 */
export const Board = memo(function Board({ items, width, height, light, named, onPiece, names, mini = false, accessibilityLabel }: BoardProps) {
  const theme = useStageColors();
  const c = light ? stageColors(light === 'show') : theme;
  const screenWidth = useWindowDimensions().width;
  const pieces = useMemo(() => boardPieces(items), [items]);
  const aspects = useAspects(pieces);
  const showNames = !mini && (names ?? screenWidth >= NAMES_MIN_WINDOW);
  const grid = useMemo(() => boardGrid(pieces.length, width, height, { names: showNames, line: StyleSheet.hairlineWidth }), [pieces.length, width, height, showNames]);
  // A cut-out whose shape is not known yet (no meta, not measured) waits unseen a moment, so nothing jumps.
  const pending = pieces.some(item => isCutout(item.imageUri) && !pieceShape(item.cutoutMeta, aspects[item.id]).known);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setWaited(true), SHAPE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [pending]);
  if (!width || !height || !pieces.length) return null;
  return (
    <View pointerEvents={onPiece ? 'box-none' : 'none'} style={{ width, height }}
      accessible={!onPiece && Boolean(accessibilityLabel)} accessibilityRole={!onPiece && accessibilityLabel ? 'image' : undefined} accessibilityLabel={onPiece ? undefined : accessibilityLabel}>
      {grid.cells.map(cell => {
        const item = pieces[cell.index];
        return <Cell key={item.id} cell={cell} item={item} aspect={aspects[item.id]} hidden={pending && !waited} named={!mini && named === item.id}
          mini={mini} show={c.show} colors={c} onPiece={onPiece} />;
      })}
      {grid.lines.map((line, n) => (
        <View key={`l${n}`} pointerEvents="none" style={{ position: 'absolute', left: line.x, top: line.y, width: line.w, height: line.h, backgroundColor: c.line }} />
      ))}
    </View>
  );
});

type CellProps = { cell: BoardCell; item: WardrobeItem; aspect: number | null | undefined; hidden: boolean; named: boolean; mini: boolean; show: boolean;
  colors: ReturnType<typeof stageColors>; onPiece?: (item: WardrobeItem) => void };

/** One cell: the garment on the stage's own ground (no tile in either light), its name; the whole cell a button. */
function Cell({ cell, item, aspect, hidden, named, mini, show, colors: c, onPiece }: CellProps) {
  const uri = item.imageUri;
  const cutout = Boolean(uri) && (isCutout(uri) || Boolean(item.cutoutMeta));
  const shape = pieceShape(item.cutoutMeta, aspect);
  const inner = (
    <>
      {cutout && uri ? (() => {
        const rect = garmentRect(local(cell.box, cell), shape.aspect, shape.fill);
        return <Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0}
          style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, opacity: hidden ? 0 : 1 }} />;
      })() : <Print box={local(cell.box, cell)} uri={uri} aspect={aspect} show={show} soft={c.soft} mini={mini} />}
      {cell.name ? (
        <View style={[styles.nameRow, { left: cell.name.x - cell.x, top: cell.name.y - cell.y, width: cell.name.w, height: cell.name.h }]}>
          {named ? <View style={[styles.dot, { backgroundColor: c.tally }]} /> : null}
          <Text style={[font(named ? 'medium' : 'regular'), styles.name, { color: named ? c.ink : c.soft }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{item.name}</Text>
        </View>
      ) : named ? <View style={[styles.dot, styles.cornerDot, { backgroundColor: c.tally, left: Math.max(6, cell.box.x - cell.x), top: Math.max(6, cell.box.y - cell.y) }]} /> : null}
    </>
  );
  const frame = { position: 'absolute' as const, left: cell.x, top: cell.y, width: cell.w, height: cell.h };
  if (!onPiece) return <View style={frame}>{inner}</View>;
  return (
    <AppPressable haptics="selection" feedback={false} accessibilityRole="button" accessibilityLabel={item.name} onPress={() => onPiece(item)} style={frame}>
      {inner}
    </AppPressable>
  );
}

/** A rect of the board in its cell's own coordinates. */
const local = (rect: { x: number; y: number; w: number; h: number }, cell: BoardCell) => ({ x: rect.x - cell.x, y: rect.y - cell.y, w: rect.w, h: rect.h });

/** A photograph with its own ground (or a piece with no picture): a small print in a thin white frame, centred. */
function Print({ box, uri, aspect, show, soft, mini }: { box: { x: number; y: number; w: number; h: number }; uri?: string; aspect: number | null | undefined; show: boolean; soft: string; mini: boolean }) {
  const rect = printRect(box, aspect);
  const frame = Math.max(mini ? 1 : 2, Math.round(Math.min(rect.w, rect.h) * 0.05));
  return (
    <View style={[styles.print, show ? styles.printShow : styles.printStudio, { left: rect.x, top: rect.y, width: rect.w, height: rect.h, padding: frame }]}>
      {uri ? <Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: rect.w - frame * 2, height: rect.h - frame * 2 }} />
        : <View style={[styles.centre, { width: rect.w - frame * 2, height: rect.h - frame * 2 }]}><Shirt size={Math.max(10, Math.round(rect.w * 0.34))} strokeWidth={1} color={soft} /></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  nameRow: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { flexShrink: 1, fontSize: 12, lineHeight: 16 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  cornerDot: { position: 'absolute' },
  print: { position: 'absolute', backgroundColor: PRINT_PAPER, borderRadius: 1 },
  printShow: { shadowColor: '#000000', shadowOpacity: 0.55, shadowRadius: 8, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  printStudio: { shadowColor: '#000000', shadowOpacity: 0.16, shadowRadius: 6, shadowOffset: { width: 2, height: 4 }, elevation: 3 },
  centre: { alignItems: 'center', justifyContent: 'center' }
});
