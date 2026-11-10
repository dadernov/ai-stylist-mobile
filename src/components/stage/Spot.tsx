import { memo, ReactNode } from 'react';
import { Image, ImageSourcePropType, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { fitBox } from '../studio/railMotion';
import { isCutout } from '../studio/studio';
import { STAGE_IMAGES } from './images';
import { stageColors, useStageColors } from './tokens';

/** The reflection is drawn as this many horizontal bands of the mirrored subject, each fainter than the last (each band
 *  draws the picture once more: five keep the floor glossy without ten copies of every garment). */
const BANDS = 5;

export type SpotProps = {
  /** The subject: a picture by uri (a garment cut-out, or a photograph) or a bundled source. */
  uri?: string | null;
  source?: ImageSourcePropType;
  /** The picture's width ÷ height (a square is assumed until it is known). */
  aspect?: number | null;
  /** The box the subject stands in: it is fitted inside and stands on the box's bottom edge (the floor line). */
  width: number;
  height: number;
  /** A photograph with its own ground, not a cut-out: it stands in the light as a print in a thin white frame. By default
   *  every picture that is not a PNG cut-out. */
  framed?: boolean;
  /** The glossy floor's reflection under it (the show; on by default there). */
  reflection?: boolean;
  /** The pool of light on the floor under it (the show; on by default there). */
  pool?: boolean;
  /** The soft contact shadow under it (the studio; on by default there). */
  shadow?: boolean;
  /** Force a light: by default the theme's. */
  light?: 'show' | 'studio';
  style?: StyleProp<ViewStyle>;
};

/**
 * A subject in the light: fitted into its box and standing on its bottom edge, with what the light makes under it,
 * drawn below the box (allow ~16 % of its height of room there): in the show a pool on the floor and a reflection (the
 * mirrored picture in fading bands, no blur), in the studio a soft contact shadow. Photographs that are not cut-outs
 * stand as a print in a thin white frame with a short shadow. Every image has an explicit size.
 */
export const Spot = memo(function Spot({ uri, source, aspect, width, height, framed, reflection, pool, shadow, light, style }: SpotProps) {
  const theme = useStageColors();
  const c = light ? stageColors(light === 'show') : theme;
  const asPrint = framed ?? Boolean(uri && !isCutout(uri));
  const picture = uri ? { uri } : source;
  const box = asPrint ? fitBox(aspect, width * 0.86, height) : fitBox(aspect, width, height);
  const left = (width - box.width) / 2;
  const top = height - box.height;
  const frame = asPrint ? Math.max(3, Math.round(Math.min(box.width, box.height) * 0.03)) : 0;
  const subject = (): ReactNode => picture ? (asPrint ? (
    <View style={[styles.print, { width: box.width, height: box.height, padding: frame }]}>
      <Image source={picture} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: box.width - frame * 2, height: box.height - frame * 2 }} />
    </View>
  ) : (
    <Image source={picture} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: box.width, height: box.height }} />
  )) : null;
  const showReflection = c.show && (reflection ?? true) && Boolean(picture);
  const showPool = c.show && (pool ?? true);
  const showShadow = !c.show && (shadow ?? true) && Boolean(picture);
  // Whole-pixel bands, so no seam shows between them.
  const band = Math.max(1, Math.round(Math.min(box.height * 0.2, height * 0.13) / BANDS));
  const poolWidth = Math.max(box.width * 1.7, width * 0.9);
  const poolHeight = poolWidth * 0.25;
  return (
    <View pointerEvents="none" style={[{ width, height }, style]}>
      {showPool ? (
        <Image source={STAGE_IMAGES.floorPool.source} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: (width - poolWidth) / 2, top: height - poolHeight * 0.45, width: poolWidth, height: poolHeight }} />
      ) : null}
      {showShadow ? (
        <Image source={STAGE_IMAGES.contactShadow.source} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: (width - box.width * 1.15) / 2, top: height - 9, width: box.width * 1.15, height: 20 }} />
      ) : null}
      {showReflection ? Array.from({ length: BANDS }, (_, i) => (
        // Band i of the mirror image: the subject turned upside down about the floor line, seen through a strip.
        <View key={i} style={{ position: 'absolute', left, top: height + i * band, width: box.width, height: band, overflow: 'hidden',
          opacity: 0.17 * Math.pow(1 - (i + 0.5) / BANDS, 1.3) }}>
          <View style={{ position: 'absolute', left: 0, top: -i * band, width: box.width, height: box.height, transform: [{ scaleY: -1 }] }}>{subject()}</View>
        </View>
      )) : null}
      <View style={[{ position: 'absolute', left, top, width: box.width, height: box.height }, asPrint ? (c.show ? styles.printShadowShow : styles.printShadowStudio) : null]}>
        {subject()}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  print: { backgroundColor: '#F2F0EB', borderRadius: 1 },
  printShadowShow: { shadowColor: '#000000', shadowOpacity: 0.6, shadowRadius: 10, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  printShadowStudio: { shadowColor: '#000000', shadowOpacity: 0.22, shadowRadius: 8, shadowOffset: { width: 6, height: 8 }, elevation: 4 }
});
