import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../constants/i18n';
import { RADIUS, shadow, TYPE } from '../constants/theme';
import { AppPressable } from './AppPressable';
import { FittedImage } from './ui/FittedFrame';
import { paletteFor, usePalette } from './kit/palette';
import { display } from './kit/text';
import { useReducedMotion } from './kit/motion';

const SHOWN_MS = 3500;

/**
 * "The look is ready": a dark slip like the toast, sliding down the moment
 * a try-on's picture is in, so a second look running in the background is not forgotten. The new cover rides in it, small. Tapping it opens that look.
 */
export function ReadyBanner({ title, imageUri, onPress, onHide }: {
  title: string; imageUri?: string | null; onPress: () => void; onHide: () => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { isDark } = usePalette();
  const c = paletteFor(true);
  const reduced = useReducedMotion();
  // The auto-hide timer fires after mount: read the latest setting, not the one it was created with.
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const enter = useRef(new Animated.Value(0)).current;
  const hidden = useRef(false);
  const hide = () => {
    if (hidden.current) return;
    hidden.current = true;
    Animated.timing(enter, { toValue: 0, duration: reducedRef.current ? 0 : 220, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => onHide());
  };
  useEffect(() => {
    if (reduced) enter.setValue(1);
    else Animated.spring(enter, { toValue: 1, damping: 18, stiffness: 210, mass: 0.8, useNativeDriver: true }).start();
    const timer = setTimeout(hide, SHOWN_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View pointerEvents="box-none" style={[styles.place, { top: insets.top + 8 }]}>
      <Animated.View accessibilityLiveRegion="polite" style={[styles.shadow, {
        opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] }) },
          { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }]}>
        <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Образ готов: {name}', { name: title })}
          onPress={() => { onPress(); hide(); }}>
          <View style={[styles.slip, { backgroundColor: isDark ? c.high : c.surface }, shadow(isDark, 'lift')]}>
            {imageUri ? <FittedImage uri={imageUri} radius={RADIUS.mark} style={styles.thumb} /> : null}
            <View style={styles.texts}>
              <Text style={[TYPE.caption, { color: c.soft }]} numberOfLines={1}>{t('Образ готов')}</Text>
              <Text style={[TYPE.heading, display(title), { color: c.ink }]} numberOfLines={1}>{title}</Text>
            </View>
          </View>
        </AppPressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  shadow: { width: '100%', maxWidth: 480 },
  slip: { borderRadius: RADIUS.card, borderCurve: 'continuous', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 16, minHeight: 68 },
  thumb: { width: 36, height: 48 },
  texts: { flex: 1, minWidth: 0 }
});
