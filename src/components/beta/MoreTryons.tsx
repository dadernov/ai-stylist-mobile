import { useEffect, useSyncExternalStore } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Check } from 'lucide-react-native';
import { useT } from '../../constants/i18n';
import { Session } from '../../services/auth';
import { accountKey } from '../../services/accountStorage';
import storage from '../../services/keyValueStorage';
import { submitSupport, SubmitResult } from '../../services/support';
import { Plan } from '../../domain/plan';
import { askedThisPeriod, canAskForMore, decodeAsked, MoreAsked, MORE_TRYONS_KIND, MORE_TRYONS_TEXT, planPeriod } from '../../domain/moreTryons';
import { StageButton } from '../stage/StageButton';
import { stageColors, useStageColors } from '../stage/tokens';
import { font } from '../studio/studio';

/**
 * «Запросить ещё примерки» (the closed beta): on every screen that says the try-ons ran out (the fitting room's bar, the
 * try-on sheet, the try-on's limit screen, the pass in Profile) one button sends the owner a support message of kind
 * `more_tryons`. Once sent it stands as «Запрос отправлен» for the rest of the plan period, remembered on the phone.
 *
 * The state lives in one small store outside React's tree: the try-on window and its limit screen are drawn at the app's
 * root (OverlayHost), outside the providers, and must show the same state as the fitting room under them.
 */
type Outcome = 'sent' | 'queued';
type State = { login: string | null; asked: MoreAsked | null; sending: boolean; outcome: Outcome | null; error: string };
let state: State = { login: null, asked: null, sending: false, outcome: null, error: '' };
let sender: ((screen: string) => Promise<SubmitResult>) | null = null;
const listeners = new Set<() => void>();
const set = (change: Partial<State>) => { state = { ...state, ...change }; listeners.forEach(listener => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const askedKey = (login: string) => accountKey(login, 'moreTryonsAsked');

/** SupportProvider: this account can send the request; what it already asked is read from the phone. */
export function useMoreTryonsSender(session: Session) {
  useEffect(() => {
    const login = session.login;
    sender = screen => submitSupport(session, { text: MORE_TRYONS_TEXT, images: [], context: { screen }, kind: MORE_TRYONS_KIND });
    set({ login, asked: null, sending: false, outcome: null, error: '' });
    void storage.getItem(askedKey(login)).then(raw => {
      if (state.login !== login || !raw) return;
      try { const asked = decodeAsked(JSON.parse(raw)); if (asked && !state.asked) set({ asked }); } catch { /* unreadable: not asked */ }
    }).catch(() => {});
    return () => { if (state.login === login) { sender = null; set({ login: null, asked: null, sending: false, outcome: null, error: '' }); } };
  }, [session.token, session.login]);
}

async function request(plan: Plan, screen: string, fallbackError: string) {
  if (!sender || state.sending || !state.login) return;
  const login = state.login;
  set({ sending: true, error: '' });
  const result = await sender(screen).catch(() => ({ outcome: 'queued' as const }));
  if (state.login !== login) return;
  if (result.outcome === 'refused') { set({ sending: false, error: result.message || fallbackError }); return; }
  // Queued (no network) or held back (too many this hour): it leaves by itself later (the support queue), so it counts.
  const asked = { period: planPeriod(plan), at: Date.now() };
  set({ sending: false, asked, outcome: result.outcome === 'sent' ? 'sent' : 'queued' });
  void storage.setItem(askedKey(login), JSON.stringify(asked)).catch(() => {});
}

export type MoreTryons = {
  /** none: not the beta, or no account to send from; idle: can ask; sent/queued: asked in this plan period. */
  status: 'none' | 'idle' | 'sending' | Outcome;
  error: string;
  request: () => void;
};

/** The request for this plan, sent with `screen` (where the person is). Works anywhere, the try-on window included. */
export function useMoreTryons(plan: Plan | null | undefined, screen: string): MoreTryons {
  const t = useT();
  const now = useSyncExternalStore(subscribe, () => state, () => state);
  if (!canAskForMore(plan) || !now.login || !sender) return { status: 'none', error: '', request: () => {} };
  const asked = askedThisPeriod(now.asked, plan);
  const status = now.sending ? 'sending' : asked ? (now.outcome || 'sent') : 'idle';
  return { status, error: asked ? '' : now.error, request: () => void request(plan, screen, t('Не удалось отправить. Попробуй ещё раз.')) };
}

/** The line under the button once asked: when to expect an answer, or that it waits for the network. */
export function useMoreTryonsNote(more: MoreTryons) {
  const t = useT();
  if (more.status === 'sent') return t('Обычно отвечаем в течение дня');
  if (more.status === 'queued') return t('Отправим сами, когда появится сеть');
  return more.error;
}

/**
 * The button and its one line: «Запросить ещё примерки» (primary), then «Запрос отправлен» with a check and «Обычно
 * отвечаем в течение дня» under it. Nothing for the free plan.
 */
export function MoreTryonsAction({ more, light, style }: { more: MoreTryons; light?: 'show' | 'studio'; style?: StyleProp<ViewStyle> }) {
  const t = useT();
  const theme = useStageColors();
  const c = light ? stageColors(light === 'show') : theme;
  const note = useMoreTryonsNote(more);
  if (more.status === 'none') return null;
  const done = more.status === 'sent' || more.status === 'queued';
  return (
    <View style={[styles.wrap, style]} accessibilityLiveRegion="polite">
      {done ? (
        <StageButton variant="secondary" icon={Check} light={light} disabled style={styles.done}
          label={more.status === 'sent' ? t('Запрос отправлен') : t('Запрос сохранён')} />
      ) : (
        <StageButton light={light} label={t('Запросить ещё примерки')} busy={more.status === 'sending'} onPress={more.request} />
      )}
      {note ? (
        <View style={styles.noteRow} accessibilityRole={more.error && !done ? 'alert' : undefined}>
          {more.error && !done ? <View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
          <Text style={[font('regular'), styles.note, { color: more.error && !done ? c.ink : c.soft }]}>{note}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  // Asked: the button stays in full ink (a state, not a dimmed control), still not pressable.
  done: { opacity: 1 },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  note: { fontSize: 13, lineHeight: 18, textAlign: 'center', flexShrink: 1 },
  dot: { width: 6, height: 6, borderRadius: 3, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
});
