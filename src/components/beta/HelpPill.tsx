import { createContext, ReactNode, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, NativeScrollEvent, NativeSyntheticEvent, Platform, StyleSheet, Text, View } from 'react-native';
import { MessageCircle } from 'lucide-react-native';
import { RADIUS, shadow } from '../../constants/theme';
import { useLanguage, useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePalette } from '../kit/palette';
import { font } from '../kit/text';
import { useReducedMotion } from '../kit/motion';

/**
 * «Поддержка»: the closed beta's support window from every screen, always in the same place: the top right corner, level
 * with the screen's title. The app shell draws it once over every tab (App.tsx); the screens keep their title row clear
 * of it (`useHelpRoom`), and a screen with its own controls there puts it away while it is up (`useHideHelp`). It floats
 * over what scrolls under it, so it is a solid slip with a shadow. Sheets and full-screen windows are drawn over it.
 */
const HELP_HEIGHT = 40;
/** The gap between the button and what a title row keeps at its right. */
const GAP = 10;
/** Its width before it has been measured (Russian «Поддержка»). */
const GUESS: Record<string, number> = { ru: 124, en: 96, zh: 80 };

/** The screens' own top padding under the safe area, the button, and the air under it: what the compact header takes. */
export const HEADER_ROOM = 12 + HELP_HEIGHT + 8;
/** How far a screen scrolls before its title has gone and the compact header takes over. */
const TITLE_GONE = 28;

type Api = { title: string; setTitle: (id: string, title: string) => void; room: number; hidden: boolean; setWidth: (width: number) => void; hide: (id: string, hidden: boolean) => void };
const HelpContext = createContext<Api>({ title: '', setTitle: () => {}, room: 0, hidden: false, setWidth: () => {}, hide: () => {} });

/** How much of a title row's right side the button takes (0 outside the signed-in app): add it as the row's right padding. */
export const useHelpRoom = () => useContext(HelpContext).room;

/** While `hidden`, the button is put away (a screen with its own controls in the top right corner). */
export function useHideHelp(hidden: boolean) {
  const { hide } = useContext(HelpContext);
  const id = useId();
  useEffect(() => { hide(id, hidden); }, [hide, id, hidden]);
  useEffect(() => () => hide(id, false), [hide, id]);
}

/**
 * A tab that scrolls under the button: once its own title has gone up, the app shell draws a compact header (the title
 * small, the button beside it) on the page's ground, so nothing runs behind the button. Give the result to `onScroll`.
 */
export function useCompactTitle(title: string) {
  const { setTitle } = useContext(HelpContext);
  const id = useId();
  const up = useRef(false);
  useEffect(() => { if (up.current) setTitle(id, title); }, [setTitle, id, title]);
  useEffect(() => () => setTitle(id, ''), [setTitle, id]);
  return useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = event.nativeEvent.contentOffset.y > TITLE_GONE;
    if (next === up.current) return;
    up.current = next;
    setTitle(id, next ? title : '');
  }, [setTitle, id, title]);
}

export function HelpProvider({ children }: { children: ReactNode }) {
  const { lang } = useLanguage();
  const [width, setWidth] = useState(0);
  const [hiders, setHiders] = useState<string[]>([]);
  const [scrolled, setScrolled] = useState<{ id: string; title: string } | null>(null);
  const setTitle = useCallback((id: string, title: string) => setScrolled(current => (title ? { id, title } : current?.id === id ? null : current)), []);
  const hide = useCallback((id: string, hidden: boolean) => {
    setHiders(current => (hidden ? (current.includes(id) ? current : [...current, id]) : current.includes(id) ? current.filter(other => other !== id) : current));
  }, []);
  const measured = useCallback((next: number) => setWidth(current => (Math.abs(current - next) < 1 ? current : Math.ceil(next))), []);
  const value = useMemo(() => ({ title: scrolled?.title ?? '', setTitle, room: (width || GUESS[lang] || GUESS.ru) + GAP, hidden: hiders.length > 0, setWidth: measured, hide }),
    [width, lang, hiders.length, measured, hide, scrolled, setTitle]);
  return <HelpContext.Provider value={value}>{children}</HelpContext.Provider>;
}

/** The button itself, placed by the app shell at the top right (`top`: the safe area plus the screens' top padding). */
export function HelpPill({ top, right = 20, onPress }: { top: number; right?: number; onPress: () => void }) {
  const t = useT();
  const c = usePalette();
  const { hidden, setWidth, title, room } = useContext(HelpContext);
  const reduced = useReducedMotion();
  // The words stay while the header fades away.
  const shown = useRef(title);
  if (title) shown.current = title;
  const bar = useRef(new Animated.Value(title ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(bar, { toValue: title ? 1 : 0, duration: reduced ? 0 : 160, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [bar, Boolean(title), reduced]);
  if (hidden) return null;
  const label = t('Поддержка');
  return (<>
    {/* The screen's own title says it to a screen reader; this one is only seen. */}
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
      style={[styles.header, { height: top - 12 + HEADER_ROOM, paddingTop: top, paddingRight: right + room, backgroundColor: c.ground, borderBottomColor: c.line, opacity: bar }]}>
      <Text style={[font('semibold'), styles.headerTitle, { color: c.ink }]} numberOfLines={1}>{shown.current}</Text>
    </Animated.View>
    <View pointerEvents="box-none" style={[styles.place, { top, right }]} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={label} accessibilityHint={t('Написать в поддержку')}
        hitSlop={4} onPress={onPress}
        style={[styles.tag, { backgroundColor: c.isDark ? c.raised : c.surface }, shadow(c.isDark)]}>
        <MessageCircle size={17} strokeWidth={1.75} color={c.ink} />
        <Text style={[font('medium'), styles.label, { color: c.ink }]} numberOfLines={1}>{label}</Text>
      </AppPressable>
    </View>
  </>);
}

const styles = StyleSheet.create({
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 19, paddingLeft: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitle: { fontSize: 17, lineHeight: HELP_HEIGHT },
  place: { position: 'absolute', zIndex: 20 },
  tag: { height: HELP_HEIGHT, borderRadius: RADIUS.tile, borderCurve: 'continuous', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: 15, lineHeight: 20 },
});
