import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../constants/i18n';
import { useTheme } from '../constants/ThemeContext';
import { AppPressable } from './AppPressable';
import { FittedImage } from './ui/FittedFrame';
import { font, mono, useReducedMotion } from './studio/studio';
import { STAGE } from '../constants/theme';

const SHOWN_MS = 3500;

/**
 * "The look is ready": a squared slip like the stage's toast (raised graphite in the show, black in the studio), the tally
 * dot lit and a mono note, sliding down for a few the moment a try-on's picture is in, so a second look running in the background is not forgotten. The new
 * cover rides in it, small. Tapping it opens that look.
 */
export function ReadyBanner({ title, imageUri, onPress, onHide }: {
  title: string; imageUri?: string | null; onPress: () => void; onHide: () => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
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
  const slip = isDark ? '#232326' : STAGE.ink;
  const words = STAGE.text;
  return (
    <View pointerEvents="box-none" style={[styles.place, { top: insets.top + 8 }]}>
      <Animated.View accessibilityLiveRegion="polite" style={[styles.shadow, {
        opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] }) },
          { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }]}>
        <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Образ готов: {name}', { name: title })}
          onPress={() => { onPress(); hide(); }}>
          <View style={[styles.slip, { backgroundColor: slip, borderColor: isDark ? 'rgba(242,240,235,0.14)' : 'transparent' }]}>
            {imageUri ? <FittedImage uri={imageUri} radius={1} style={styles.thumb} /> : null}
            <View style={styles.texts}>
              <View style={styles.noteRow}>
                <View style={[styles.dot, { backgroundColor: STAGE.tally, shadowColor: STAGE.tally }]} />
                <Text style={[mono(500), styles.note, { color: words }]} numberOfLines={1}>{t('Образ готов')}</Text>
              </View>
              <Text style={[font('medium'), styles.title, { color: words }]} numberOfLines={1}>{title}</Text>
            </View>
          </View>
        </AppPressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  // It floats over everything, as the tab bar does: the one shadow it is allowed.
  shadow: { width: '100%', maxWidth: 480, borderRadius: 2, backgroundColor: STAGE.ink, shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  slip: { borderRadius: 2, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingLeft: 8, paddingRight: 16, minHeight: 62 },
  thumb: { width: 34, height: 46 },
  texts: { flex: 1, minWidth: 0, gap: 3 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: { width: 6, height: 6, borderRadius: 3, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  note: { fontSize: 10, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { fontSize: 15, lineHeight: 20, letterSpacing: -0.1 }
});
