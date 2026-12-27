import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, CheckCircle2 } from 'lucide-react-native';
import Constants from 'expo-constants';
import { AI_BASE_URL, AI_CLIENT_TOKEN } from '../../constants/ai';
import { getActiveLang, useT } from '../../constants/i18n';
import { fetchJson } from '../../services/http';
import { loginProblem, resetMessage } from '../../domain/credentials';
import { Button } from '../kit/Button';
import { usePalette } from '../kit/palette';
import { Sheet } from '../kit/Sheet';
import { TextField } from '../kit/TextField';
import { font } from '../kit/text';

/**
 * «Забыл пароль?» before signing in. In the beta a password is changed by hand: the request goes to support (the same
 * Telegram chat as every message) as «Сброс пароля для логина …», the owner runs `manage.py password <login>` and sends
 * the new one. Signed out, POST /support takes only this kind (ai-server: password_reset, no pictures).
 */
export async function requestPasswordReset(login: string, contact: string, trouble = '') {
  const form = new FormData();
  const text = [resetMessage(login), trouble, contact.trim() ? `Связь: ${contact.trim()}` : ''].filter(Boolean).join('\n');
  form.append('kind', 'password_reset');
  form.append('login', login.trim().toLowerCase());
  form.append('text', text);
  form.append('screen', 'auth');
  form.append('platform', Platform.OS);
  form.append('language', getActiveLang());
  form.append('appVersion', Constants.expoConfig?.version || 'unknown');
  await fetchJson(AI_BASE_URL + '/support', { method: 'POST', headers: AI_CLIENT_TOKEN ? { Authorization: `Bearer ${AI_CLIENT_TOKEN}` } : {}, body: form }, 20000);
}

type Phase = 'edit' | 'sending' | 'sent';

/** `trouble`: what went wrong when it is not a forgotten password («Не получается войти: …»): the same letter, in other words. */
export function ForgotPasswordSheet({ visible, login: formLogin, trouble, onClose }: { visible: boolean; login: string; trouble?: string; onClose: () => void }) {
  const t = useT();
  const c = usePalette();
  const [login, setLogin] = useState(formLogin);
  const [contact, setContact] = useState('');
  const [phase, setPhase] = useState<Phase>('edit');
  const [error, setError] = useState('');
  // Each time it opens: the login from the form, a fresh start.
  useEffect(() => { if (visible) { setLogin(formLogin.trim()); setPhase('edit'); setError(''); } }, [visible]);

  const send = async () => {
    const problem = loginProblem(login);
    if (problem) { setError(t(problem.message)); return; }
    setError('');
    setPhase('sending');
    try {
      await requestPasswordReset(login, contact, trouble);
      setPhase('sent');
    } catch (failure: any) {
      setPhase('edit');
      // 401: a server from before this request existed; then the person who gave the access is the way.
      setError(failure?.status === 401 ? t('Сейчас запрос не отправить. Напиши тому, кто дал тебе доступ.')
        : failure?.status ? failure.message : t('Нет сети. Проверь интернет и отправь ещё раз.'));
    }
  };
  const field = (value: string, onChange: (text: string) => void, label: string, placeholder: string, extra: object = {}) => (
    <TextField label={label} placeholder={placeholder} value={value} onChangeText={(text: string) => { onChange(text); setError(''); }} autoCapitalize="none" autoCorrect={false} {...extra} />
  );

  return (
    <Sheet visible={visible} title={trouble ? t('Написать в поддержку') : t('Забыл пароль?')} onClose={onClose}>
      {phase === 'sent' ? (
        <View style={styles.body} accessibilityLiveRegion="polite">
          <View style={styles.head}>
            <CheckCircle2 size={20} strokeWidth={1.75} color={c.ink} />
            <Text style={[font('semibold'), styles.title, { color: c.ink }]}>{t('Запрос отправлен')}</Text>
          </View>
          <Text style={[font('regular'), styles.text, { color: c.soft }]}>
            {trouble ? t('Ответим, обычно в течение дня.') : t('Пришлём новый пароль, обычно в течение дня. Старый тогда перестанет работать.')}</Text>
          <Button label={t('Понятно')} onPress={onClose} style={styles.button} />
        </View>
      ) : (
        <View style={styles.body}>
          <Text style={[font('regular'), styles.text, { color: c.soft }]}>
            {trouble ? t('Напиши свой логин и как с тобой связаться, мы поможем войти.') : t('В бете пароль меняем вручную: отправь запрос в поддержку, и мы пришлём новый.')}</Text>
          {field(login, setLogin, t('Логин'), t('Логин'), { textContentType: 'username', returnKeyType: 'next' })}
          <View style={styles.labelled}>
            <Text style={[font('regular'), styles.label, { color: c.soft }]}>{t('Как с тобой связаться — по желанию')}</Text>
            {field(contact, setContact, t('Как с тобой связаться — по желанию'), t('Telegram или телефон'), { returnKeyType: 'send', onSubmitEditing: send })}
          </View>
          {/* The message as support will read it. */}
          <View style={[styles.quote, { borderLeftColor: c.line }]}>
            <Text style={[font('regular'), styles.quoteText, { color: c.soft }]} numberOfLines={2}>
              {trouble || t('Сброс пароля для логина {login}', { login: login.trim().toLowerCase() || '…' })}</Text>
          </View>
          {error ? (
            <View accessibilityRole="alert" style={styles.head}>
              <AlertCircle size={15} strokeWidth={1.75} color={c.accent} />
              <Text style={[font('medium'), styles.error, { color: c.ink }]}>{error}</Text>
            </View>
          ) : null}
          <Button label={t('Отправить запрос')} busy={phase === 'sending'} onPress={() => { void send(); }} style={styles.button} />
        </View>
      )}
    </Sheet>
  );
}

/** Under an error while signed out: the same sheet, with the error in the letter. */
export function SignedOutHelp({ login, trouble }: { login: string; trouble: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return <>
    <Button variant="link" label={t('Написать в поддержку')} onPress={() => setOpen(true)} style={styles.help} />
    <ForgotPasswordSheet visible={open} login={login} trouble={trouble} onClose={() => setOpen(false)} />
  </>;
}

const styles = StyleSheet.create({
  help: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  body: { gap: 12, paddingBottom: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  title: { fontSize: 18, lineHeight: 24, flexShrink: 1 },
  text: { fontSize: 15, lineHeight: 21 },
  labelled: { gap: 6 },
  label: { fontSize: 13, lineHeight: 18 },
  quote: { borderLeftWidth: 2, paddingLeft: 12, paddingVertical: 2 },
  quoteText: { fontSize: 15, lineHeight: 22 },
  error: { fontSize: 15, lineHeight: 22, flexShrink: 1 },
  button: { marginTop: 4 }
});
