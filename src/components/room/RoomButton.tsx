import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { ROOM } from '../../constants/theme';
import { AppPressable } from '../AppPressable';
import { fitLines, font } from '../studio/studio';
import { roomColors, useRoomColors } from './tokens';

export type RoomButtonVariant = 'primary' | 'secondary' | 'link';

export type RoomButtonProps = {
  label: string;
  onPress?: () => void;
  /**
   * primary: the one main action (velvet with ivory text by day, ivory with espresso text in the evening);
   * secondary: a 1 px outline in the ink; link: underlined text, for a quiet way somewhere («Все вещи, 48»).
   */
  variant?: RoomButtonVariant;
  icon?: LucideIcon;
  /** md 50 high (default), sm 40. */
  size?: 'md' | 'sm';
  /** Work under way: a spinner beside the label, presses ignored, announced as busy. */
  busy?: boolean;
  disabled?: boolean;
  /** Force the light it stands in (on the curtain: 'evening'); by default the theme's. */
  light?: 'day' | 'evening';
  /** The danger colour for the label and outline (a secondary «Удалить»). */
  danger?: boolean;
  /** Tighter padding and a 15 pt label: two buttons sharing a row on a narrow phone keep their labels on one line. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/**
 * The room's buttons: squared (radius 3), Golos 500, the label says what happens. A long label wraps at a space or a
 * single word shrinks to its line (fitLines); it is never cut. One primary a screen.
 */
export function RoomButton({ label, onPress, variant = 'primary', icon: Icon, size = 'md', busy, disabled, light, danger, compact, style, accessibilityLabel, accessibilityHint }: RoomButtonProps) {
  const theme = useRoomColors();
  const c = light ? roomColors(light === 'evening') : theme;
  const md = size === 'md';
  const dangerInk = c.evening ? '#E58A7C' : '#9E2A22';
  const ink = variant === 'primary' ? c.primaryInk : danger ? dangerInk : c.ink;
  if (variant === 'link') {
    return (
      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress} hitSlop={10} style={[{ opacity: disabled ? 0.4 : 1 }, style]}>
        <Text style={[font('regular'), styles.link, { color: c.ink, borderBottomColor: c.edge }]} numberOfLines={1}>{label}</Text>
      </AppPressable>
    );
  }
  const primary = variant === 'primary';
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }} disabled={disabled || busy} onPress={onPress}
      style={[styles.press, primary ? [c.evening ? styles.ivoryShadow : styles.velvetShadow, { backgroundColor: c.primaryFill }] : null, { opacity: disabled ? 0.4 : 1 }, style]}>
      <View style={[styles.face, md ? styles.md : styles.sm, compact ? styles.compact : null,
        primary ? { backgroundColor: c.primaryFill } : { borderWidth: 1, borderColor: danger ? dangerInk : c.edge }]}>
        {primary && !c.evening ? <View pointerEvents="none" style={styles.sheen} /> : null}
        {busy ? <ActivityIndicator size="small" color={ink} style={{ transform: [{ scale: 0.8 }] }} />
          : Icon ? <Icon size={md ? 18 : 16} strokeWidth={1.6} color={ink} /> : null}
        <Text style={[font('medium'), md ? styles.labelMd : styles.labelSm, compact && md ? styles.labelCompact : null, { color: ink }]} {...fitLines(label, 2)}>{label}</Text>
      </View>
    </AppPressable>
  );
}

/**
 * A squared icon button (✕, ↻, a camera): a 1 px outline in the ink, or filled as a primary. Always has a label for
 * screen readers.
 */
export function RoomIconButton({ icon: Icon, label, onPress, disabled, primary = false, size = 40, style }: {
  icon: LucideIcon; label: string; onPress?: () => void; disabled?: boolean; primary?: boolean; size?: number; style?: StyleProp<ViewStyle>;
}) {
  const c = useRoomColors();
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled} onPress={onPress} hitSlop={6}
      style={[{ width: size, height: size, borderRadius: 3, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 },
        primary ? { backgroundColor: c.primaryFill } : { borderWidth: 1, borderColor: c.edge }, style]}>
      <Icon size={Math.round(size * 0.46)} strokeWidth={1.5} color={primary ? c.primaryInk : c.ink} />
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  press: { borderRadius: 3 },
  face: { flexGrow: 1, borderRadius: 3, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  md: { minHeight: 50, paddingHorizontal: 14, paddingVertical: 12 },
  sm: { minHeight: 40, paddingHorizontal: 14, paddingVertical: 8 },
  compact: { paddingHorizontal: 8 },
  // Velvet catches the light along its top edge.
  sheen: { position: 'absolute', left: 0, right: 0, top: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.14)' },
  velvetShadow: { shadowColor: ROOM.velvetFold, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  ivoryShadow: { shadowColor: '#000000', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  labelMd: { fontSize: 16, lineHeight: 20, textAlign: 'center', flexShrink: 1, letterSpacing: 0.1 },
  labelSm: { fontSize: 14, lineHeight: 18, textAlign: 'center', flexShrink: 1 },
  labelCompact: { fontSize: 15, lineHeight: 19, letterSpacing: 0 },
  link: { fontSize: 14, lineHeight: 19, borderBottomWidth: 1, paddingBottom: 1 }
});
