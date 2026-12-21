import { createContext, ReactNode, useCallback, useContext, useEffect, useId, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MessageCircle } from 'lucide-react-native';
import { useLanguage, useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { useStageColors } from '../stage/tokens';
import { font } from '../studio/studio';

/**
 * «Помощь»: the closed beta's support window from every screen, always in the same place: the top right corner of the
 * screen, level with the screen's title. A squared tag on the stage (radius 2, 36 pt drawn, 44 pt to touch), a speech
 * bubble and one word. The app shell draws it once over every tab (App.tsx); the screens keep their title row clear of
 * it (`useHelpRoom`), and a screen that fills the top with its own controls (a finished try-on) puts it away while it
 * is up (`useHideHelp`). Sheets and full-screen windows are drawn over it.
 */
export const HELP_HEIGHT = 36;
/** The gap between the tag and what a title row keeps at its right. */
const GAP = 10;
/** Its width before it has been measured (Russian «Помощь»). */
const GUESS: Record<string, number> = { ru: 90, en: 70, zh: 70 };

type Api = { room: number; hidden: boolean; setWidth: (width: number) => void; hide: (id: string, hidden: boolean) => void };
const HelpContext = createContext<Api>({ room: 0, hidden: false, setWidth: () => {}, hide: () => {} });

/** How much of a title row's right side the tag takes (0 outside the signed-in app): add it as the row's right padding. */
export const useHelpRoom = () => useContext(HelpContext).room;

/** While `hidden`, the tag is put away (a screen with its own controls in the top right corner). */
export function useHideHelp(hidden: boolean) {
  const { hide } = useContext(HelpContext);
  const id = useId();
  useEffect(() => { hide(id, hidden); }, [hide, id, hidden]);
  useEffect(() => () => hide(id, false), [hide, id]);
}

export function HelpProvider({ children }: { children: ReactNode }) {
  const { lang } = useLanguage();
  const [width, setWidth] = useState(0);
  const [hiders, setHiders] = useState<string[]>([]);
  const hide = useCallback((id: string, hidden: boolean) => {
    setHiders(current => (hidden ? (current.includes(id) ? current : [...current, id]) : current.includes(id) ? current.filter(other => other !== id) : current));
  }, []);
  const measured = useCallback((next: number) => setWidth(current => (Math.abs(current - next) < 1 ? current : Math.ceil(next))), []);
  const value = useMemo(() => ({ room: (width || GUESS[lang] || GUESS.ru) + GAP, hidden: hiders.length > 0, setWidth: measured, hide }),
    [width, lang, hiders.length, measured, hide]);
  return <HelpContext.Provider value={value}>{children}</HelpContext.Provider>;
}

/** The tag itself, placed by the app shell at the top right (`top`: the safe area plus the screens' top padding). */
export function HelpPill({ top, right = 16, onPress }: { top: number; right?: number; onPress: () => void }) {
  const t = useT();
  const c = useStageColors();
  const { hidden, setWidth } = useContext(HelpContext);
  if (hidden) return null;
  const label = t('Поддержка');
  return (
    <View pointerEvents="box-none" style={[styles.place, { top, right }]} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={label} accessibilityHint={t('Написать в поддержку')}
        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} onPress={onPress}
        style={[styles.tag, { backgroundColor: c.ground, borderColor: c.edge }]}>
        <MessageCircle size={15} strokeWidth={1.7} color={c.ink} />
        <Text style={[font('medium'), styles.label, { color: c.ink }]} numberOfLines={1}>{label}</Text>
      </AppPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', zIndex: 20 },
  tag: { height: HELP_HEIGHT, borderRadius: 2, borderWidth: 1, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: 14, lineHeight: 18 },
});
