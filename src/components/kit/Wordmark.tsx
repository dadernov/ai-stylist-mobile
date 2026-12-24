import { memo } from 'react';
import { StyleProp, Text, View, ViewStyle } from 'react-native';
import { FONTS } from '../../constants/theme';
import { WORDMARK_METRICS } from './numbers';
import { usePalette } from './palette';

/** «TryLook», the name set in Geologica. `width` sets its size. */
export const Wordmark = memo(function Wordmark({ width, color, style }: { width: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
  const fontSize = width * WORDMARK_METRICS.ratio;
  return (
    <View style={[{ width, height: fontSize }, style]} accessible accessibilityRole="image" accessibilityLabel="TryLook">
      <Text allowFontScaling={false} style={{ fontFamily: FONTS.display, position: 'absolute', left: 0, top: 0, width: width * 1.2, fontSize, lineHeight: fontSize,
        letterSpacing: WORDMARK_METRICS.tracking * fontSize, color: color || c.ink }}>TryLook</Text>
    </View>
  );
});
