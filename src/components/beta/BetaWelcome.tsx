import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useT } from '../../constants/i18n';
import { useTheme } from '../../constants/ThemeContext';
import { accountKey } from '../../services/accountStorage';
import storage from '../../services/keyValueStorage';
import { appVersion } from '../../services/support';
import { Plan } from '../../domain/plan';
import { StageBackdrop } from '../stage/StageBackdrop';
import { StageButton } from '../stage/StageButton';
import { titleBox } from '../stage/StageTitle';
import { useStageColors } from '../stage/tokens';
import { Wordmark } from '../studio/Wordmark';
import { display, font, isCJK, useReducedMotion } from '../studio/studio';

/** Bumped when the welcome says something new: everyone sees it once more. Stored per account with the app's version. */
const EDITION = 'beta-1';
const welcomeKey = (login: string) => accountKey(login, 'betaWelcome');
/** How long after the app is ready the first welcome may still appear; later it waits for the next launch. */
const PATIENCE_MS = 4000;

/**
 * Whether the beta welcome is up: once per account and app version, as soon as the server has said this account has a
 * plan (a server without plans has no beta either: no welcome, no promise of a support window it cannot take). `reopen`
 * shows it again from Profile («О бете»).
 */
export function useBetaWelcome({ login, plan, ready }: { login: string; plan: Plan | null; ready: boolean }) {
  const edition = `${EDITION}@${appVersion()}`;
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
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
    if (shown.current || !ready || seen === undefined || seen === edition || !plan || late) return;
    shown.current = true;
    setOpen(true);
  }, [ready, seen, edition, plan, late]);
  const dismiss = useCallback(() => {
    setOpen(false);
    setSeen(edition);
    void storage.setItem(welcomeKey(login), edition).catch(() => {});
  }, [login, edition]);
  const reopen = useCallback(() => setOpen(true), []);
  return { open, dismiss, reopen };
}

/**
 * «Это закрытая бета»: one calm screen on the stage, the cone of light over the wordmark. Who you are (one of the few
 * trusted to test it), what to do (use it as usual; send anything odd through «Написать в поддержку»; where the button
 * is), the try-ons you have, and one big «Понятно».
 */
export function BetaWelcome({ visible, plan, onDone }: { visible: boolean; plan: Plan | null; onDone: () => void }) {
  const reduced = useReducedMotion();
  return (
    <Modal visible={visible} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onDone} statusBarTranslucent>
      {visible ? <SafeAreaProvider><WelcomeBody plan={plan} onDone={onDone} /></SafeAreaProvider> : null}
    </Modal>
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
    t('Кнопка «Написать в поддержку» — в Профиле, сразу под пропуском.'),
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
});
