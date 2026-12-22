import { createContext, ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Linking, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ShieldCheck } from 'lucide-react-native';
import { SHADOWS } from '../constants/theme';
import { useTheme } from '../constants/ThemeContext';
import { useT } from '../constants/i18n';
import { privacyUrl } from '../constants/ai';
import { hasAiConsent, saveAiConsent } from '../services/aiConsent';
import { StageButton } from './stage/StageButton';
import { backdropDim, font, glassEdge, INK, INK_ON_DARK, inkSoft, sheetFill, useReducedMotion } from './studio/studio';
import { AppPressable } from './AppPressable';
import { useOverlay } from './OverlayHost';

type Api = { ensure: () => Promise<boolean>; revoke: () => Promise<void>; allowed: () => Promise<boolean> };
const Context = createContext<Api | null>(null);
const CONSENT_SHOW_PATIENCE = 2500;

export function AiConsentProvider({ login, children }: { login: string; children: ReactNode }) {
  const { isDark } = useTheme();
  const reduced = useReducedMotion();
  const ink = isDark ? INK_ON_DARK : INK;
  const t = useT();
  const [open, setOpen] = useState(false);
  // «Подробнее» opens the full conditions under the three short lines; «Не сейчас» turns the card into one plain line.
  const [more, setMore] = useState(false);
  const [declined, setDeclined] = useState(false);
  const pending = useRef<((granted: boolean) => void)[]>([]);
  // iOS shows one window at a time and silently drops another: a prompt that never appeared must not leave its caller waiting for ever.
  const shownWatch = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settle = (granted: boolean) => {
    if (shownWatch.current) clearTimeout(shownWatch.current);
    shownWatch.current = null;
    setOpen(false);
    setMore(false);
    setDeclined(false);
    const waiting = pending.current; pending.current = [];
    waiting.forEach(resolve => resolve(granted));
  };
  const ensure = useCallback(async () => {
    if (await hasAiConsent(login)) return true;
    return new Promise<boolean>(resolve => {
      pending.current.push(resolve);
      setOpen(true);
      if (Platform.OS !== 'web' && !shownWatch.current) shownWatch.current = setTimeout(() => settle(false), CONSENT_SHOW_PATIENCE);
    });
  }, [login]);
  const answer = async (granted: boolean) => {
    if (granted) await saveAiConsent(login, true).catch(() => {});
    settle(granted);
  };
  const revoke = useCallback(() => saveAiConsent(login, false), [login]);
  const allowed = useCallback(() => hasAiConsent(login), [login]);
  const value = useMemo(() => ({ ensure, revoke, allowed }), [ensure, revoke, allowed]);
  const points = consentPoints(t).map(point => point.text);
  const lines = consentLines(t);
  const soft = inkSoft(isDark);
  // Consent is asked from inside sheets (try-on, item editor): the window is
  // drawn in the topmost one, or iOS would never show it (OverlayHost).
  const prompt = open ? <Modal transparent visible animationType={reduced ? 'none' : 'fade'} onRequestClose={() => void answer(false)}
      onShow={() => { if (shownWatch.current) clearTimeout(shownWatch.current); shownWatch.current = null; }}>
      <View style={styles.backdrop}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: backdropDim(isDark) }]} />
        <View style={[styles.card, SHADOWS.floating, { backgroundColor: sheetFill(isDark), borderWidth: StyleSheet.hairlineWidth * 2, borderColor: glassEdge(isDark) }]} accessibilityViewIsModal>
          {declined ? (
            // «Не сейчас»: nothing is sent, and the one thing to know is where to turn it on later.
            <View style={styles.body} accessibilityLiveRegion="polite">
              <Text accessibilityRole="alert" style={[font('medium'), styles.declined, { color: ink }]}>
                {t('Без согласия примерка и распознавание вещей не работают; включить можно в Профиле')}</Text>
              <View style={styles.actionsInline}>
                <StageButton label={t('Понятно')} onPress={() => void answer(false)} />
              </View>
            </View>
          ) : <>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={more}>
            <ShieldCheck size={28} color={ink} strokeWidth={1.6} />
            <Text accessibilityRole="header" style={[font('semibold'), styles.title, { color: ink }]}>{t('Твои фото и примерка')}</Text>
            {/* Three short lines first: what goes where, how long it stays, how to take it back. */}
            {lines.map(line => (
              <View key={line} style={styles.lineRow}>
                <View style={[styles.lineDot, { backgroundColor: ink }]} />
                <Text style={[font('regular'), styles.line, { color: ink }]}>{line}</Text>
              </View>
            ))}
            <AppPressable haptics="selection" accessibilityRole="button" accessibilityState={{ expanded: more }} onPress={() => setMore(value => !value)} style={styles.moreRow}>
              <Text style={[font('medium'), styles.moreText, { color: ink }]}>{t(more ? 'Свернуть' : 'Подробнее')}</Text>
              <View style={{ transform: [{ rotate: more ? '180deg' : '0deg' }] }}><ChevronDown size={16} strokeWidth={1.8} color={ink} /></View>
            </AppPressable>
            {more ? <>
              {points.map(point => <Text key={point} style={[font('regular'), styles.point, { color: soft }]}>{point}</Text>)}
              <AppPressable accessibilityRole="link" onPress={() => { void Linking.openURL(privacyUrl()).catch(() => {}); }}>
                <Text style={[font('semibold'), styles.link, { color: ink }]}>{t('Политика конфиденциальности')}</Text>
              </AppPressable>
            </> : null}
          </ScrollView>
          <View style={styles.actions}>
            <StageButton label={t('Даю согласие')} onPress={() => void answer(true)} />
            <StageButton variant="secondary" label={t('Не сейчас')} onPress={() => setDeclined(true)} />
          </View>
          </>}
        </View>
      </View>
    </Modal> : null;
  const inline = useOverlay('ai-consent', prompt);
  return <Context.Provider value={value}>
    {children}
    {inline ? prompt : null}
  </Context.Provider>;
}

export function useAiConsent() {
  const value = useContext(Context);
  if (!value) throw new Error('Missing AI consent provider');
  return value;
}

/**
 * The consent in three short lines, shown first (the full conditions under «Подробнее»): honest to the full text — the
 * person's photo and garment photos go to fal.ai only for a try-on and to straighten a new garment's photo; the try-on
 * frame stays with us at most a day; it can be taken back in Profile.
 */
export function consentLines(t: (key: string) => string) {
  return [
    t('Твоё фото в полный рост и фото вещей уходят в сервис примерки (fal.ai, США) только для примерки и ровной карточки вещи'),
    t('Кадр примерки хранится у нас не дольше суток'),
    t('Отозвать можно в Профиле'),
  ];
}

/** The consent's points: a short title (for the Profile's sheet) and the text the prompt shows under «Подробнее». */
export function consentPoints(t: (key: string) => string) {
  return [
    { title: t('Фото вещей и твоё фото'), text: t('Фото вещей отправляются на сервер приложения: нейросеть определяет тип, цвет и вырезает фон. Сам разбор идёт в памяти, но вещи, которые ты сохраняешь, и твоё фото для примерки хранятся на нашем сервере в зашифрованном виде, пока существует аккаунт: так гардероб не пропадёт вместе с телефоном.') },
    { title: t('Примерка'), text: t('Для примерки твоё фото в полный рост и фото выбранных вещей передаются сервису fal.ai (США), где изображение создаёт нейросеть Seedream компании ByteDance. Фото новых вещей из разделов верха, низа и верхней одежды уходят туда автоматически, ещё до сохранения, чтобы выровнять их на карточке; по кнопке «Выровнять фото» туда же уходит фото вещи из этих разделов. Фото обуви, сумок и аксессуаров для этого не отправляются. fal.ai не сохраняет запрос, а свой экземпляр готового кадра удаляет через час. Кадр примерки хранится на нашем сервере не дольше 24 часов, а ровное фото остаётся карточкой вещи в твоём гардеробе.') },
    { title: t('Чьи фото можно загружать'), text: t('Загружай только свои фото или фото людей, которые на это согласились.') },
    { title: t('Реклама и отзыв согласия'), text: t('Данные не используются для рекламы и не продаются. Согласие можно отозвать в профиле: новые фото перестанут уходить на сервер, а уже загруженные останутся там, пока ты не удалишь аккаунт.') },
  ];
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 520, alignSelf: 'center', borderRadius: 2, maxHeight: '88%', overflow: 'hidden' },
  body: { gap: 14, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 8 },
  title: { fontSize: 22, lineHeight: 28, letterSpacing: -0.6 },
  point: { fontSize: 14, lineHeight: 21 },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  lineDot: { width: 5, height: 5, borderRadius: 3, marginTop: 9 },
  line: { fontSize: 16, lineHeight: 22, flexShrink: 1 },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
  moreText: { fontSize: 15, lineHeight: 20, textDecorationLine: 'underline' },
  declined: { fontSize: 18, lineHeight: 25, paddingTop: 6 },
  actionsInline: { gap: 10, paddingTop: 8, paddingBottom: 12 },
  link: { fontSize: 14, paddingVertical: 4, textDecorationLine: 'underline' },
  actions: { gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },
});
