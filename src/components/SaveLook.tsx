import { createContext, Dispatch, ReactNode, SetStateAction, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Heart } from 'lucide-react-native';
import { useT } from '../constants/i18n';
import { RADIUS } from '../constants/theme';
import { addLook, isLookSaved, removeLook } from '../domain/favorites';
import { successHaptic } from '../services/haptics';
import { durableLook } from '../services/tryOnPhotos';
import { GeneratedLook } from '../types/looks';
import { AppPressable } from './AppPressable';
import { usePalette } from './kit/palette';
import { font, fitLines } from './kit/text';
import { useReducedMotion } from './kit/motion';
import { SupportLink } from './beta/SupportLink';

type FavoritesApi = {
  favorites: GeneratedLook[];
  setFavorites: Dispatch<SetStateAction<GeneratedLook[]>>;
  login: string;
  notify: (message: string) => void;
};

const Context = createContext<FavoritesApi | null>(null);
export const FavoritesProvider = ({ value, children }: { value: FavoritesApi; children: ReactNode }) => <Context.Provider value={value}>{children}</Context.Provider>;

/** The favourites as they are; a window drawn through OverlayHost hands them on with FavoritesProvider, being outside this tree. */
export function useFavorites() {
  const api = useContext(Context);
  if (!api) throw new Error('Missing favorites provider');
  return api;
}

/** The signed-in account's login, or '' outside the signed-in app (no provider): for per-account settings that must not throw. */
export const useAccountLogin = () => useContext(Context)?.login ?? '';

/** The one way to save a look anywhere in the app: one tap saves (its picture as a kept file), the next removes. */
export function useSaveLook(look: GeneratedLook | null | undefined, options?: { onAdded?: () => void }) {
  const { favorites, setFavorites, login, notify } = useFavorites();
  const t = useT();
  const saved = look ? isLookSaved(favorites, look) : false;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const working = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  // A failure belongs to the look it happened to.
  useEffect(() => { setFailed(false); }, [look?.id, look?.tryOnImageUri]);
  /** Saves; a look already saved stays as it is (a double tap on the photo never unsaves). True only when this call saved it. */
  const save = async () => {
    if (!look || working.current || saved) return false;
    setFailed(false);
    working.current = true;
    setBusy(true);
    try {
      const kept = await durableLook(look, login);
      setFavorites(previous => addLook(previous, kept));
      successHaptic();
      notify(t('Добавлено в избранное'));
      options?.onAdded?.();
      return true;
    } catch {
      if (mounted.current) setFailed(true);
      return false;
    } finally {
      working.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const toggle = async () => {
    if (!look || working.current) return;
    if (!saved) { await save(); return; }
    setFailed(false);
    // A bare look seen over a favourite with a picture: the picture is not this heart's to delete.
    if (removeLook(favorites, look) === favorites) { notify(t('Образ остаётся в избранном вместе с примеркой')); return; }
    setFavorites(previous => removeLook(previous, look));
    notify(t('Убрано из избранного'));
  };
  return { saved, busy, failed, save, toggle };
}

/**
 * «Сохранить в избранное», «В избранном» once saved: a pill with a heart that fills and pops (1 → 1.25 → 1) the moment the
 * look is kept. It takes the ink of what it stands on (a paper's own, or the page's), like every pill. `compact` is for a
 * narrow card. A failure is said under it: a toast can't show over a window on iOS.
 */
export function SaveLookButton({ look, variant = 'secondary', compact, iconOnly, style, onAdded }: {
  look: GeneratedLook; /** 'primary': the main action until the look is saved. */ variant?: 'secondary' | 'primary'; compact?: boolean;
  /** Only the heart, beside a main action. */ iconOnly?: boolean; style?: StyleProp<ViewStyle>; onAdded?: () => void;
}) {
  const t = useT();
  const c = usePalette();
  const reduced = useReducedMotion();
  const { saved, busy, failed, toggle } = useSaveLook(look, { onAdded });
  // Once saved, the main action is done: the button steps back to the quiet fill, its heart filled.
  const primary = variant === 'primary' && !saved;
  const ink = primary ? c.onPrimary : c.ink;
  const pop = useRef(new Animated.Value(1)).current;
  const wasSaved = useRef(saved);
  useEffect(() => {
    if (saved && !wasSaved.current && !reduced) {
      pop.setValue(1);
      Animated.sequence([
        Animated.timing(pop, { toValue: 1.25, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(pop, { toValue: 1, damping: 9, stiffness: 260, mass: 0.6, useNativeDriver: true })
      ]).start();
    }
    wasSaved.current = saved;
  }, [saved, reduced, pop]);
  const label = iconOnly ? undefined : saved ? t('В избранном') : compact ? t('В избранное') : t('Сохранить в избранное');
  const iconSize = compact ? 17 : 19;
  return (
    <View style={[styles.wrap, style]}>
      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={saved ? t('В избранном') : t('Сохранить в избранное')}
        accessibilityState={{ selected: saved, busy }} disabled={busy} onPress={() => { void toggle(); }} style={styles.press}>
        <View style={[styles.pill, compact ? styles.sm : styles.md, iconOnly ? (compact ? styles.roundSm : styles.roundMd) : null,
          { backgroundColor: primary ? c.primary : c.fill }]}>
          {busy ? <ActivityIndicator size="small" color={ink} style={{ width: iconSize, height: iconSize }} />
            : <Animated.View style={{ transform: [{ scale: pop }] }}><Heart size={iconSize} strokeWidth={1.75} color={saved ? c.accent : ink} fill={saved ? c.accent : 'none'} /></Animated.View>}
          {/* Never cut: a label of several words wraps at a space, a single word shrinks to fit (on the phone). */}
          {label ? <Text style={[font('semibold'), compact ? styles.labelSm : styles.labelMd, { color: ink }]}
            {...fitLines(label, 2)}>{label}</Text> : null}
        </View>
      </AppPressable>
      {failed ? <Text accessibilityRole="alert" style={[font('regular'), styles.error, { color: c.accent }]}>{t('Не удалось сохранить образ. Проверь интернет и место на устройстве.')}</Text> : null}
      {failed ? <SupportLink error={t('Не удалось сохранить образ. Проверь интернет и место на устройстве.')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  press: { borderRadius: RADIUS.control },
  pill: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: RADIUS.control, borderCurve: 'continuous' },
  md: { minHeight: 52, paddingHorizontal: 20, paddingVertical: 12 },
  sm: { minHeight: 40, paddingHorizontal: 14, paddingVertical: 8 },
  // Only the heart: a square the height of the button beside it.
  roundMd: { flexGrow: 0, width: 52, height: 52, paddingHorizontal: 0, paddingVertical: 0 },
  roundSm: { flexGrow: 0, width: 40, height: 40, paddingHorizontal: 0, paddingVertical: 0 },
  labelMd: { fontSize: 16, lineHeight: 20, textAlign: 'center', flexShrink: 1 },
  labelSm: { fontSize: 15, lineHeight: 20, textAlign: 'center', flexShrink: 1 },
  error: { fontSize: 13, lineHeight: 18 }
});
