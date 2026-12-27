import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, Heart } from 'lucide-react-native';
import { useT } from '../constants/i18n';
import { WardrobeItem } from '../data/mock';
import { LookVoteKind } from '../domain/lookTaste';
import { GeneratedLook } from '../types/looks';
import { useSaveLook } from './SaveLook';
import { IconButton } from './kit/IconButton';
import { Button } from './kit/Button';
import { usePalette } from './kit/palette';
import { font } from './kit/text';
import { useReducedMotion } from './kit/motion';
import { SupportLink } from './beta/SupportLink';

/**
 * A word about a look for the ideas' order. The thumbs are gone: the heart that saves a look says 'like', «Не предлагать»
 * puts it aside for good; dislikes given before still count (domain/lookTaste). null takes the word back.
 */
export type VoteHandler = (selection: WardrobeItem[], vote: LookVoteKind | null) => void;

const NATIVE = Platform.OS !== 'web';
// The sparks that fly from a heart the moment it saves: the accent's.
const SPARKS = [0, 1, 2, 3, 4, 5].map(n => (n / 6) * Math.PI * 2 - Math.PI / 2);
const SPARK_REACH = 30;

/**
 * The heart: one tap keeps the look (and counts as a like), the next lets it go. On a save it pops 1 → 1.25 → 1 with a
 * few sparks of light, along with the save's success haptic; with reduced motion it only scales.
 */
function LookHeart({ look, size, onAdded, onFailed }: { look: GeneratedLook; size: number; onAdded?: () => void; onFailed: (failed: boolean) => void }) {
  const t = useT();
  const c = usePalette();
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
    if (!reduced) Animated.timing(burst, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  };
  const { saved, busy, failed, toggle } = useSaveLook(look, { onAdded: () => { celebrate(); onAdded?.(); } });
  useEffect(() => { onFailed(failed); }, [failed]);
  return (
    <IconButton size={size} label={saved ? t('В избранном') : t('В избранное')} selected={saved} busy={busy} onPress={() => { void toggle(); }}>
      {SPARKS.map(angle => (
        <Animated.View key={angle} pointerEvents="none" style={[styles.spark, {
          backgroundColor: c.accent,
          opacity: burst.interpolate({ inputRange: [0, 0.12, 0.7, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * SPARK_REACH] }) },
            { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * SPARK_REACH] }) },
            { scale: burst.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1, 0.4] }) }
          ]
        }]} />
      ))}
      <Animated.View pointerEvents="none" style={{ transform: [{ scale: pop }] }}>
        <Heart size={size >= 48 ? 20 : 18} strokeWidth={1.75} color={saved ? c.accent : c.ink} fill={saved ? c.accent : 'none'} />
      </Animated.View>
    </IconButton>
  );
}

/**
 * The row under a look: its main action (the caller's «Примерить», given as children, the widest), the heart, and a small labelled «Следующий» that brings the next look (it hides nothing). A save that failed is said under the row
 * in words: a toast can't show over a sheet on iOS.
 */
export function LookActionRow({ look, onAdded, skipLabel, skipHint, onSkip, children, size = 52 }: {
  look: GeneratedLook; onAdded?: () => void; skipLabel?: string; skipHint?: string; onSkip?: () => void; children: ReactNode; size?: number;
}) {
  const t = useT();
  const c = usePalette();
  const [failed, setFailed] = useState(false);
  return (
    <View style={styles.rowWrap}>
      <View style={styles.row}>
        <View style={styles.main}>{children}</View>
        <LookHeart look={look} size={size} onAdded={onAdded} onFailed={setFailed} />
        {skipLabel && onSkip ? <Button variant="secondary" compact label={skipLabel} accessibilityHint={skipHint} onPress={onSkip} style={styles.skip} /> : null}
      </View>
      {failed ? (
        <View style={styles.errorRow}>
          <AlertCircle size={16} strokeWidth={1.75} color={c.accent} />
          <Text accessibilityRole="alert" style={[font('regular'), styles.error, { color: c.ink }]}>{t('Не удалось сохранить образ. Проверь интернет и место на устройстве.')}</Text>
        </View>
      ) : null}
      {failed ? <SupportLink error={t('Не удалось сохранить образ. Проверь интернет и место на устройстве.')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  spark: { position: 'absolute', width: 4, height: 4, borderRadius: 2, left: '50%', top: '50%', marginLeft: -2, marginTop: -2 },
  rowWrap: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  main: { flex: 1, minWidth: 0 },
  skip: { flexShrink: 0 },
  errorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  error: { flexShrink: 1, fontSize: 13, lineHeight: 18 }
});
