import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Images, MessageCircle, Shirt } from 'lucide-react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { localeFor, useLanguage, useT } from '../../constants/i18n';
import { useTheme } from '../../constants/ThemeContext';
import { RADIUS, shadow } from '../../constants/theme';
import { accountKey } from '../../services/accountStorage';
import storage from '../../services/keyValueStorage';
import { appVersion } from '../../services/support';
import { Plan, planLines } from '../../domain/plan';
import { plural } from '../../domain/plural';
import { reminderKind } from '../../domain/moreTryons';
import { Backdrop } from '../kit/Backdrop';
import { Button } from '../kit/Button';
import { titleBox, display, font } from '../kit/text';
import { usePalette } from '../kit/palette';
import { Wordmark } from '../kit/Wordmark';
import { useReducedMotion } from '../kit/motion';

/** Bumped when the welcome says something new: everyone sees the full one once more. Stored per account with the app's version. */
const EDITION = 'beta-2';
const welcomeKey = (login: string) => accountKey(login, 'betaWelcome');
/** How long after the app is ready the first welcome may still appear; later it waits for the next launch. */
const PATIENCE_MS = 4000;
/** The accounts reminded since the app started: once per cold launch, not each time it comes back to the front. */
const remindedThisLaunch = new Set<string>();

export type WelcomeVariant = 'full' | 'short';

/**
 * Whether the beta welcome is up: at every cold launch with a session, as soon as the server (or the plan kept from the
 * last answer) says this account has a plan (a server without plans has no beta either: no welcome, no promise of a
 * support window it cannot take). The first time for this account and app version the full three steps, after that the
 * short reminder. `reopen` shows the full one again from Profile («О бете»).
 */
export function useBetaWelcome({ login, plan, ready }: { login: string; plan: Plan | null; ready: boolean }) {
  const edition = `${EDITION}@${appVersion()}`;
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [variant, setVariant] = useState<WelcomeVariant>('full');
  const [late, setLate] = useState(false);
  const shown = useRef(false);
  useEffect(() => {
    let alive = true;
    void storage.getItem(welcomeKey(login)).then(value => { if (alive) setSeen(value ?? null); }).catch(() => { if (alive) setSeen(null); });
    return () => { alive = false; };
  }, [login]);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [ready]);
  useEffect(() => {
    if (shown.current || remindedThisLaunch.has(login) || !ready || seen === undefined || !plan || late) return;
    shown.current = true;
    remindedThisLaunch.add(login);
    setVariant(reminderKind(seen, edition));
    setOpen(true);
  }, [ready, seen, edition, plan, late, login]);
  const dismiss = useCallback(() => {
    setOpen(false);
    setSeen(edition);
    void storage.setItem(welcomeKey(login), edition).catch(() => {});
  }, [login, edition]);
  const reopen = useCallback(() => { setVariant('full'); setOpen(true); }, []);
  return { open, variant, dismiss, reopen };
}

/**
 * «Это закрытая бета»: one calm screen on the stage, the cone of light over the wordmark. Who you are (one of the few
 * trusted to test it), what to do (use it as usual; send anything odd through «Написать в поддержку»; where the button
 * is), the try-ons you have, and one big «Понятно».
 */
export function BetaWelcome({ visible, plan, variant = 'full', onDone }: { visible: boolean; plan: Plan | null; variant?: WelcomeVariant; onDone: () => void }) {
  const reduced = useReducedMotion();
  return (
    <Modal visible={visible} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onDone} statusBarTranslucent>
      {visible ? <SafeAreaProvider>{variant === 'short' ? <Reminder plan={plan} onDone={onDone} /> : <WelcomeBody plan={plan} onDone={onDone} />}</SafeAreaProvider> : null}
    </Modal>
  );
}

/**
 * The reminder at every later launch: the app stays in view under a dimmed stage (the «Поддержка» tag in its corner, the
 * one the line points to), and a short card at the bottom: «Это бета», where to write, how many try-ons are left, and
 * «Понятно». A tap outside closes it too.
 */
function Reminder({ plan, onDone }: { plan: Plan | null; onDone: () => void }) {
  const t = useT();
  const { lang } = useLanguage();
  const c = usePalette();
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const title = t('Это бета');
  const lines = plan ? planLines(plan, t, localeFor(lang)) : null;
  const size = narrow ? 27 : 30;
  return (
    <View style={styles.fill}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.dim }]} onPress={onDone} accessibilityRole="button" accessibilityLabel={t('Закрыть')} />
      <SafeAreaView style={styles.reminderPlace} edges={['bottom', 'left', 'right']} pointerEvents="box-none">
        <View style={[styles.card, narrow && styles.cardNarrow, { backgroundColor: c.surface }, shadow(c.isDark, 'lift')]} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={[display(title), titleBox(size, title), { color: c.ink }]}>{title}</Text>
          <Text style={[font('regular'), styles.reminderLine, { color: c.ink }]}>{t('Что-то не так — жми «Поддержка» в углу')}</Text>
          {lines ? (
            <View style={[styles.reminderPlan, { backgroundColor: c.fill }]}>
              <Text style={[font('semibold'), styles.allowanceText, { color: c.ink }]}>{lines.headline}</Text>
              <Text style={[font('regular'), styles.allowanceNote, { color: c.soft }]}>{lines.detail}</Text>
            </View>
          ) : null}
          <Button label={t('Понятно')} onPress={onDone} style={styles.reminderButton} />
        </View>
      </SafeAreaView>
    </View>
  );
}

function WelcomeBody({ plan, onDone }: { plan: Plan | null; onDone: () => void }) {
  const t = useT();
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const c = usePalette();
  const { width, height } = useWindowDimensions();
  const narrow = width < 360;
  const short = height < 700;
  const title = t('Ты в числе первых');
  const size = narrow ? 34 : 40;
  // The allowance as the server counts it; the line under it says that a look of several layers takes two.
  const allowance = plan ? t(plural(plan.credits, lang, plan.kind === 'beta' ? { one: '{count} примерка на месяц', few: '{count} примерки на месяц', many: '{count} примерок на месяц' }
    : { one: '{count} примерка в день', few: '{count} примерки в день', many: '{count} примерок в день' }), { count: plan.credits }) : '';
  const steps = [
    { icon: Shirt, text: t('Пользуйся как обычно: гардероб, идеи, примерки.') },
    { icon: Images, text: t('Что-то сломалось, непонятно или есть идея — напиши нам. Скриншоты очень помогают.') },
    { icon: MessageCircle, text: t('Кнопка «Поддержка» — в правом верхнем углу любого экрана.') },
  ];
  return (
    <Backdrop>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.fill} edges={['top', 'bottom', 'left', 'right']}>
        <ScrollView style={styles.fill} contentContainerStyle={[styles.scroll, narrow && styles.scrollNarrow, short && styles.scrollShort]} showsVerticalScrollIndicator={false}>
          <View style={[styles.mark, short && styles.markShort]}>
            <Wordmark width={narrow ? 120 : 140} />
          </View>
          <Text accessibilityRole="header" style={[display(title), titleBox(size, title), { color: c.ink }]}>{title}</Text>
          <Text style={[font('regular'), styles.lead, { color: c.ink }]}>
            {t('Это закрытая бета TryLook. Ты — один из немногих, кому мы доверили её проверить.')}
          </Text>
          <View style={styles.steps}>
            {steps.map(({ icon: Icon, text }) => (
              <View key={text} style={styles.step}>
                <View style={[styles.stepIcon, { backgroundColor: c.fill }]}><Icon size={20} strokeWidth={1.75} color={c.ink} /></View>
                <Text style={[font('regular'), styles.stepText, { color: c.ink }]}>{text}</Text>
              </View>
            ))}
          </View>
          {allowance ? (
            <View style={[styles.allowance, { backgroundColor: c.surface }, shadow(c.isDark)]}>
              <Text style={[font('semibold'), styles.allowanceText, { color: c.ink }]}>{allowance}</Text>
              <Text style={[font('regular'), styles.allowanceNote, { color: c.soft }]}>{t('Образ в несколько слоёв считается за две.')}</Text>
            </View>
          ) : null}
        </ScrollView>
        <View style={[styles.footer, narrow && styles.footerNarrow]}>
          <Button label={t('Понятно')} onPress={onDone} />
        </View>
      </SafeAreaView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { paddingHorizontal: 28, paddingTop: 28, paddingBottom: 20, maxWidth: 520, width: '100%', alignSelf: 'center' },
  scrollNarrow: { paddingHorizontal: 20 },
  scrollShort: { paddingTop: 12 },
  mark: { alignItems: 'center', marginBottom: 56 },
  markShort: { marginBottom: 28 },
  lead: { fontSize: 16, lineHeight: 22, marginTop: 14, flexShrink: 1 },
  steps: { marginTop: 26, gap: 16 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepIcon: { width: 40, height: 40, borderRadius: RADIUS.tile, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  stepText: { flex: 1, flexShrink: 1, fontSize: 15, lineHeight: 22 },
  allowance: { marginTop: 28, padding: 16, borderRadius: RADIUS.card, borderCurve: 'continuous' },
  allowanceText: { fontSize: 16, lineHeight: 22 },
  allowanceNote: { fontSize: 13, lineHeight: 18, marginTop: 3 },
  footer: { paddingHorizontal: 28, paddingTop: 8, paddingBottom: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  footerNarrow: { paddingHorizontal: 20 },
  reminderPlace: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 12, paddingBottom: 12 },
  card: { paddingHorizontal: 22, paddingTop: 20, paddingBottom: 16, borderRadius: RADIUS.sheet, borderCurve: 'continuous',
    maxWidth: 520, width: '100%', alignSelf: 'center' },
  cardNarrow: { paddingHorizontal: 18 },
  reminderLine: { fontSize: 16, lineHeight: 23, marginTop: 8, flexShrink: 1 },
  reminderPlan: { marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: RADIUS.control, borderCurve: 'continuous' },
  reminderButton: { marginTop: 18 },
});
