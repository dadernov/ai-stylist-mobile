import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Heart, LucideIcon, X } from 'lucide-react-native';
import { useT } from '../constants/i18n';
import { useTheme } from '../constants/ThemeContext';
import { PAPERS, PaperName } from '../constants/theme';
import { WardrobeItem } from '../data/mock';
import { LookVoteKind } from '../domain/lookTaste';
import { GeneratedLook } from '../types/looks';
import { AppPressable } from './AppPressable';
import { useSaveLook } from './SaveLook';
import { useGround } from './studio/PaperBackdrop';
import { font, useReducedMotion } from './studio/studio';
import { PILL_EDGE } from './ui/PillButton';

/**
 * A word about a look for the ideas' order. The thumbs are gone: the heart that saves a look says 'like', ✕ puts it aside
 * («не сейчас»); dislikes given before still count (domain/lookTaste). null takes the word back.
 */
export type VoteHandler = (selection: WardrobeItem[], vote: LookVoteKind | null) => void;

const NATIVE = Platform.OS !== 'web';
/** The row's buttons are as tall as the PillButton beside them. */
const ROUND = 50;

/**
 * A round outline button in the ink of what it stands on (a paper's own ink over a paper, the theme's on a sheet): ✕,
 * the heart, the weather. With `text` it grows into a pill; `children` stand in for the icon.
 */
export function RoundButton({ icon: Icon, label, text, onPress, size = ROUND, selected, busy, style, children }: {
  icon?: LucideIcon; label: string; text?: string; onPress: () => void; size?: number; selected?: boolean; busy?: boolean;
  style?: StyleProp<ViewStyle>; children?: ReactNode;
}) {
  const { ink } = useGround();
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ selected, busy: Boolean(busy) }} disabled={busy} onPress={onPress}
      hitSlop={size < 44 ? (44 - size) / 2 : undefined} style={[styles.press, style]}>
      <View style={[styles.round, { minWidth: size, height: size, borderColor: ink, paddingHorizontal: text ? 14 : 0 }]}>
        {children ?? (Icon ? <Icon size={size >= ROUND ? 20 : 18} strokeWidth={1.7} color={ink} /> : null)}
        {text ? <Text style={[font('medium'), styles.roundText, { color: ink }]} numberOfLines={1}>{text}</Text> : null}
      </View>
    </AppPressable>
  );
}

// The dots that fly from a heart the moment it saves.
const DOTS = [0, 1, 2, 3, 4, 5].map(n => (n / 6) * Math.PI * 2 - Math.PI / 2);
const DOT_REACH = 34;

/**
 * The heart: one tap keeps the look (and counts as a like), the next lets it go. On a save it pops 1 → 1.25 → 1 with a
 * few dots of the look's paper, along with the save's success haptic (never on the web); with reduced motion it only
 * scales. `paper` is the look's own paper.
 */
function LookHeart({ look, paper, onAdded, onFailed }: { look: GeneratedLook; paper?: PaperName | null; onAdded?: () => void; onFailed: (failed: boolean) => void }) {
  const t = useT();
  const ground = useGround();
  const reduced = useReducedMotion();
  const pop = useRef(new Animated.Value(1)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const celebrate = () => {
    pop.setValue(1);
    burst.setValue(0);
    Animated.sequence([
      Animated.timing(pop, { toValue: 1.25, duration: 130, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      reduced ? Animated.timing(pop, { toValue: 1, duration: 170, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE })
        : Animated.spring(pop, { toValue: 1, damping: 9, stiffness: 240, mass: 0.7, useNativeDriver: NATIVE })
    ]).start();
    if (!reduced) Animated.timing(burst, { toValue: 1, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  };
  const { saved, busy, failed, toggle } = useSaveLook(look, { onAdded: () => { celebrate(); onAdded?.(); } });
  useEffect(() => { onFailed(failed); }, [failed]);
  // Over the look's own paper its colour would not show: there the dots take the paper's deeper tone.
  const dot = paper ? (ground.paper === paper ? PAPERS[paper].shade : PAPERS[paper].hex) : PAPERS.peony.hex;
  return (
    <RoundButton label={saved ? t('В избранном') : t('Сохранить в избранное')} selected={saved} busy={busy} onPress={() => { void toggle(); }}>
      {DOTS.map(angle => (
        <Animated.View key={angle} pointerEvents="none" style={[styles.dot, {
          backgroundColor: dot,
          opacity: burst.interpolate({ inputRange: [0, 0.12, 0.7, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * DOT_REACH] }) },
            { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * DOT_REACH] }) },
            { scale: burst.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1, 0.5] }) }
          ]
        }]} />
      ))}
      {/* The heart pops; the circle under the finger stays. */}
      <Animated.View pointerEvents="none" style={{ transform: [{ scale: pop }] }}>
        <Heart size={20} strokeWidth={1.7} color={ground.ink} fill={saved ? ground.ink : 'none'} />
      </Animated.View>
    </RoundButton>
  );
}

/**
 * The row under a look: its main action (the caller's «Примерить», given as children), the heart and ✕. A save that
 * failed is said under the row: a toast can't show over a sheet on iOS.
 */
export function LookActionRow({ look, paper, onAdded, skipLabel, onSkip, children }: {
  look: GeneratedLook; paper?: PaperName | null; onAdded?: () => void; skipLabel: string; onSkip: () => void; children: ReactNode;
}) {
  const t = useT();
  const { colors } = useTheme();
  const ground = useGround();
  const [failed, setFailed] = useState(false);
  return (
    <View style={styles.rowWrap}>
      <View style={styles.row}>
        <View style={styles.main}>{children}</View>
        <LookHeart look={look} paper={paper} onAdded={onAdded} onFailed={setFailed} />
        <RoundButton icon={X} label={skipLabel} onPress={onSkip} />
      </View>
      {/* On a paper the danger red could vanish: the paper's ink says it there. */}
      {failed ? <Text accessibilityRole="alert" style={[font('regular'), styles.error, { color: ground.paper ? ground.ink : colors.danger }]}>
        {t('Не удалось сохранить образ. Проверь интернет и место на устройстве.')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  press: { borderRadius: 999 },
  round: { borderRadius: 999, borderWidth: PILL_EDGE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  roundText: { fontSize: 15, lineHeight: 19 },
  dot: { position: 'absolute', width: 6, height: 6, borderRadius: 3, left: '50%', top: '50%', marginLeft: -3, marginTop: -3 },
  rowWrap: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  main: { flex: 1, minWidth: 0 },
  error: { fontSize: 13, lineHeight: 18 }
});
