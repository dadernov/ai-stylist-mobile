import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { RADIUS, TYPE } from '../../constants/theme';
import { AppPressable } from '../AppPressable';
import { usePalette } from './palette';
import { fitLines, font } from './text';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  /** primary: the screen's one main action; secondary: a quiet fill; link: words alone, a way somewhere («Все вещи»). */
  variant?: 'primary' | 'secondary' | 'link';
  icon?: LucideIcon;
  /** The icon filled in the accent: a kept look's heart. */
  marked?: boolean;
  /** md 52 high (default), sm 40. */
  size?: 'md' | 'sm';
  /** Work under way: a spinner beside the label, presses ignored, announced as busy. */
  busy?: boolean;
  disabled?: boolean;
  /** The colours of one theme whatever the app's: over a photograph, on an always dark screen. */
  tone?: 'dark' | 'light';
  /** Over a photograph: the secondary's fill is a veil that keeps its label readable. */
  onPhoto?: boolean;
  /** A destructive action: the label in the accent. */
  danger?: boolean;
  /** Tighter sides: two buttons sharing a row on a narrow phone keep their labels on one line. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/** The app's button. The label says what happens; a long one wraps at a space or shrinks to its line, never cut. */
export function Button({ label, onPress, variant = 'primary', icon: Icon, marked, size = 'md', busy, disabled, tone, onPhoto, danger, compact, style, accessibilityLabel, accessibilityHint }: ButtonProps) {
  const c = usePalette(tone);
  const md = size === 'md';
  const off = Boolean(disabled || busy);
  const press = { accessibilityRole: 'button' as const, accessibilityLabel: accessibilityLabel || label, accessibilityHint,
    accessibilityState: { disabled: off, busy: Boolean(busy) }, disabled: off, onPress };
  if (variant === 'link') {
    return (
      <AppPressable haptics="selection" {...press} hitSlop={12} style={[disabled ? styles.off : null, style]}>
        {Icon ? <View style={styles.linkRow}>
          <Icon size={17} strokeWidth={1.75} color={danger ? c.accent : c.ink} />
          <Text style={[font('medium'), styles.link, { color: danger ? c.accent : c.ink }]} numberOfLines={1}>{label}</Text>
        </View> : <Text style={[font('medium'), styles.link, { color: danger ? c.accent : c.ink }]} numberOfLines={1}>{label}</Text>}
      </AppPressable>
    );
  }
  const primary = variant === 'primary';
  const ink = primary ? c.onPrimary : danger ? c.accent : c.ink;
  return (
    <AppPressable haptics="selection" {...press} hitSlop={md ? undefined : { top: 2, bottom: 2 }} style={[styles.press, disabled ? styles.off : null, style]}>
      <View style={[styles.face, md ? styles.md : styles.sm, compact ? styles.compact : null,
        { backgroundColor: primary ? c.primary : onPhoto ? c.veil : c.fill }]}>
        {busy ? <ActivityIndicator size="small" color={ink} /> : Icon ? <Icon size={md ? 19 : 17} strokeWidth={1.75} color={marked ? c.accent : ink} fill={marked ? c.accent : 'none'} /> : null}
        <Text style={[md ? TYPE.control : styles.labelSm, styles.label, { color: ink }]} {...fitLines(label, 2)}>{label}</Text>
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  press: { borderRadius: RADIUS.control },
  off: { opacity: 0.4 },
  // Grows with the row it is stretched by, so a pair of buttons stays one height.
  face: { flexGrow: 1, borderRadius: RADIUS.control, borderCurve: 'continuous', overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  md: { minHeight: 52, paddingHorizontal: 18, paddingVertical: 12 },
  sm: { minHeight: 40, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.tile },
  compact: { paddingHorizontal: 10 },
  label: { flexShrink: 1, textAlign: 'center' },
  labelSm: { ...TYPE.body, ...font('semibold'), lineHeight: 20 },
  link: { fontSize: TYPE.body.fontSize, lineHeight: 20 }
});
