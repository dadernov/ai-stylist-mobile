import { memo } from 'react';
import { Image, ImageSourcePropType, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { PRINT, RADIUS, shadow } from '../../constants/theme';
import { fitBox } from '../studio/railMotion';
import { isCutout } from '../../domain/cutout';
import { STAGE_IMAGES } from './images';
import { usePalette } from './palette';

export type SpotProps = {
  /** A garment's cut-out or a photograph by uri, or a bundled picture. */
  uri?: string | null;
  source?: ImageSourcePropType;
  /** The picture's width ÷ height (a square is assumed until it is known). */
  aspect?: number | null;
  /** The box: the subject is fitted inside and stands on its bottom edge. */
  width: number;
  height: number;
  /** A photograph with its own ground: a print with rounded corners. By default every picture that is not a cut-out. */
  framed?: boolean;
  /** The soft contact shadow under a cut-out (on by default; leave about 16 pt of room under the box). */
  shadow?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** One garment shown large, standing on its own soft shadow. */
export const Spot = memo(function Spot({ uri, source, aspect, width, height, framed, shadow: grounded = true, style }: SpotProps) {
  const { isDark } = usePalette();
  const asPrint = framed ?? Boolean(uri && !isCutout(uri));
  const picture = uri ? { uri } : source;
  if (!picture) return <View pointerEvents="none" style={[{ width, height }, style]} />;
  const box = asPrint ? fitBox(aspect, width * 0.86, height) : fitBox(aspect, width, height);
  const left = (width - box.width) / 2;
  const top = height - box.height;
  const image = <Image source={picture} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: box.width, height: box.height, borderRadius: asPrint ? RADIUS.tile : 0 }} />;
  return (
    <View pointerEvents="none" style={[{ width, height }, style]}>
      {!asPrint && grounded ? (
        <Image source={STAGE_IMAGES.contactShadow.source} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: (width - box.width * 1.1) / 2, top: height - 10, width: box.width * 1.1, height: 22, opacity: isDark ? 1 : 0.7 }} />
      ) : null}
      <View style={[{ position: 'absolute', left, top, width: box.width, height: box.height }, asPrint ? [styles.print, shadow(isDark, 'lift')] : null]}>{image}</View>
    </View>
  );
});

const styles = StyleSheet.create({ print: { backgroundColor: PRINT, borderRadius: RADIUS.tile } });
