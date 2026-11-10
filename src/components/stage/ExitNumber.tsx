import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleProp, Text, View, ViewStyle } from 'react-native';
import Svg, { Text as SvgText } from 'react-native-svg';
import { FONTS } from '../../constants/theme';
import { display, useReducedMotion } from '../studio/studio';
import { exitNumberMetrics, formatExit, TRACKING } from './numbers';
import { useStageColors } from './tokens';

const NATIVE = Platform.OS !== 'web';
export { DIGIT_BASELINE, DIGIT_TOP, exitNumberMetrics, formatExit } from './numbers';

export type ExitNumberProps = {
  /** The number (zero-padded with formatExit) or a ready string. */
  value: number | string;
  /** The tallest the digits may be, in pt. */
  height: number;
  /** The widest the whole number may be. */
  maxWidth: number;
  color?: string;
  /** Only its outline (the empty spot's «01»). */
  outline?: boolean;
  /** A change of value rolls the new number up into place (cross-fade under reduced motion: at once). */
  roll?: boolean;
  /** Its opacity: a number behind a subject may be quieter. */
  opacity?: number;
  /** Position it (absolute) where it goes; its box is metrics.width × metrics.height, digits at metrics.digitTop. */
  style?: StyleProp<ViewStyle>;
};

/**
 * The giant exit number: Inter Tight 900, the biggest thing on a screen, sized to a box. It may be cropped by the screen
 * edge and sits behind a subject (render it first). The line box equals the font size, so its glyphs never leave the
 * box on iOS. Not announced: say the number in words nearby.
 */
export const ExitNumber = memo(function ExitNumber({ value, height, maxWidth, color, outline, roll = true, opacity = 1, style }: ExitNumberProps) {
  const c = useStageColors();
  const reduced = useReducedMotion();
  const text = typeof value === 'number' ? formatExit(value) : value;
  const m = exitNumberMetrics(text, height, maxWidth);
  const ink = color || c.ink;
  // The number rolls: the old one goes up and out while the new one comes up from below.
  const [previous, setPrevious] = useState<string | null>(null);
  const t = useRef(new Animated.Value(1)).current;
  const last = useRef(text);
  useEffect(() => {
    if (last.current === text) return;
    const old = last.current;
    last.current = text;
    if (!roll || reduced) { setPrevious(null); t.setValue(1); return; }
    setPrevious(old);
    t.setValue(0);
    Animated.timing(t, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start(({ finished }) => { if (finished) setPrevious(null); });
  }, [text, roll, reduced, t]);
  const shift = m.fontSize * 0.16;
  // Laid out wider than measured: a platform's tracking or rounding must never wrap or cut the digits.
  const layer = { position: 'absolute' as const, left: 0, top: 0, width: Math.ceil(m.width * 1.25) + 8, height: m.height };
  const glyphs = (shown: string) => outline ? (
    <Svg width={m.width + 4} height={m.height}>
      <SvgText x={1} y={m.baseline} fontFamily={FONTS.display} fontSize={m.fontSize} letterSpacing={m.fontSize * TRACKING}
        fill="none" stroke={ink} strokeWidth={1.5}>{shown}</SvgText>
    </Svg>
  ) : (
    <Text style={[display(900, shown), { fontSize: m.fontSize, lineHeight: m.fontSize, height: m.height, letterSpacing: m.fontSize * TRACKING, color: ink }]}
      allowFontScaling={false}>{shown}</Text>
  );
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[{ width: m.width + 4, height: m.height, opacity }, style]}>
      {previous ? (
        <Animated.View style={[layer, { opacity: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -shift] }) }] }]}>{glyphs(previous)}</Animated.View>
      ) : null}
      <Animated.View style={[layer, previous ? { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [shift, 0] }) }] } : null]}>
        {glyphs(text)}
      </Animated.View>
    </View>
  );
});
