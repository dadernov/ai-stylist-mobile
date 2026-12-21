import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { localeFor, useLanguage, useT } from '../../constants/i18n';
import { useTheme } from '../../constants/ThemeContext';
import { accountKey } from '../../services/accountStorage';
import storage from '../../services/keyValueStorage';
import { appVersion } from '../../services/support';
import { Plan, planLines } from '../../domain/plan';
import { reminderKind } from '../../domain/moreTryons';
import { StageBackdrop } from '../stage/StageBackdrop';
import { StageButton } from '../stage/StageButton';
import { titleBox } from '../stage/StageTitle';
import { useStageColors } from '../stage/tokens';
import { Wordmark } from '../studio/Wordmark';
import { display, font, isCJK, useReducedMotion } from '../studio/studio';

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
 * The reminder at every later launch: the app stays in view under a dimmed stage (the «Помощь» tag in its corner, the
 * one the line points to), and a short card at the bottom: «Это бета», where to write, how many try-ons are left, and
 * «Понятно». A tap outside closes it too.
 */
function Reminder({ plan, onDone }: { plan: Plan | null; onDone: () => void }) {
  const t = useT();
  const { lang } = useLanguage();
  const c = useStageColors();
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const title = t('Это бета');
  const lines = plan ? planLines(plan, t, localeFor(lang)) : null;
  const size = narrow ? 30 : 34;
  return (
    <View style={styles.fill}>
      <Pressable style={[StyleSheet.absoluteFill, styles.dim]} onPress={onDone} accessibilityRole="button" accessibilityLabel={t('Закрыть')} />
      <SafeAreaView style={styles.reminderPlace} edges={['bottom', 'left', 'right']} pointerEvents="box-none">
        <View style={[styles.card, narrow && styles.cardNarrow, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityViewIsModal>
          <View style={styles.eyebrow}>
            <View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally }]} />
            <Text style={[font('medium'), styles.eyebrowText, { color: c.soft }]}>{t('Закрытая бета')}</Text>
          </View>
          <Text accessibilityRole="header" style={[display(800, title), titleBox(size, isCJK(title)), { color: c.ink }]}>{title}</Text>
          <Text style={[font('regular'), styles.reminderLine, { color: c.ink }]}>{t('Что-то не так — жми «Поддержка» в углу')}</Text>
          {lines ? (
            <View style={[styles.reminderPlan, { borderColor: c.line }]}>
              <Text style={[font('semibold'), styles.allowanceText, { color: c.ink }]}>{lines.headline}</Text>
              <Text style={[font('regular'), styles.allowanceNote, { color: c.soft }]}>{lines.detail}</Text>
            </View>
          ) : null}
          <StageButton label={t('Понятно')} onPress={onDone} style={styles.reminderButton} />
        </View>
      </SafeAreaView>
    </View>
  );
}

function WelcomeBody({ plan, onDone }: { plan: Plan | null; onDone: () => void }) {
  const t = useT();
  const { isDark } = useTheme();
  const c = useStageColors();
  const { width, height } = useWindowDimensions();
  const narrow = width < 360;
  const short = height < 700;
  const title = t('Ты в числе первых');
  const size = narrow ? 34 : 40;
  // The allowance in credits as the server counts them: a look of several layers costs two, so no promise of N try-ons.
  const allowance = plan ? (plan.kind === 'beta' ? t('Лимит — {count} на месяц', { count: plan.credits }) : t('Лимит — {count} в день', { count: plan.credits })) : '';
  const steps = [
    t('Пользуйся как обычно: гардероб, идеи, примерки.'),
    t('Что-то сломалось, непонятно или есть идея — напиши нам. Скриншоты очень помогают.'),
    t('Кнопка «Поддержка» — в правом верхнем углу любого экрана.'),
  ];
  return (
    <StageBackdrop light="spot" floor={0.7}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.fill} edges={['top', 'bottom', 'left', 'right']}>
        <ScrollView style={styles.fill} contentContainerStyle={[styles.scroll, narrow && styles.scrollNarrow, short && styles.scrollShort]} showsVerticalScrollIndicator={false}>
          <View style={[styles.mark, short && styles.markShort]}>
            <Wordmark width={narrow ? 120 : 140} />
          </View>
          <View style={styles.eyebrow}>
            <View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally }]} />
            <Text style={[font('medium'), styles.eyebrowText, { color: c.soft }]}>{t('Закрытая бета')}</Text>
          </View>
          <Text accessibilityRole="header" style={[display(800, title), titleBox(size, isCJK(title)), { color: c.ink }]}>{title}</Text>
          <Text style={[font('regular'), styles.lead, { color: c.ink }]}>
            {t('Это закрытая бета TryLook. Ты — один из немногих, кому мы доверили её проверить.')}
          </Text>
          <View style={styles.steps}>
            {steps.map((step, index) => (
              <View key={step} style={styles.step}>
                <Text style={[display(800, '1'), styles.stepNumber, { color: c.faint }]}>{index + 1}</Text>
                <Text style={[font('regular'), styles.stepText, { color: c.ink }]}>{step}</Text>
              </View>
            ))}
          </View>
          {allowance ? (
            <View style={[styles.allowance, { borderColor: c.line }]}>
              <Text style={[font('semibold'), styles.allowanceText, { color: c.ink }]}>{allowance}</Text>
              <Text style={[font('regular'), styles.allowanceNote, { color: c.soft }]}>{t('Обычная примерка списывает 1, образ из нескольких слоёв — 2.')}</Text>
            </View>
          ) : null}
        </ScrollView>
        <View style={[styles.footer, narrow && styles.footerNarrow]}>
          <StageButton label={t('Понятно')} onPress={onDone} />
        </View>
      </SafeAreaView>
    </StageBackdrop>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { paddingHorizontal: 28, paddingTop: 28, paddingBottom: 20, maxWidth: 520, width: '100%', alignSelf: 'center' },
  scrollNarrow: { paddingHorizontal: 20 },
  scrollShort: { paddingTop: 12 },
  mark: { alignItems: 'center', marginBottom: 56 },
  markShort: { marginBottom: 28 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  eyebrowText: { fontSize: 14, lineHeight: 18 },
  lead: { fontSize: 17, lineHeight: 25, marginTop: 14, flexShrink: 1 },
  steps: { marginTop: 26, gap: 16 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  stepNumber: { width: 22, fontSize: 22, lineHeight: 26, paddingTop: 1 },
  stepText: { flex: 1, flexShrink: 1, fontSize: 15, lineHeight: 22 },
  allowance: { marginTop: 26, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  allowanceText: { fontSize: 16, lineHeight: 22 },
  allowanceNote: { fontSize: 13, lineHeight: 18, marginTop: 3 },
  footer: { paddingHorizontal: 28, paddingTop: 8, paddingBottom: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  footerNarrow: { paddingHorizontal: 20 },
  dim: { backgroundColor: 'rgba(0,0,0,0.55)' },
  reminderPlace: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 12, paddingBottom: 12 },
  card: { paddingHorizontal: 22, paddingTop: 20, paddingBottom: 16, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 520, width: '100%', alignSelf: 'center' },
  cardNarrow: { paddingHorizontal: 18 },
  reminderLine: { fontSize: 16, lineHeight: 23, marginTop: 8, flexShrink: 1 },
  reminderPlan: { marginTop: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  reminderButton: { marginTop: 18 },
});
