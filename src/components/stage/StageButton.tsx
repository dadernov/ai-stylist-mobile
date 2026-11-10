import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { AppPressable } from '../AppPressable';
import { fitLines, font } from '../studio/studio';
import { stageColors, useStageColors } from './tokens';

export type StageButtonVariant = 'primary' | 'secondary' | 'link';

export type StageButtonProps = {
  label: string;
  onPress?: () => void;
  /**
   * primary: the one main action (off-white with black text in the show, black with off-white text in the studio);
   * secondary: a 1 px hairline outline; link: quiet text, for a way somewhere («Все вещи», «Сменить»).
   */
  variant?: StageButtonVariant;
  icon?: LucideIcon;
  /** md 52 high (default), sm 40. */
  size?: 'md' | 'sm';
  /** Work under way: a spinner beside the label, presses ignored, announced as busy. */
  busy?: boolean;
  disabled?: boolean;
  /** Force a light (a screen that is always the show, e.g. the try-on result): by default the theme's. */
  light?: 'show' | 'studio';
  /** A destructive action («Удалить»): a tally dot before the label (red is light, never the text). */
  danger?: boolean;
  /** Tighter padding and a 14 pt label: two buttons sharing a row on a narrow phone keep their labels on one line. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/**
 * The stage's buttons: squared (radius 2), Golos 600, the label says what happens. A long label wraps at a space or a
 * single word shrinks to its line (fitLines); it is never cut. One primary a screen.
 */
export function StageButton({ label, onPress, variant = 'primary', icon: Icon, size = 'md', busy, disabled, light, danger, compact, style, accessibilityLabel, accessibilityHint }: StageButtonProps) {
  const theme = useStageColors();
  const c = light ? stageColors(light === 'show') : theme;
  const md = size === 'md';
  if (variant === 'link') {
    return (
      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress} hitSlop={12} style={[{ opacity: disabled ? 0.4 : 1 }, style]}>
        <Text style={[font('medium'), styles.link, { color: c.soft }]} numberOfLines={1}>{label}</Text>
      </AppPressable>
    );
  }
  const primary = variant === 'primary';
  const ink = primary ? c.primaryInk : c.ink;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }} disabled={disabled || busy} onPress={onPress}
      style={[styles.press, { opacity: disabled ? 0.4 : 1 }, style]}>
      <View style={[styles.face, md ? styles.md : styles.sm, compact ? styles.compact : null,
        primary ? { backgroundColor: c.primaryFill } : { borderWidth: 1, borderColor: c.edge }]}>
        {danger ? <View style={[styles.tally, { backgroundColor: c.tally }]} /> : null}
        {busy ? <ActivityIndicator size="small" color={ink} style={{ transform: [{ scale: 0.8 }] }} />
          : Icon ? <Icon size={md ? 18 : 16} strokeWidth={1.6} color={ink} /> : null}
        <Text style={[font('semibold'), md ? styles.labelMd : styles.labelSm, compact && md ? styles.labelCompact : null, { color: ink }]} {...fitLines(label, 2)}>{label}</Text>
      </View>
    </AppPressable>
  );
}

/**
 * A round icon button (＋, ✕, share): a 1 px ring in the ink, or filled as a primary. 36 pt drawn, 44 pt to touch.
 * Always has a label for screen readers.
 */
export function StageIconButton({ icon: Icon, label, onPress, disabled, primary = false, size = 36, light, style }: {
  icon: LucideIcon; label: string; onPress?: () => void; disabled?: boolean; primary?: boolean; size?: number; light?: 'show' | 'studio'; style?: StyleProp<ViewStyle>;
}) {
  const theme = useStageColors();
  const c = light ? stageColors(light === 'show') : theme;
  const slop = Math.max(0, Math.ceil((44 - size) / 2));
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled} onPress={onPress} hitSlop={slop}
      style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 },
        primary ? { backgroundColor: c.primaryFill } : { borderWidth: 1, borderColor: c.edge }, style]}>
      <Icon size={Math.round(size * 0.5)} strokeWidth={1.5} color={primary ? c.primaryInk : c.ink} />
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  press: { borderRadius: 2 },
  face: { flexGrow: 1, borderRadius: 2, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  md: { minHeight: 52, paddingHorizontal: 14, paddingVertical: 12 },
  sm: { minHeight: 40, paddingHorizontal: 14, paddingVertical: 8 },
  compact: { paddingHorizontal: 8 },
  labelMd: { fontSize: 15, lineHeight: 20, textAlign: 'center', flexShrink: 1, letterSpacing: -0.1 },
  labelSm: { fontSize: 14, lineHeight: 18, textAlign: 'center', flexShrink: 1 },
  labelCompact: { fontSize: 14, lineHeight: 18 },
  link: { fontSize: 14, lineHeight: 18 },
  tally: { width: 6, height: 6, borderRadius: 3 }
});
