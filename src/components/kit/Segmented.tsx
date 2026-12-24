import { useEffect, useRef, useState } from 'react';
import { Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { RADIUS, shadow } from '../../constants/theme';
import { AppPressable } from '../AppPressable';
import { NATIVE, useReducedMotion } from './motion';
import { usePalette } from './palette';
import { font } from './text';

export type SegmentedProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Read out for the whole switch. */
  accessibilityLabel?: string;
  /** 'tab' when it changes what the screen shows (default), 'radio' when it is a setting. */
  role?: 'tab' | 'radio';
  /** md 44 high (default), sm 36: at the end of a settings row. */
  size?: 'md' | 'sm';
  tone?: 'dark' | 'light';
  style?: StyleProp<ViewStyle>;
};

const PAD = 3;

/** A switch between two or three: a quiet track, and a thumb that slides under the chosen word. */
export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel, role = 'tab', size = 'md', tone, style }: SegmentedProps<T>) {
  const c = usePalette(tone);
  const reduced = useReducedMotion();
  const at = Math.max(0, options.findIndex(option => option.value === value));
  const [width, setWidth] = useState(0);
  const part = width ? (width - PAD * 2) / options.length : 0;
  const slide = useRef(new Animated.Value(at)).current;
  useEffect(() => {
    if (reduced) { slide.setValue(at); return; }
    const run = Animated.spring(slide, { toValue: at, stiffness: 420, damping: 36, mass: 1, useNativeDriver: NATIVE });
    run.start();
    return () => run.stop();
  }, [at, reduced, slide]);
  const md = size === 'md';
  return (
    <View accessibilityRole={role === 'tab' ? 'tablist' : 'radiogroup'} accessibilityLabel={accessibilityLabel}
      onLayout={event => { const next = Math.round(event.nativeEvent.layout.width); setWidth(current => (current === next ? current : next)); }}
      style={[styles.track, md ? styles.md : styles.sm, { backgroundColor: c.fill }, style]}>
      {part ? <Animated.View pointerEvents="none" style={[styles.thumb, md ? null : styles.thumbSm, { width: part, backgroundColor: c.isDark ? c.high : c.surface },
        shadow(c.isDark), { transform: [{ translateX: Animated.multiply(slide, part) }] }]} /> : null}
      {options.map(option => {
        const on = option.value === value;
        return (
          <AppPressable key={option.value} haptics="selection" feedback={false} accessibilityRole={role} accessibilityLabel={option.label}
            accessibilityState={role === 'tab' ? { selected: on } : { checked: on }} hitSlop={md ? undefined : { top: 4, bottom: 4 }}
            onPress={() => { if (!on) onChange(option.value); }} style={[styles.part, md ? null : styles.partSm]}>
            <Text style={[font(on ? 'semibold' : 'medium'), md ? styles.label : styles.labelSm, { color: on ? c.ink : c.soft }]}
              numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{option.label}</Text>
          </AppPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: PAD, borderCurve: 'continuous' },
  md: { height: 44, borderRadius: RADIUS.control },
  sm: { height: 36, borderRadius: RADIUS.tile },
  thumb: { position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: RADIUS.control - PAD, borderCurve: 'continuous' },
  thumbSm: { borderRadius: RADIUS.tile - PAD },
  part: { flex: 1, flexBasis: 0, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  partSm: { flex: 0, flexBasis: 'auto', minWidth: 78 },
  label: { fontSize: 15, lineHeight: 20, textAlign: 'center' },
  labelSm: { fontSize: 13, lineHeight: 18, textAlign: 'center' }
});
