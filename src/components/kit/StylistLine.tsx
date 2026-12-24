import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Quote } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { assessLook, OutfitContext } from '../../domain/outfits';
import { accountKey } from '../../services/accountStorage';
import { loadJson, saveJson } from '../../services/storage';
import { useAccountLogin } from '../SaveLook';
import { font } from './text';
import { resultFacts, stylistLine, StylistFacts } from './stylist';
import { usePalette } from './palette';
import { cachedWeather } from '../../services/weather';

/** Where the switch «Советы стилиста» is kept: per account, off until the person turns it on. */
export const STYLIST_TIPS_KEY = 'stylistTips';

// One value per account for every screen at once: Profile flips it, the result and the home hear it the same moment.
const tips = new Map<string, boolean>();
const loading = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

function load(login: string) {
  if (!login || tips.has(login) || loading.has(login)) return;
  loading.add(login);
  void loadJson<boolean>(accountKey(login, STYLIST_TIPS_KEY)).then(result => {
    loading.delete(login);
    // A switch flipped while the stored value was on its way wins.
    if (!tips.has(login)) { tips.set(login, result.value === true); emit(); }
  });
}

/**
 * «Советы стилиста» (Profile): whether the stylist's one line is shown, for the signed-in account. Off by default and
 * until the stored value is read. Any screen inside the signed-in app can read it; Profile sets it.
 */
export function useStylistTips() {
  const login = useAccountLogin();
  useEffect(() => { load(login); }, [login]);
  const enabled = useSyncExternalStore(subscribe, () => tips.get(login) === true, () => false);
  const setEnabled = useMemo(() => (on: boolean) => {
    if (!login) return;
    tips.set(login, on);
    emit();
    void saveJson(accountKey(login, STYLIST_TIPS_KEY), on).catch(() => {});
  }, [login]);
  return { enabled, setEnabled };
}

/** The stylist's facts for a finished try-on of these pieces: the weather already on the phone (never asked for here). */
export function useResultStylist(pieces: WardrobeItem[], enabled = true): StylistFacts | null {
  const t = useT();
  const key = pieces.map(item => item.id).join('|');
  return useMemo(() => {
    if (!enabled || !pieces.length) return null;
    const weather = cachedWeather();
    return resultFacts(assessLook(pieces, { style: '', event: '', temperature: weather?.temperature ?? null, precipitation: weather?.precipitation, wind: weather?.wind ?? null }, t));
  }, [enabled, key, t]);
}

export type StylistLineProps = {
  /** The judgement to speak from (assessLook's, translated), when the screen has it already. */
  facts?: StylistFacts | null;
  /** Or the look's pieces and its context: the line is judged here, by the same assessLook. */
  items?: WardrobeItem[];
  context?: OutfitContext | null;
  /** On a photograph's shade: light text whatever the theme. */
  onPhoto?: boolean;
  /** Show it even with the switch off (a preview in Profile); by default it follows «Советы стилиста». */
  force?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * The stylist's one short line: a dot in the accent and one sentence in plain Golos, two
 * lines at most. Only from app data: the look's own verdict, its pieces, the weather (kit/stylist). Renders nothing
 * when the switch «Советы стилиста» is off or the app has nothing true to say.
 */
export function StylistLine({ facts, items, context, onPhoto, force, style }: StylistLineProps) {
  const t = useT();
  const c = usePalette(onPhoto ? 'dark' : undefined);
  const { enabled } = useStylistTips();
  const on = enabled || Boolean(force);
  const judged = useMemo(() => {
    if (!on) return null;
    if (facts !== undefined) return facts;
    if (!items?.length || !context) return null;
    return assessLook(items, context, t);
  }, [on, facts, items, context, t]);
  const line = on ? stylistLine(judged) : null;
  if (!line) return null;
  return (
    <View style={[styles.row, style]} accessible accessibilityLabel={`${t('Стилист')}: ${line}`}>
      <Quote size={15} strokeWidth={1.75} color={c.soft} style={styles.mark} />
      <Text style={[font('regular'), styles.text, { color: c.ink }]} numberOfLines={2}>{line}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, minWidth: 0 },
  mark: { marginTop: 3 },
  text: { flexShrink: 1, fontSize: 15, lineHeight: 20 }
});
