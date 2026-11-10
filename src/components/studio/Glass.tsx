import { ReactNode, useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LucideIcon } from 'lucide-react-native';
import { useTheme } from '../../constants/ThemeContext';
import { AppPressable } from '../AppPressable';
import { PILL_EDGE, pillColors } from '../ui/PillButton';
import { GroundProvider } from './PaperBackdrop';
import { font, glassEdge, glassFill, hairline, INK, useReducedMotion } from './studio';

/**
 * A surface that carries content: white with a hairline (raised black in the dark theme), the chrome of «Обложка».
 * `blur` makes it frosted glass, for a surface over a photo only (never on content cards). Its children stand on the
 * page, not on any paper around it.
 */
export function Glass({ children, style, radius = 999, blur = false, intensity = 40 }: { children?: ReactNode; style?: StyleProp<ViewStyle>; radius?: number; blur?: boolean; intensity?: number }) {
  const { isDark } = useTheme();
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: blur ? 'transparent' : isDark ? '#161616' : '#FFFFFF' }, style]}>
      {blur ? <BlurView intensity={intensity} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1,
        borderColor: blur ? glassEdge(isDark) : hairline(isDark), backgroundColor: blur ? glassFill(isDark) : 'transparent' }]} />
      <GroundProvider paper={null}>{children}</GroundProvider>
    </View>
  );
}

type PillProps = { title?: string; icon?: LucideIcon; onPress?: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>;
  variant?: 'primary' | 'glass'; size?: 'md' | 'sm' | 'icon'; accessibilityLabel?: string; iconColor?: string;
  /** Fills the icon with its own colour, e.g. a saved heart. */ iconFill?: boolean;
  accessibilityState?: { selected?: boolean; disabled?: boolean; busy?: boolean };
  /** Work in progress: a spinner takes the icon slot and presses are ignored, without dimming the pill. */ loading?: boolean;
  /** Announced as busy to screen readers (implied by `loading`). */ busy?: boolean;
  /** A light tap on press (on by default). */ haptics?: boolean };

/**
 * The buttons the screens already use. primary: the ink pill of the one main action (white on black). The default
 * (named glass in «Студия») is now the secondary pill: a 1.5 px outline in the text colour, filled with the page colour so
 * it reads over any paper or photo. New code uses PillButton, which also knows the paper it stands on.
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
      style={[{ borderRadius: 999, opacity: disabled ? 0.4 : 1 }, style]}>
      {/* A titled pill fills a row that stretches it (pairs stay one height); an icon stays a circle. */}
      <View style={{ flexGrow: title ? 1 : 0, minHeight: height, minWidth: height, borderRadius: 999, overflow: 'hidden', backgroundColor: colors.fill,
        borderWidth: colors.edge ? PILL_EDGE : 0, borderColor: colors.edge || undefined,
        paddingHorizontal: size === 'icon' || !title ? 0 : size === 'sm' ? 14 : 16, paddingVertical: title ? 6 : 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        {loading ? <View style={{ width: iconSize, height: iconSize, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={iconColor || ink} style={{ transform: [{ scale: size === 'md' ? 0.9 : 0.8 }] }} />
        </View> : Icon ? <Animated.View style={{ transform: [{ scale: pop }] }}><Icon size={iconSize} strokeWidth={1.8} color={iconColor || ink} fill={iconFill ? iconColor || ink : 'none'} /></Animated.View> : null}
        {/* Never cut: a label of several words wraps at a space, a single word shrinks to fit (on the phone). */}
        {title ? <Text style={[font('medium'), { color: ink, fontSize: size === 'sm' ? 14 : 16, lineHeight: size === 'sm' ? 18 : 20, flexShrink: 1, textAlign: 'center' }]}
          numberOfLines={title.includes(' ') ? 3 : 1} adjustsFontSizeToFit minimumFontScale={0.8}>{title}</Text> : null}
      </View>
    </AppPressable>
  );
}

/** The ink fill of a primary pill (white on black). */
export function PrimarySurface({ children, dark }: { children: ReactNode; dark: boolean }) {
  return <View style={{ borderRadius: 999, overflow: 'hidden', backgroundColor: dark ? '#FFFFFF' : INK }}>{children}</View>;
}

/** A choice among several: an ink pill when chosen, an outlined page-coloured pill otherwise. */
export function ChoicePill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { isDark } = useTheme();
  const page = isDark ? '#000000' : '#FFFFFF';
  const ink = isDark ? '#FFFFFF' : INK;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={{ borderRadius: 999 }}>
      <View style={[styles.choice, active ? { backgroundColor: ink, borderColor: ink } : { backgroundColor: page, borderColor: isDark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.22)' }]}>
        <Text style={[font('medium'), styles.choiceLabel, { color: active ? page : ink }]} numberOfLines={1}>{label}</Text>
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  choice: { height: 36, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, justifyContent: 'center' },
  choiceLabel: { fontSize: 14, lineHeight: 18 }
});
