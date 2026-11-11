import { memo, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Shirt } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { STAGE_IMAGES } from '../stage/images';
import { stageColors, useStageColors } from '../stage/tokens';
import { SHAPE_WAIT_MS } from '../studio/Garment';
import { font, isCutout } from '../studio/studio';
import { useAspects } from '../studio/useAspects';
import { FigureBox, figureLayout, figurePieces } from './figure';
import { assumedBounds, garmentShape, pictureRect } from './garmentBounds';
import { useGarmentBounds } from './useGarmentBounds';

/** A print's paper: the white of a photograph's border, the same in both lights. */
const PRINT_PAPER = '#F2F0EB';
/** The shoes' reflection on the show's glossy floor: this many fading bands of the mirrored picture (no blur). */
const BANDS = 5;

export type FigureProps = {
  items: WardrobeItem[];
  /** The box the figure stands in: the floor is its bottom edge (leave ~12 % of room under it for the light). */
  width: number;
  height: number;
  /** Force a light (a film frame is always a studio print): by default the theme's. */
  light?: 'show' | 'studio';
  /** The pool of light, the contact shadows and the shoes' reflection under it (the line-up's figure in the light). */
  lit?: boolean;
  /** The shoes' reflection (by default when lit): only the figure in focus gets it, the neighbours draw no mirrored copies. */
  reflect?: boolean;
  /** A piece tapped: its id. Without it the figure takes no touches. */
  onPiece?: (item: WardrobeItem) => void;
  /** The piece named on the stage just now: a slip with its name over it. */
  named?: string | null;
  /** Read out for the figure as a whole when it takes no touches. */
  accessibilityLabel?: string;
};

/**
 * An outfit as a standing figure (figureLayout): the top over the bottom at the waist, the shoes on the floor line, the
 * bag beside at hand height, accessories where they are worn; a garment photographed with its own ground stands beside it
 * as a small white-framed print. Each picture is drawn in a box of its own shape. Until every cut-out's shape is known
 * (a moment) the figure waits unseen, so nothing jumps. In the light: a pool on the show's floor, contact shadows.
 */
export const Figure = memo(function Figure({ items, width, height, light, lit = false, reflect = lit, onPiece, named, accessibilityLabel }: FigureProps) {
  const theme = useStageColors();
  const c = light ? stageColors(light === 'show') : theme;
  const aspects = useAspects(items);
  const bounds = useGarmentBounds(items);
  // Each cut-out laid out by its opaque box (a long garment lying tilted stood upright), not by its picture's margins.
  const shapes = useMemo(() => {
    const roles = new Map(figurePieces(items, {}, isCutout).map(piece => [piece.id, piece.role]));
    const out: Record<string, ReturnType<typeof garmentShape>> = {};
    for (const item of items) {
      const aspect = aspects[item.id];
      const role = roles.get(item.id);
      if (!role || role === 'print' || typeof aspect !== 'number' || bounds[item.id] === undefined) continue;
      out[item.id] = garmentShape(bounds[item.id] ?? assumedBounds(aspect), aspect, role);
    }
    return out;
  }, [items, aspects, bounds]);
  const pieces = useMemo(() => figurePieces(items, Object.fromEntries(items.map(item => [item.id, shapes[item.id]?.aspect ?? aspects[item.id]])), isCutout), [items, aspects, shapes]);
  const layout = useMemo(() => figureLayout(pieces, width, height), [pieces, width, height]);
  const byId = useMemo(() => new Map(items.map(item => [item.id, item])), [items]);
  const pending = pieces.some(piece => piece.cutout && (aspects[piece.id] === undefined || bounds[piece.id] === undefined));
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setWaited(true), SHAPE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [pending]);
  if (!width || !height) return null;
  const hidden = pending && !waited;
  const base = layout.base.w > 0 ? layout.base : { x: width * 0.3, w: width * 0.4 };
  const poolWidth = Math.max(base.w * 1.9, width * 0.62);
  const poolHeight = poolWidth * 0.24;
  const shoes = layout.boxes.find(box => box.role === 'shoes' || box.role === 'boots');
  const band = shoes ? Math.max(1, Math.round((shoes.h * 0.6) / BANDS)) : 0;
  const shoesRect = shoes ? rectOf(shoes, shapes[shoes.id], aspects[shoes.id]) : null;
  const named$ = named ? layout.boxes.find(box => box.id === named) : undefined;
  return (
    <View pointerEvents={onPiece ? 'box-none' : 'none'} style={{ width, height, opacity: hidden ? 0 : 1 }}
      accessible={!onPiece && Boolean(accessibilityLabel)} accessibilityRole={!onPiece && accessibilityLabel ? 'image' : undefined} accessibilityLabel={onPiece ? undefined : accessibilityLabel}>
      {lit && c.show ? (
        <Image source={STAGE_IMAGES.floorPool.source} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: base.x + base.w / 2 - poolWidth / 2, top: height - poolHeight * 0.48, width: poolWidth, height: poolHeight }} />
      ) : null}
      {lit && !c.show ? (
        <Image source={STAGE_IMAGES.contactShadow.source} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: base.x - base.w * 0.1, top: height - 12, width: base.w * 1.2, height: 24, opacity: 0.55 }} />
      ) : null}
      {/* Contact shadows under what stands on the floor. */}
      {(lit || !c.show) ? layout.feet.map((foot, n) => (
        <Image key={`f${n}`} source={STAGE_IMAGES.contactShadow.source} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: foot.x - foot.w * 0.12, top: height - Math.max(5, foot.w * 0.09), width: foot.w * 1.24, height: Math.max(10, foot.w * 0.18),
            opacity: c.show ? 0.9 : lit ? 0.85 : 0.6 }} />
      )) : null}
      {/* The shoes mirrored in the show's glossy floor. */}
      {lit && reflect && c.show && shoes && shoesRect && byId.get(shoes.id)?.imageUri ? Array.from({ length: BANDS }, (_, i) => (
        <View key={`r${i}`} style={{ position: 'absolute', left: shoes.x, top: height + i * band, width: shoes.w, height: band, overflow: 'hidden',
          opacity: 0.2 * Math.pow(1 - (i + 0.5) / BANDS, 1.4) }}>
          <Image source={{ uri: byId.get(shoes.id)!.imageUri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0}
            style={{ position: 'absolute', left: shoesRect.left - shoes.x, top: height - (shoesRect.top + shoesRect.height) - i * band, width: shoesRect.width, height: shoesRect.height,
              transform: [{ scaleY: -1 }, ...(shoesRect.turn ? [{ rotate: `${-shoesRect.turn}deg` }] : [])] }} />
        </View>
      )) : null}
      {layout.boxes.map(box => <Piece key={box.id} box={box} rect={rectOf(box, shapes[box.id], aspects[box.id])} item={byId.get(box.id)} show={c.show} soft={c.soft} />)}
      {named$ ? <NameSlip box={named$} name={byId.get(named$.id)?.name || ''} width={width} /> : null}
      {onPiece ? layout.boxes.map(box => {
        const item = byId.get(box.id);
        if (!item) return null;
        return (
          <AppPressable key={`t${box.id}`} haptics="selection" feedback={false} accessibilityRole="button" accessibilityLabel={item.name}
            onPress={() => onPiece(item)} style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h }}>{null}</AppPressable>
        );
      }) : null}
    </View>
  );
});

/** Where a cut-out's picture is drawn so that its garment fills its box: its margins outside the box, a tilt undone. */
function rectOf(box: FigureBox, shape: ReturnType<typeof garmentShape> | undefined, aspect: number | null | undefined) {
  if (box.print || !shape || typeof aspect !== 'number') return { left: box.x, top: box.y, width: box.w, height: box.h, turn: 0 };
  return pictureRect(box, shape, aspect);
}

/** One piece: a cut-out bare (its picture placed by its garment's box), or a photograph as a print in a thin white frame. */
function Piece({ box, rect, item, show, soft }: { box: FigureBox; rect: ReturnType<typeof rectOf>; item?: WardrobeItem; show: boolean; soft: string }) {
  const uri = item?.imageUri;
  if (!box.print && uri) {
    return <Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0}
      style={{ position: 'absolute', left: rect.left, top: rect.top, width: rect.width, height: rect.height, ...(rect.turn ? { transform: [{ rotate: `${rect.turn}deg` }] } : null) }} />;
  }
  const frame = Math.max(2, Math.round(Math.min(box.w, box.h) * 0.045));
  return (
    <View style={[styles.print, show ? styles.printShow : styles.printStudio, { left: box.x, top: box.y, width: box.w, height: box.h, padding: frame }]}>
      {uri ? <Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={styles.fill} />
        : <View style={[styles.fill, styles.centre]}><Shirt size={Math.max(12, Math.round(box.w * 0.34))} strokeWidth={1} color={soft} /></View>}
    </View>
  );
}

/** The name of a piece tapped on the stage: a small squared slip over it, a show note in mono. */
function NameSlip({ box, name, width }: { box: FigureBox; name: string; width: number }) {
  const c = useStageColors();
  const slip = Math.min(180, width - 8);
  const left = Math.max(4, Math.min(width - slip - 4, box.x + box.w / 2 - slip / 2));
  return (
    <View pointerEvents="none" style={[styles.slipRow, { left, width: slip, top: Math.max(0, box.y + box.h * 0.42 - 12) }]}>
      <View style={[styles.slip, { backgroundColor: c.surface, borderColor: c.edge }]}>
        <View style={[styles.dot, { backgroundColor: c.tally }]} />
        <Text style={[font('medium'), styles.slipText, { color: c.ink }]} numberOfLines={2}>{name}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  print: { position: 'absolute', backgroundColor: PRINT_PAPER, borderRadius: 1 },
  printShow: { shadowColor: '#000000', shadowOpacity: 0.55, shadowRadius: 8, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  printStudio: { shadowColor: '#000000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 4, height: 6 }, elevation: 3 },
  fill: { flex: 1, width: '100%' },
  centre: { alignItems: 'center', justifyContent: 'center' },
  slipRow: { position: 'absolute', alignItems: 'center' },
  slip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 2, paddingHorizontal: 8, paddingVertical: 5, maxWidth: '100%' },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  slipText: { flexShrink: 1, fontSize: 13, lineHeight: 17 }
});
