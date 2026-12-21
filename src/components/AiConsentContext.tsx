import { createContext, ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Linking, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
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
  const pending = useRef<((granted: boolean) => void)[]>([]);
  // iOS shows one window at a time and silently drops another: a prompt that never appeared must not leave its caller waiting for ever.
  const shownWatch = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settle = (granted: boolean) => {
    if (shownWatch.current) clearTimeout(shownWatch.current);
    shownWatch.current = null;
    setOpen(false);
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
  // Consent is asked from inside sheets (try-on, item editor): the window is
  // drawn in the topmost one, or iOS would never show it (OverlayHost).
  const prompt = open ? <Modal transparent visible animationType={reduced ? 'none' : 'fade'} onRequestClose={() => void answer(false)}
      onShow={() => { if (shownWatch.current) clearTimeout(shownWatch.current); shownWatch.current = null; }}>
      <View style={styles.backdrop}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: backdropDim(isDark) }]} />
        <View style={[styles.card, SHADOWS.floating, { backgroundColor: sheetFill(isDark), borderWidth: StyleSheet.hairlineWidth * 2, borderColor: glassEdge(isDark) }]} accessibilityViewIsModal>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <ShieldCheck size={28} color={ink} strokeWidth={1.6} />
            <Text accessibilityRole="header" style={[font('semibold'), styles.title, { color: ink }]}>{t('Обработка фото нейросетями')}</Text>
            {points.map(point => <Text key={point} style={[font('regular'), styles.point, { color: inkSoft(isDark) }]}>• {point}</Text>)}
            <AppPressable accessibilityRole="link" onPress={() => { void Linking.openURL(privacyUrl()).catch(() => {}); }}>
              <Text style={[font('semibold'), styles.link, { color: ink }]}>{t('Политика конфиденциальности')}</Text>
            </AppPressable>
          </ScrollView>
          <View style={styles.actions}>
            <StageButton label={t('Даю согласие')} onPress={() => void answer(true)} />
            <StageButton variant="secondary" label={t('Не сейчас')} onPress={() => void answer(false)} />
          </View>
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

/** The consent's points: a short title (for the Profile's sheet) and the text the prompt shows. */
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
  link: { fontSize: 14, paddingVertical: 4, textDecorationLine: 'underline' },
  actions: { gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },
});
