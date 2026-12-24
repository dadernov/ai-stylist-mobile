import { ReactNode } from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { RADIUS } from '../../constants/theme';
import { AppPressable } from '../AppPressable';
import { usePalette } from './palette';

export type IconButtonProps = {
  icon?: LucideIcon;
  /** Read out: what it does. */
  label: string;
  onPress?: () => void;
  /** Its side: 40 in a title row or a sheet's header (default), 52 beside a Button. Never under 44 to touch. */
  size?: number;
  /** On (a saved look's heart): the icon filled with the accent. */
  selected?: boolean;
  busy?: boolean;
  disabled?: boolean;
  /** A destructive action: the icon in the accent. */
  danger?: boolean;
  /** The main action of a row of tools: filled like the primary Button. */
  primary?: boolean;
  tone?: 'dark' | 'light';
  /** Over a photograph: a veil instead of the quiet fill. */
  onPhoto?: boolean;
  /** Drawn instead of the icon (a heart that pops). */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** A button that is only an icon: ＋, ✕, share, heart, filter. Anything less obvious takes a Button with words. */
export function IconButton({ icon: Icon, label, onPress, size = 40, selected, busy, disabled, danger, primary, tone, onPhoto, children, style }: IconButtonProps) {
  const c = usePalette(tone);
  const ink = primary ? c.onPrimary : selected || danger ? c.accent : c.ink;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled || busy), selected, busy: Boolean(busy) }}
      disabled={disabled || busy} onPress={onPress} hitSlop={Math.max(0, Math.ceil((44 - size) / 2))} style={[disabled ? styles.off : null, style]}>
      <View style={[styles.face, { width: size, height: size, borderRadius: size >= 48 ? RADIUS.control : RADIUS.tile,
        backgroundColor: primary ? c.primary : onPhoto ? c.veil : c.fill }]}>
        {busy ? <ActivityIndicator size="small" color={ink} />
          : children ?? (Icon ? <Icon size={size >= 48 ? 21 : 19} strokeWidth={1.75} color={ink} fill={selected ? ink : 'none'} /> : null)}
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  off: { opacity: 0.4 },
  face: { borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' }
});
