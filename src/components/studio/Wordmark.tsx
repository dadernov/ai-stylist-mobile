import { memo } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import WORDMARK from '../../../assets/redesign/wordmark.json';
import { useGround } from './PaperBackdrop';

const [, , VIEW_WIDTH, VIEW_HEIGHT] = WORDMARK.viewBox.split(' ').map(Number);

/** Height over width of the drawn wordmark (the «y» descends below the baseline). */
export const WORDMARK_RATIO = VIEW_HEIGHT / VIEW_WIDTH;
/** Where the baseline and the cap height fall, as shares of the wordmark's height: for setting it as a masthead. */
export const WORDMARK_BASELINE = WORDMARK.baseline / VIEW_HEIGHT;
export const WORDMARK_CAP_TOP = WORDMARK.capHeight / VIEW_HEIGHT;

/**
 * «TryLook»: outlined Playfair (opsz 1200, wdth 87.5, wght 500), the masthead of covers and the logo in headers. In the
 * ink of whatever it stands on unless a colour is given.
 */
export const Wordmark = memo(function Wordmark({ width, color, style }: { width: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const ground = useGround();
  return (
    // In a View: on the web a bare svg would paint under a paper laid out absolutely behind it.
    <View style={[{ width, height: width * WORDMARK_RATIO }, style]} accessible accessibilityRole="image" accessibilityLabel="TryLook">
      <Svg width={width} height={width * WORDMARK_RATIO} viewBox={WORDMARK.viewBox}>
        {WORDMARK.paths.map((d, index) => <Path key={index} d={d} fill={color || ground.ink} />)}
      </Svg>
    </View>
  );
});
