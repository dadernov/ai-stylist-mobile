import { ReactNode, useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LucideIcon } from 'lucide-react-native';
import { RADII } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';
import { AppPressable } from '../AppPressable';
import { stageColors } from '../stage/tokens';
import { PILL_EDGE, pillColors } from '../ui/PillButton';
import { GroundProvider } from './PaperBackdrop';
import { font, glassEdge, glassFill, hairline, useReducedMotion } from './studio';
import { fitLines } from './studio';

/**
 * A slip that carries content: graphite in the show, white in the studio, with a hairline, squared. `blur` makes it a
 * translucent surface over a photo only. Its children stand on the stage's ground, not on any print. `radius` is
 * capped at the sheet's: nothing on the stage is a pill.
 */
export function Glass({ children, style, radius = RADII.sm, blur = false, intensity = 40 }: { children?: ReactNode; style?: StyleProp<ViewStyle>; radius?: number; blur?: boolean; intensity?: number }) {
  const { isDark } = useTheme();
  const r = Math.min(radius, RADII.sheet);
  return (
    <View style={[{ borderRadius: r, overflow: 'hidden', backgroundColor: blur ? 'transparent' : stageColors(isDark).surface }, style]}>
      {blur ? <BlurView intensity={intensity} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, borderWidth: StyleSheet.hairlineWidth * 2,
        borderColor: blur ? glassEdge(isDark) : hairline(isDark), backgroundColor: blur ? glassFill(isDark) : 'transparent' }]} />
      <GroundProvider paper={null}>{children}</GroundProvider>
    </View>
  );
}

type PillProps = { title?: string; icon?: LucideIcon; onPress?: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>;
  variant?: 'primary' | 'glass'; size?: 'md' | 'sm' | 'icon'; accessibilityLabel?: string; iconColor?: string;
  /** Fills the icon with its own colour, e.g. a saved heart. */ iconFill?: boolean;
  accessibilityState?: { selected?: boolean; disabled?: boolean; busy?: boolean };
  /** Work in progress: a spinner takes the icon slot and presses are ignored, without dimming the button. */ loading?: boolean;
  /** Announced as busy to screen readers (implied by `loading`). */ busy?: boolean;
  /** A light tap on press (on by default). */ haptics?: boolean };

/**
 * The buttons older screens use, squared like StageButton. primary: off-white in the show, black in the studio; the
 * default (named glass in «Студия») is the secondary: a 1 px outline in the ink, filled with the sheet's surface so it
 * reads over a photo. An icon-only one is a 44 px square. New code uses StageButton / StageIconButton.
 */
export function Pill({ title, icon: Icon, onPress, disabled, style, variant = 'glass', size = 'md', accessibilityLabel, iconColor, iconFill, accessibilityState, loading, busy, haptics = true }: PillProps) {
  const { isDark } = useTheme();
  const height = size === 'md' ? 50 : size === 'sm' ? 38 : 44;
  const primary = variant === 'primary';
  const colors = pillColors(primary ? 'primary' : 'secondary', isDark, null, true);
  // A heart (any filled icon) pops the moment it fills.
  const reduced = useReducedMotion();
  const pop = useRef(new Animated.Value(1)).current;
  const wasFilled = useRef(iconFill);
  useEffect(() => {
    if (iconFill && !wasFilled.current && !reduced) {
      pop.setValue(0.7);
      Animated.spring(pop, { toValue: 1, damping: 7, stiffness: 320, mass: 0.6, useNativeDriver: true }).start();
    }
    wasFilled.current = iconFill;
  }, [iconFill, reduced, pop]);
  const ink = colors.ink;
  const iconSize = size === 'md' ? 19 : 17;
  return (
    <AppPressable haptics={haptics} accessibilityRole="button" accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ ...accessibilityState, disabled: Boolean(disabled || loading || accessibilityState?.disabled), busy: Boolean(loading || busy || accessibilityState?.busy) }}
      disabled={disabled || loading} onPress={onPress}
      style={[{ borderRadius: RADII.sm, opacity: disabled ? 0.4 : 1 }, style]}>
      {/* A titled button fills a row that stretches it (pairs stay one height); an icon stays a square. */}
      <View style={{ flexGrow: title ? 1 : 0, minHeight: height, minWidth: height, borderRadius: RADII.sm, overflow: 'hidden', backgroundColor: colors.fill,
        borderWidth: colors.edge ? PILL_EDGE : 0, borderColor: colors.edge || undefined,
        paddingHorizontal: size === 'icon' || !title ? 0 : size === 'sm' ? 14 : 16, paddingVertical: title ? 6 : 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        {loading ? <View style={{ width: iconSize, height: iconSize, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={iconColor || ink} style={{ transform: [{ scale: size === 'md' ? 0.9 : 0.8 }] }} />
        </View> : Icon ? <Animated.View style={{ transform: [{ scale: pop }] }}><Icon size={iconSize} strokeWidth={1.6} color={iconColor || ink} fill={iconFill ? iconColor || ink : 'none'} /></Animated.View> : null}
        {/* Never cut: a label of several words wraps at a space, a single word shrinks to fit (on the phone). */}
        {title ? <Text style={[font('medium'), { color: ink, fontSize: size === 'sm' ? 14 : 16, lineHeight: size === 'sm' ? 18 : 20, flexShrink: 1, textAlign: 'center' }]}
          {...fitLines(title, 3)}>{title}</Text> : null}
      </View>
    </AppPressable>
  );
}

/** The fill of a primary button: off-white in the show, black in the studio. */
export function PrimarySurface({ children, dark }: { children: ReactNode; dark: boolean }) {
  return <View style={{ borderRadius: RADII.sm, overflow: 'hidden', backgroundColor: stageColors(dark).primaryFill }}>{children}</View>;
}

/** A choice among several: a squared label, outlined; chosen, filled with the ink. */
export function ChoicePill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { isDark } = useTheme();
  const c = stageColors(isDark);
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={{ borderRadius: RADII.sm }}>
      <View style={[styles.choice, active ? { backgroundColor: c.ink, borderColor: c.ink } : { backgroundColor: 'transparent', borderColor: c.edge }]}>
        <Text style={[font('medium'), styles.choiceLabel, { color: active ? c.ground : c.ink }]} numberOfLines={1}>{label}</Text>
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  choice: { height: 36, paddingHorizontal: 14, borderRadius: RADII.sm, borderWidth: 1, justifyContent: 'center' },
  choiceLabel: { fontSize: 14, lineHeight: 18 }
});
