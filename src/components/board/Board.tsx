import { memo, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Shirt } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { PRINT, RADIUS, shadow } from '../../constants/theme';
import { AppPalette, usePalette } from '../kit/palette';
import { Tile } from '../kit/Tile';
import { font } from '../kit/text';
import { isCutout } from '../../domain/cutout';
import { SHAPE_WAIT_MS } from '../studio/Garment';
import { useAspects } from '../studio/useAspects';
import { BoardCell, boardGrid, boardPieces, garmentRect, NAME_HEIGHT, NAMES_MIN_WINDOW, pieceShape, printRect } from './board';

export type BoardProps = {
  items: WardrobeItem[];
  /** The box the board fills: its cells share it equally, nothing scrolls inside it. */
  width: number;
  height: number;
  /** The colours of one theme whatever the app's. */
  tone?: 'dark' | 'light';
  /** The piece the stylist's line names: its name is set stronger. */
  named?: string | null;
  /** A cell tapped: its garment. Without it the board takes no touches. */
  onPiece?: (item: WardrobeItem) => void;
  /** Names under the cells: by default on a phone 360 pt and wider. */
  names?: boolean;
  /** A thumbnail (the look of the day's window): no names. */
  mini?: boolean;
  /** Read out for the board as a whole when it takes no touches. */
  accessibilityLabel?: string;
};

/**
 * An outfit as a board: every garment on its own equal tile (two columns up to four pieces, three from five), in the
 * body's order, whole and centred with the same visual weight (board.ts garmentFit), its name under it; a photograph with
 * its own ground as a small print. Nothing overlaps, nothing is turned or «worn».
 */
export const Board = memo(function Board({ items, width, height, tone, named, onPiece, names, mini = false, accessibilityLabel }: BoardProps) {
  const c = usePalette(tone);
  const screenWidth = useWindowDimensions().width;
  const pieces = useMemo(() => boardPieces(items), [items]);
  const aspects = useAspects(pieces);
  const showNames = !mini && (names ?? screenWidth >= NAMES_MIN_WINDOW);
  const grid = useMemo(() => boardGrid(pieces.length, width, height, { names: showNames, gap: mini ? 2 : width < 240 ? 4 : 8 }), [pieces.length, width, height, showNames]);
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
          mini={mini} colors={c} onPiece={onPiece} />;
      })}
    </View>
  );
});

type CellProps = { cell: BoardCell; item: WardrobeItem; aspect: number | null | undefined; hidden: boolean; named: boolean; mini: boolean;
  colors: AppPalette; onPiece?: (item: WardrobeItem) => void };

/** One tile: the garment, its name; the whole tile a button. */
function Cell({ cell, item, aspect, hidden, named, mini, colors: c, onPiece }: CellProps) {
  const uri = item.imageUri;
  const cutout = Boolean(uri) && (isCutout(uri) || Boolean(item.cutoutMeta));
  const shape = pieceShape(item.cutoutMeta, aspect);
  const inner = (
    <>
      {cutout && uri ? (() => {
        const rect = garmentRect(local(cell.box, cell), shape.aspect, shape.fill);
        return <Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0}
          style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, opacity: hidden ? 0 : 1 }} />;
      })() : <Print box={local(cell.box, cell)} uri={uri} aspect={aspect} c={c} mini={mini} />}
      {cell.name ? (
        <View style={[styles.nameRow, { left: cell.name.x - cell.x, top: cell.name.y - cell.y, width: cell.name.w, height: cell.name.h }]}>
          <Text style={[font(named ? 'medium' : 'regular'), styles.name, cell.name.h > NAME_HEIGHT && styles.nameTwo, { color: named ? c.ink : c.soft }]} {...(cell.name.h > NAME_HEIGHT ? { numberOfLines: 2 } : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.85 })}>{item.name}</Text>
        </View>
      ) : null}
    </>
  );
  const frame = { position: 'absolute' as const, left: cell.x, top: cell.y, width: cell.w, height: cell.h };
  const radius = Math.min(RADIUS.control, Math.max(4, Math.min(cell.w, cell.h) * 0.1));
  if (!onPiece) return <Tile tone={c.isDark ? 'dark' : 'light'} radius={radius} style={frame}>{inner}</Tile>;
  return (
    <AppPressable haptics="selection" feedback={false} accessibilityRole="button" accessibilityLabel={item.name} onPress={() => onPiece(item)} style={frame}>
      <Tile tone={c.isDark ? 'dark' : 'light'} radius={radius} style={StyleSheet.absoluteFill}>{inner}</Tile>
    </AppPressable>
  );
}

/** A rect of the board in its cell's own coordinates. */
const local = (rect: { x: number; y: number; w: number; h: number }, cell: BoardCell) => ({ x: rect.x - cell.x, y: rect.y - cell.y, w: rect.w, h: rect.h });

/** A photograph with its own ground (or a piece with no picture): a small print, centred. */
function Print({ box, uri, aspect, c, mini }: { box: { x: number; y: number; w: number; h: number }; uri?: string; aspect: number | null | undefined; c: AppPalette; mini: boolean }) {
  const rect = printRect(box, aspect);
  const radius = mini ? 3 : RADIUS.mark;
  return (
    <View style={[styles.print, { left: rect.x, top: rect.y, width: rect.w, height: rect.h, borderRadius: radius, backgroundColor: uri ? PRINT : 'transparent' }, uri && !mini ? shadow(c.isDark) : null]}>
      {uri ? <Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: rect.w, height: rect.h, borderRadius: radius }} />
        : <Shirt size={Math.max(10, Math.round(rect.w * 0.34))} strokeWidth={1.4} color={c.faint} />}
    </View>
  );
}

const styles = StyleSheet.create({
  nameRow: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  nameTwo: { fontSize: 12, lineHeight: 16 },
  print: { position: 'absolute', alignItems: 'center', justifyContent: 'center' }
});
