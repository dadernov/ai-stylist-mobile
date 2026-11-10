import { useEffect, useId, useMemo, useState } from 'react';
import { Image, ImageStyle, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { Shirt } from 'lucide-react-native';
import { RADII, STAGE } from '../../constants/theme';
import { WardrobeItem } from '../../data/mock';
import { fitRect } from './imageFit';
import { useGround } from './PaperBackdrop';
import { PRINT_FRAME, printBorder } from './railMotion';
import { isCutout } from './studio';
import { useAspects } from './useAspects';
import { useImageAspect } from './useImageAspect';

/** A print's corners: a photo print on the paper, not a card. */
export const PRINT_RADIUS = RADII.print;
/** The print fills the whole box it is given: for a box already made to the photo's shape. */
export const FULL_FRAME = { width: 1, height: 1 };
/** A piece's shape comes in a moment; one still not known after this long stands as unknown (a 3:4 print, a square box). */
export const SHAPE_WAIT_MS = 800;

/**
 * The soft contact shadow under a floating piece: an ellipse in the paper's own shade (PAPERS[p].shade, a deeper tone of
 * the paper, never grey), strongest in the middle and gone at its edge.
 */
export function FloorShadow({ width, height = 30, color = '#000000', opacity = 0.3 }: { width: number; height?: number; color?: string; opacity?: number }) {
  // Its own id: on the web every gradient lives in one document, and a shared id would paint all of them in the first one's colour.
  const id = `floor${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={color} stopOpacity={opacity} />
          <Stop offset="0.4" stopColor={color} stopOpacity={opacity * 0.6} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={width / 2} cy={height / 2} rx={width / 2} ry={height / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * A piece's own shape, width ÷ height: a cut-out's (measured once a session) or a print's photo. `undefined` while it is
 * measured, `null` with no picture or when it cannot be measured.
 */
export function usePieceAspect(item?: WardrobeItem): number | null | undefined {
  const pieces = useMemo(() => (item ? [item] : undefined), [item]);
  const cutouts = useAspects(pieces);
  const uri = item?.imageUri;
  const print = Boolean(uri && !isCutout(uri));
  const photo = useImageAspect(print ? uri : null);
  if (!item || !uri) return null;
  return print ? photo : cutouts[item.id];
}

type GarmentImageProps = {
  item?: WardrobeItem;
  style: StyleProp<ImageStyle>;
  blur?: number;
  /** A photo with its own ground (not a cut-out) is shown as a print: the photo in a white border on its paper. */
  print?: boolean;
  printRadius?: number;
  /** The print's white border: 6 px at stage size by default, thinner on a small print. */
  printBorder?: number;
  /** The photo's width ÷ height when the caller has it already; it is measured here otherwise. */
  aspect?: number | null;
  /** The share of the box a print may take: PRINT_FRAME by default, FULL_FRAME for a box made to the photo's shape. */
  frame?: { width: number; height: number };
  onLoadEnd?: () => void;
  onError?: () => void;
};

/**
 * A garment on its paper: a cut-out floats bare; a photo with its own ground becomes a print (`print`), the whole photo
 * in a white border that hugs it. Decoded at the size it is laid out at, not the file's: iOS does that by itself,
 * Android asks for it here.
 */
export function GarmentImage({ item, style, blur, print, printRadius = PRINT_RADIUS, printBorder: border, aspect, frame = PRINT_FRAME, onLoadEnd, onError }: GarmentImageProps) {
  const ground = useGround();
  const uri = item?.imageUri;
  const asPrint = Boolean(print && uri && !isCutout(uri));
  const measured = useImageAspect(asPrint && aspect === undefined ? uri : null);
  const pending = aspect !== undefined ? aspect : measured;
  // A shape that does not come in time is taken as unknown (3:4), so the print never waits for ever with no photo in it.
  const [waited, setWaited] = useState<string | null>(null);
  useEffect(() => {
    if (!asPrint || !uri || pending !== undefined) return;
    const timer = setTimeout(() => setWaited(uri), SHAPE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [asPrint, uri, pending === undefined]);
  const shape = pending === undefined && waited === uri ? null : pending;
  const flat = (StyleSheet.flatten(style) || {}) as ViewStyle;
  const fixed = typeof flat.width === 'number' && typeof flat.height === 'number' ? { width: flat.width, height: flat.height } : null;
  const [laid, setLaid] = useState<{ width: number; height: number } | null>(null);
  if (!uri) return <View style={[style as StyleProp<ViewStyle>, styles.centre]}><Shirt size={48} strokeWidth={1} color={ground.soft} /></View>;
  if (!asPrint) return <Image source={{ uri }} style={style} resizeMode="contain" resizeMethod="resize" fadeDuration={0} blurRadius={blur} onLoadEnd={onLoadEnd} onError={onError} />;
  const box = fixed || laid;
  // The print waits for the photo's shape (a moment), so its border never stands around empty paper.
  const rect = box && shape !== undefined ? fitRect(shape, box.width * frame.width, box.height * frame.height) : null;
  const edge = border ?? (rect ? printBorder(Math.min(rect.width, rect.height)) : 0);
  const onLayout = fixed ? undefined : (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setLaid(current => (current && current.width === width && current.height === height ? current : { width, height }));
  };
  return (
    <View style={[style as StyleProp<ViewStyle>, styles.centre]} onLayout={onLayout}>
      {rect ? (
        <View style={[styles.print, { width: rect.width, height: rect.height, padding: edge, borderRadius: printRadius }]}>
          {/* The rect is the photo's own shape, so the whole photo fills it to within a pixel; never cropped. */}
          <Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} blurRadius={blur} onLoadEnd={onLoadEnd} onError={onError}
            style={[styles.photo, { borderRadius: Math.max(0, printRadius - edge) }]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  print: { backgroundColor: STAGE.text, overflow: 'hidden' },
  photo: { flex: 1, width: '100%' }
});
