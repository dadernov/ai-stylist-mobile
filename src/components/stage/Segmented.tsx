import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { AppPressable } from '../AppPressable';
import { font } from '../studio/studio';
import { stageColors, useStageColors } from './tokens';

export type SegmentedOption = { key: string; label: string };

export type SegmentedProps = {
  options: SegmentedOption[];
  value: string;
  onChange: (key: string) => void;
  /** Force a light: by default the theme's. */
  light?: 'show' | 'studio';
  style?: StyleProp<ViewStyle>;
};

/**
 * A plain two- or three-way switch: a squared 1 px outline, the segments side by side, the chosen one filled like the
 * primary button. 42 pt high, Golos 15, each label on one line (it shrinks a little rather than wrap or cut).
 */
export function Segmented({ options, value, onChange, light, style }: SegmentedProps) {
  const theme = useStageColors();
  const c = light ? stageColors(light === 'show') : theme;
  return (
    <View accessibilityRole="tablist" style={[styles.track, { borderColor: c.edge }, style]}>
      {options.map(option => {
        const on = option.key === value;
        return (
          <AppPressable key={option.key} haptics="selection" feedback={false} accessibilityRole="tab" accessibilityState={{ selected: on }}
            accessibilityLabel={option.label} onPress={() => { if (!on) onChange(option.key); }}
            style={[styles.segment, on ? { backgroundColor: c.primaryFill } : null]}>
            <Text style={[font(on ? 'semibold' : 'medium'), styles.label, { color: on ? c.primaryInk : c.ink }]}
              numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{option.label}</Text>
          </AppPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', height: 42, borderWidth: 1, borderRadius: 2, padding: 2, gap: 2 },
  segment: { flex: 1, flexBasis: 0, minWidth: 0, borderRadius: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  label: { fontSize: 15, lineHeight: 20, textAlign: 'center' }
});
