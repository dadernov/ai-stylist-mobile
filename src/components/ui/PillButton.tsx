import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LucideIcon } from 'lucide-react-native';
import { PaperName } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';
import { AppPressable } from '../AppPressable';
import { onPaper } from '../studio/paper';
import { useGround } from '../studio/PaperBackdrop';
import { font, glassEdge, glassFill } from '../studio/studio';

export type PillVariant = 'primary' | 'secondary' | 'glass';

/**
 * The colours of a pill. Primary: an ink pill with white text, a white pill with ink text on a dark paper (cobalt, cherry,
 * chocolate) or on black. Secondary: a 1.5 px outline in the text colour of its ground, transparent; `solid` fills it with
 * the page colour so it reads on any ground (the legacy Pill, which cannot know where it stands). Glass: over photos only.
 */
export function pillColors(variant: PillVariant, isDark: boolean, paper?: PaperName | null, solid = false): { fill: string; edge: string | null; ink: string } {
  if (variant === 'glass') return { fill: glassFill(isDark), edge: glassEdge(isDark), ink: isDark ? '#FFFFFF' : '#000000' };
  const ground = paper ? onPaper(paper) : null;
  const dark = ground ? ground.isDark : isDark;
  if (variant === 'primary') return dark ? { fill: '#FFFFFF', edge: null, ink: '#000000' } : { fill: '#000000', edge: null, ink: '#FFFFFF' };
  const ink = ground ? ground.ink : isDark ? '#FFFFFF' : '#000000';
  return { fill: solid && !ground ? (isDark ? '#000000' : '#FFFFFF') : 'transparent', edge: ink, ink };
}

/** The outline width of a secondary pill. */
export const PILL_EDGE = 1.5;

type PillButtonProps = {
  label: string;
  icon?: LucideIcon;
  /** primary (the one main action), secondary (outline), glass (only over photos). */
  variant?: PillVariant;
  /** The paper it stands on: the pill takes that paper's ink. Left out, the ground it stands on (useGround: the screen's
   *  paper, or the page inside sheets, dialogs and cards); null forces the page. */
  paper?: PaperName | null;
  onPress?: () => void;
  disabled?: boolean;
  /** Work under way: a spinner in the icon's place, presses ignored, announced as busy. */
  busy?: boolean;
  size?: 'md' | 'sm';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/** «Обложка» buttons: pills that say what happens. A long label wraps at a space or shrinks; it is never cut. */
export function PillButton({ label, icon: Icon, variant = 'primary', paper, onPress, disabled, busy, size = 'md', style, accessibilityLabel, accessibilityHint }: PillButtonProps) {
  const { isDark } = useTheme();
  const ground = useGround();
  const colors = pillColors(variant, isDark, paper !== undefined ? paper : ground.paper);
  const md = size === 'md';
  const iconSize = md ? 18 : 16;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }} disabled={disabled || busy} onPress={onPress}
      style={[styles.press, { opacity: disabled ? 0.4 : 1 }, style]}>
      <View style={[styles.pill, md ? styles.md : styles.sm, { backgroundColor: colors.fill }, colors.edge ? { borderWidth: variant === 'glass' ? StyleSheet.hairlineWidth * 2 : PILL_EDGE, borderColor: colors.edge } : null]}>
        {variant === 'glass' ? <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
        {variant === 'glass' ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.fill }]} /> : null}
        {busy ? <ActivityIndicator size="small" color={colors.ink} style={{ width: iconSize, height: iconSize, transform: [{ scale: 0.85 }] }} />
          : Icon ? <Icon size={iconSize} strokeWidth={1.8} color={colors.ink} /> : null}
        {/* Never cut: a label of several words wraps at a space, a single word shrinks to fit (on the phone). */}
        <Text style={[font('medium'), md ? styles.labelMd : styles.labelSm, { color: colors.ink }]} numberOfLines={label.includes(' ') ? 3 : 1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  press: { borderRadius: 999 },
  pill: { flexGrow: 1, borderRadius: 999, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  md: { minHeight: 50, paddingHorizontal: 20, paddingVertical: 12 },
  sm: { minHeight: 40, paddingHorizontal: 16, paddingVertical: 8 },
  labelMd: { fontSize: 16, lineHeight: 20, textAlign: 'center', flexShrink: 1 },
  labelSm: { fontSize: 14, lineHeight: 18, textAlign: 'center', flexShrink: 1 }
});
