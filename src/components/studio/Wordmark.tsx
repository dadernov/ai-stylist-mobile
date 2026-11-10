import { memo } from 'react';
import { StyleProp, Text, View, ViewStyle } from 'react-native';
import { display } from './studio';
import { useGround } from './PaperBackdrop';

import { WORDMARK_METRICS } from '../stage/numbers';

/** Height over width of the set wordmark (its line box is one em). */
export const WORDMARK_RATIO = WORDMARK_METRICS.ratio;
/** Where the baseline and the cap height fall, as shares of its height (the face's box is centred in the line). */
export const WORDMARK_BASELINE = WORDMARK_METRICS.baseline;
export const WORDMARK_CAP_TOP = WORDMARK_METRICS.capTop;

/**
 * «TryLook» set in Inter Tight 900 with tight tracking (the serif wordmark is retired). In the ink of whatever it stands
 * on unless a colour is given. `width` sets its size.
 */
export const Wordmark = memo(function Wordmark({ width, color, style }: { width: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const ground = useGround();
  const fontSize = width * WORDMARK_RATIO;
  return (
    <View style={[{ width, height: fontSize }, style]} accessible accessibilityRole="image" accessibilityLabel="TryLook">
      <Text allowFontScaling={false} style={[display(900, 'TryLook'), { position: 'absolute', left: 0, top: 0, width: width * 1.2, fontSize, lineHeight: fontSize, letterSpacing: -0.06 * fontSize, color: color || ground.ink }]}>TryLook</Text>
    </View>
  );
});
