import { memo, ReactNode, useMemo } from 'react';
import { Image, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Shirt } from 'lucide-react-native';
import { PAPERS, PaperName, RADII } from '../constants/theme';
import { WardrobeItem } from '../data/mock';
import { AppPressable } from './AppPressable';
import { CARD_ASPECT, CollagePiece, collageLook } from './studio/lookLayout';
import { onPaper } from './studio/paper';
import { PaperSurface } from './studio/PaperBackdrop';
import { font, isCutout, serif } from './studio/studio';

type CollageProps = {
  items: WardrobeItem[];
  /** The paper the look stands on: its shadows take that paper's deeper tone. */
  paper: PaperName;
  width: number;
  height: number;
  pad?: number;
  /**
   * Soft contact shadows under the pieces, in the paper's own deeper tone. Only for one large collage on a screen: a
   * grid of covers goes without (no blur per tile).
   */
  shadows?: boolean;
};

/**
 * A look as a collage of cut-outs standing straight on its paper: the clothes overlap a little like a flat lay, the
 * top or dress the largest, shoes and bag smaller and lower (collageLook). A photo with its own ground is a print with
 * a thin white border; a piece with no picture is a quiet outline, never a grey box.
 */
export const LookCollage = memo(function LookCollage({ items, paper, width, height, pad, shadows = false }: CollageProps) {
  const placed = useMemo(() => collageLook(items, width, height, { pad }), [items, width, height, pad]);
  const byId = useMemo(() => new Map(items.map(item => [item.id, item])), [items]);
  if (!width || !height) return null;
  return (
    <View pointerEvents="none" style={{ width, height }}>
      {placed.map(piece => <Piece key={piece.id} piece={piece} item={byId.get(piece.id)} paper={paper} stage={height} shadows={shadows} />)}
    </View>
  );
});

function Piece({ piece, item, paper, stage, shadows }: { piece: CollagePiece; item?: WardrobeItem; paper: PaperName; stage: number; shadows: boolean }) {
  const { x, y, w, h } = piece;
  // A soft shadow below, tinted by the paper: on iOS and the web it follows the cut-out's own outline. The box must not
  // clip it (an image clips by default): a clipped shadow shows the box's edge.
  const shadow = shadows ? { shadowColor: PAPERS[paper].shade, shadowOpacity: 0.34, shadowRadius: Math.max(4, Math.round(stage * 0.026)),
    shadowOffset: { width: 0, height: Math.max(3, Math.round(stage * 0.02)) }, overflow: 'visible' as const } : null;
  if (!item?.imageUri) {
    const side = Math.max(18, Math.round(Math.min(w, h) * 0.42));
    return <View style={[styles.box, { left: x, top: y, width: w, height: h }]}>
      <Shirt size={side} strokeWidth={1} color={onPaper(paper).soft} />
    </View>;
  }
  if (!isCutout(item.imageUri)) {
    // A print of the card's shape, as large as its box allows, centred in it; the photo is shown whole inside its margin.
    const cardW = Math.min(w, h * CARD_ASPECT), cardH = cardW / CARD_ASPECT;
    const border = Math.max(3, Math.round(cardW * 0.045));
    return <View style={[styles.print, shadow, { left: x + (w - cardW) / 2, top: y + (h - cardH) / 2, width: cardW, height: cardH, padding: border,
      borderRadius: Math.min(RADII.print, cardW * 0.05) }]}>
      <Image source={{ uri: item.imageUri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={styles.fill} />
    </View>;
  }
  return <Image source={{ uri: item.imageUri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0}
    style={[styles.cutout, shadow, { left: x, top: y, width: w, height: h }]} />;
}

/** The day a look was made, as a cover says it: «4 ноября», the year only when it isn't this one. */
export function coverDate(timestamp: number, locale: string, now = Date.now()) {
  const date = new Date(timestamp);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
}

type CoverProps = {
  items: WardrobeItem[];
  paper: PaperName;
  width: number;
  title: string;
  /** One quiet line under the name: a date, or how many pieces. */
  meta?: string;
  /** A try-on of the look, drawn by the caller (whole: FittedImage) in the cover's picture box instead of the collage. */
  picture?: ReactNode;
  onPress: () => void;
  accessibilityLabel?: string;
  /** Something over the picture's corner, e.g. a status. */
  badge?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

// The picture on a cover: 4:5 inside a narrow margin of its paper.
const COVER_MARGIN = 8;
const COVER_ASPECT = 0.8;

/** The height of the picture box on a cover this wide (the name and its line come under it). */
export const coverArtHeight = (width: number) => Math.round((width - 2 * COVER_MARGIN) / COVER_ASPECT);

/**
 * A look as a small cover on its own paper: the try-on photo the caller gives (`picture`), else the collage; the look's
 * name in the serif and a line in Jost, all in the paper's ink.
 */
export const LookCover = memo(function LookCover({ items, paper, width, title, meta, picture, onPress, accessibilityLabel, badge, style }: CoverProps) {
  const { ink, soft } = onPaper(paper);
  const artW = Math.max(0, width - 2 * COVER_MARGIN), artH = coverArtHeight(width);
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={accessibilityLabel || title} onPress={onPress} style={[styles.coverPress, { width }, style]}>
      <View style={styles.cover}>
        <PaperSurface paper={paper} />
        <View style={[styles.art, { width: artW, height: artH }]}>
          {picture ?? (artW > 0 ? <LookCollage items={items} paper={paper} width={artW} height={artH} pad={6} /> : null)}
          {badge}
        </View>
        <View style={styles.caption}>
          {/* The name wraps as far as it needs: a cover's title is never cut. */}
          <Text style={[serif('regular'), styles.coverTitle, { color: ink }]}>{title}</Text>
          {meta ? <Text style={[font('regular'), styles.coverMeta, { color: soft }]} numberOfLines={1}>{meta}</Text> : null}
        </View>
      </View>
    </AppPressable>
  );
});

const styles = StyleSheet.create({
  box: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  cutout: { position: 'absolute' },
  print: { position: 'absolute', backgroundColor: '#FFFFFF' },
  fill: { flex: 1, width: '100%', height: '100%' },
  // Covers side by side share the taller one's height: the paper fills it, the rows stay even.
  coverPress: { borderRadius: RADII.print },
  cover: { flexGrow: 1, borderRadius: RADII.print, overflow: 'hidden' },
  art: { marginTop: COVER_MARGIN, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  caption: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 3 },
  coverTitle: { fontSize: 17, lineHeight: 21, letterSpacing: -0.1 },
  coverMeta: { fontSize: 12, lineHeight: 16 }
});
