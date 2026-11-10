import { ReactNode } from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { AppPressable } from '../AppPressable';
import { stageColors, useStageColors } from '../stage/tokens';

export type SquareButtonProps = {
  icon?: LucideIcon;
  /** Read out: what it does. */
  label: string;
  onPress?: () => void;
  /** Its side: 52 beside a StageButton (default), 44 in a tool column, 40 in a tight row; never under 44 to touch. */
  size?: number;
  /** On (a saved look's heart): the icon filled. */
  selected?: boolean;
  busy?: boolean;
  disabled?: boolean;
  /** A destructive action: a small tally dot in its corner (red is light, never the icon). */
  danger?: boolean;
  /** The one main action of a row of tools: filled like the primary StageButton. */
  primary?: boolean;
  light?: 'show' | 'studio';
  /** Drawn instead of the icon (a heart that pops). */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * A squared icon button of the stage: a 1 px edge, radius 2, the icon in the ink. The same height as the StageButton
 * beside it, or a little smaller in a column of tools; always 44 pt to touch.
 */
export function SquareButton({ icon: Icon, label, onPress, size = 52, selected, busy, disabled, danger, primary, light, children, style }: SquareButtonProps) {
  const theme = useStageColors();
  const c = light ? stageColors(light === 'show') : theme;
  const slop = Math.max(0, Math.ceil((44 - size) / 2));
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled || busy), selected, busy: Boolean(busy) }}
      disabled={disabled || busy} onPress={onPress} hitSlop={slop} style={[styles.press, { opacity: disabled ? 0.38 : 1 }, style]}>
      <View style={[styles.face, { width: size, height: size, borderColor: primary ? c.primaryFill : c.edge, backgroundColor: primary ? c.primaryFill : 'transparent' }]}>
        {busy ? <ActivityIndicator size="small" color={primary ? c.primaryInk : c.ink} style={{ transform: [{ scale: 0.8 }] }} />
          : children ?? (Icon ? <Icon size={size >= 48 ? 20 : 18} strokeWidth={1.6} color={primary ? c.primaryInk : c.ink} fill={selected ? c.ink : 'none'} /> : null)}
        {danger ? <View style={[styles.tally, { backgroundColor: c.tally }]} /> : null}
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  press: { borderRadius: 2 },
  face: { borderWidth: 1, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  tally: { position: 'absolute', top: 5, right: 5, width: 4, height: 4, borderRadius: 2 }
});
