import { Image, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { RADII } from '../constants/theme';
import { useImageAspect } from './studio/useImageAspect';
import { FittedFrame } from './ui/FittedFrame';

/** The white border of a print. */
const BORDER = 4;

/**
 * A photo with its own ground (the person's photo, a garment shot that is not a cut-out) shown as a print on its paper:
 * a thin white border and the corners of a cover. The frame takes the photo's own shape, so nothing is cut off.
 * `height` sizes it by height alone (its width follows the photo); otherwise it fits in `style`'s space.
 */
export function PhotoPrint({ uri, height, style, accessibilityLabel }: { uri: string; height?: number; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const aspect = useImageAspect(uri);
  const space = height ? { height, width: height * Math.min(Math.max(aspect || 0.75, 0.5), 1.25) } : null;
  return (
    <FittedFrame aspect={aspect} radius={RADII.print} style={[space, style]} fill="#FFFFFF">
      <Image source={{ uri }} resizeMode="contain" style={styles.photo} accessibilityLabel={accessibilityLabel} />
    </FittedFrame>
  );
}

const styles = StyleSheet.create({
  photo: { position: 'absolute', top: BORDER, left: BORDER, right: BORDER, bottom: BORDER, borderRadius: RADII.print - 2 }
});
