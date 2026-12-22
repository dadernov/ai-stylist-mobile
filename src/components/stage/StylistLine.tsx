import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { assessLook, OutfitContext } from '../../domain/outfits';
import { accountKey } from '../../services/accountStorage';
import { loadJson, saveJson } from '../../services/storage';
import { useAccountLogin } from '../SaveLook';
import { font } from '../studio/studio';
import { resultFacts, stylistLine, StylistFacts } from './stylist';
import { cachedWeather } from '../../services/weather';
import { stageColors, useStageColors } from './tokens';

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
 * The stylist's one short line: a small light (the tally dot: the stylist speaking) and one sentence in plain Golos, two
 * lines at most. Only from app data: the look's own verdict, its pieces, the weather (stage/stylist). Renders nothing
 * when the switch «Советы стилиста» is off or the app has nothing true to say.
 */
export function StylistLine({ facts, items, context, onPhoto, force, style }: StylistLineProps) {
  const t = useT();
  const theme = useStageColors();
  const c = onPhoto ? stageColors(true) : theme;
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
      <View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally }]} />
      <Text style={[font('regular'), styles.text, { color: onPhoto ? 'rgba(242,240,235,0.86)' : c.ink }]} numberOfLines={2}>{line}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, minWidth: 0 },
  // A small lamp at the first line's middle: the stylist speaking (light, never a fill).
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  text: { flexShrink: 1, fontSize: 15, lineHeight: 20 }
});
