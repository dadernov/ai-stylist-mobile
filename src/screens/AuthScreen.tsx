import type { ScrollViewInstance } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { Image, Keyboard, Linking, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import { FormScrollView } from '../components/ui/FormScrollView';
import { LANGUAGES, useLanguage, useT } from '../constants/i18n';
import { AppPressable } from '../components/AppPressable';
import { ChoiceSheet } from '../components/SettingsRows';
import { Backdrop } from '../components/kit/Backdrop';
import { Button } from '../components/kit/Button';
import { FadeInView } from '../components/kit/FadeInView';
import { Notice } from '../components/kit/Notice';
import { Segmented } from '../components/kit/Segmented';
import { TextField } from '../components/kit/TextField';
import { Tile } from '../components/kit/Tile';
import { Wordmark } from '../components/kit/Wordmark';
import { useReducedMotion } from '../components/kit/motion';
import { usePalette } from '../components/kit/palette';
import { display, font, titleBox } from '../components/kit/text';
import { RADIUS, TYPE } from '../constants/theme';
import { registerAccount, signIn, Session } from '../services/auth';
import { privacyUrl } from '../constants/ai';
import { checkCredentials, CredentialField } from '../domain/credentials';
import { ForgotPasswordSheet, SignedOutHelp } from '../components/auth/ForgotPassword';

// A few garments as the wardrobe shows them (made by AI for the app), so the first screen says what it is about.
const SAMPLE = [require('../../assets/sample/wardrobe/sweater.png'), require('../../assets/sample/wardrobe/skirt.png'), require('../../assets/sample/wardrobe/boots.png')];

type Mode = 'signIn' | 'register';
type Field = 'login' | 'password';

type AuthScreenProps = {
  onAuthenticated: (session: Session) => void;
  /** Registration on a new phone; sign-in after a sign-out or with an account used here before (App: SessionGate). */
  initialMode?: Mode;
  /** Раньше вход был по телефону; таким людям нужно объяснить, почему их спрашивают снова. */
  returning?: boolean;
  /** A problem the app met outside the form (a sign-out, the device's data): said in the form. */
  notice?: string;
};

/**
 * «Вход»: the wordmark and the language at the top, what the app is in three short lines, and under it the form: «Вход» and
 * «Регистрация» switch it in place (nothing moves), two fields, the one button. The keyboard keeps the field and the button
 * above it.
 */
export function AuthScreen({ onAuthenticated, initialMode = 'register', returning = false, notice }: AuthScreenProps) {
  const t = useT();
  const c = usePalette();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const { lang, setLang } = useLanguage();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [mode, setMode] = useState<Mode>(returning ? 'register' : initialMode);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  // The field the form's own problem is about: its frame takes the accent.
  const [wrong, setWrong] = useState<CredentialField | null>(null);
  const [reveal, setReveal] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  // A notice from outside the form (a sign-out, the device's data) stands until the person starts typing.
  const [noticeSeen, setNoticeSeen] = useState(false);
  useEffect(() => { setNoticeSeen(false); }, [notice]);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const typing = useRef(false);

  const submit = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setError('');
    setWrong(null);
    // The rules are checked here first: a login with a space or a short password never goes to the server.
    const problem = checkCredentials(mode, login, password);
    if (problem) { setError(t(problem.message)); setWrong(problem.field); return; }
    setBusy(true);
    try {
      // No name is asked: the greeting falls back to the login, and the server keeps the field empty.
      const session = mode === 'register'
        ? await registerAccount(login.trim(), password, '')
        : await signIn(login.trim(), password);
      onAuthenticated(session);
    } catch (problem: any) {
      setError(problem?.message || t('Не удалось войти. Попробуй ещё раз.'));
    } finally {
      setBusy(false);
    }
  };

  // With the keyboard up the stage scrolls away: the form's end (the field, the button) stands right above the keys.
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      if (typing.current) scroll.current?.scrollToEnd({ animated: !reduced });
    });
    return () => shown.remove();
  }, [reduced]);

  const register = mode === 'register';
  const problem = error || (noticeSeen ? '' : notice);
  const choose = (next: Mode) => { if (next !== mode) { setMode(next); setError(''); setWrong(null); } };
  const edit = (set: (value: string) => void, which: Field) => (value: string) => {
    set(value); setNoticeSeen(true);
    if (wrong === which) { setWrong(null); setError(''); }
  };

  const small = height < 700;
  // The garments need about 780 pt with the form in view.
  const roomy = height >= 780;
  const F = width < 360 ? 30 : small ? 34 : 42;
  const focus = { onFocus: () => { typing.current = true; }, onBlur: () => { typing.current = false; } };

  return (
    <Backdrop>
      <StatusBar style={c.isDark ? 'light' : 'dark'} />
      <FormScrollView ref={scroll} contentContainerStyle={[styles.page, { paddingHorizontal: width < 360 ? 18 : 24, paddingTop: small ? 8 : 12, paddingBottom: 12 }]}>
        <View style={styles.top}>
          <Wordmark width={96} />
          <Button size="sm" variant="secondary" label={LANGUAGES.find(item => item.code === lang)?.label || lang} accessibilityLabel={t('Язык')} onPress={() => setLanguageOpen(true)} />
        </View>
        <FadeInView style={[styles.hero, { paddingVertical: small ? 18 : 24 }]}>
          {roomy ? (
            <View style={styles.sample} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {SAMPLE.map((piece, at) => (
                <FadeInView key={at} delay={90 * at} style={styles.sampleCell}>
                  <Tile radius={RADIUS.card} style={styles.sampleTile}><Image source={piece} resizeMode="contain" fadeDuration={0} style={styles.samplePicture} /></Tile>
                </FadeInView>
              ))}
            </View>
          ) : null}
          <Text accessibilityRole="header" style={[display(), titleBox(F, t('Твоя одежда.')), { color: c.ink }]}>
            {[t('Твоя одежда. Твоё фото.').replace(/([.。])\s*(?=\S)/, '$1\n'), t('Твои образы.')].join('\n')}
          </Text>
        </FadeInView>
        {/* Only the people who signed in by SMS before need a word of why they are asked again. */}
        {returning ? <Text style={[font('regular'), styles.lead, { color: c.soft }]}>
          {t('Вход по SMS больше не используется. Заведи логин и пароль — гардероб и образы останутся на месте.')}</Text> : null}
        <Segmented options={[{ value: 'signIn', label: t('Вход') }, { value: 'register', label: t('Регистрация') }]} value={mode} onChange={choose} />
        <View style={styles.fields}>
          <TextField label={t('Логин')} value={login} onChangeText={edit(setLogin, 'login')} invalid={wrong === 'login'} autoCapitalize="none" autoCorrect={false}
            textContentType="username" returnKeyType="done" onSubmitEditing={Keyboard.dismiss} {...focus} />
          <TextField label={t('Пароль')} value={password} onChangeText={edit(setPassword, 'password')} invalid={wrong === 'password'} secureTextEntry={!reveal}
            autoCapitalize="none" autoCorrect={false} textContentType={register ? 'newPassword' : 'password'} returnKeyType="done" onSubmitEditing={submit} {...focus}
            right={<AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t(reveal ? 'Скрыть пароль' : 'Показать пароль')}
              accessibilityState={{ checked: reveal }} onPress={() => setReveal(value => !value)} style={styles.eye}>
              {reveal ? <EyeOff size={20} strokeWidth={1.75} color={c.soft} /> : <Eye size={20} strokeWidth={1.75} color={c.soft} />}
            </AppPressable>} />
        </View>
        {/* Under the password: registration's rules; at sign-in «Забыл пароль?» in the same room, so switching moves nothing. */}
        <View style={styles.under}>
          {register ? <Text style={[TYPE.caption, { color: c.soft }]}>{t('Логин — латиница, цифры, точка, дефис или подчёркивание, от 3 символов. Пароль — от 8.')}</Text>
            : <Button variant="link" label={t('Забыл пароль?')} onPress={() => setForgotOpen(true)} style={styles.forgot} />}
        </View>
        {problem ? <Notice style={styles.problem}>{problem}</Notice> : null}
        {/* Not the form's own rules: the server or the network. */}
        {error && !wrong ? <View style={styles.problem}><SignedOutHelp login={login} trouble={`${t(register ? 'Не получается создать аккаунт' : 'Не получается войти')}: ${error}`} /></View> : null}
        <Button label={t(register ? 'Создать аккаунт' : 'Войти')} onPress={submit} busy={busy} />
        <View pointerEvents={register ? 'auto' : 'none'} style={{ opacity: register ? 1 : 0 }} accessibilityElementsHidden={!register}
          importantForAccessibility={register ? 'auto' : 'no-hide-descendants'}>
          <AppPressable accessibilityRole="link" onPress={() => { void Linking.openURL(privacyUrl()).catch(() => {}); }} style={styles.legalPress}>
            <Text style={[TYPE.caption, { color: c.soft }]}>
              {t('Создавая аккаунт, ты принимаешь')} <Text style={[font('medium'), styles.legalLink, { color: c.ink }]}>{t('политику конфиденциальности')}</Text>.
            </Text>
          </AppPressable>
        </View>
      </FormScrollView>
      <ForgotPasswordSheet visible={forgotOpen} login={login} onClose={() => setForgotOpen(false)} />
      <ChoiceSheet visible={languageOpen} title={t('Язык')} options={LANGUAGES.map(item => ({ value: item.code, label: item.label }))} value={lang}
        onChoose={code => { setLang(code); setLanguageOpen(false); }} onClose={() => setLanguageOpen(false)} />
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // Takes the room a tall phone has left; the form keeps to the thumb's half of the screen.
  hero: { flexGrow: 1, justifyContent: 'center' },
  sample: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  sampleCell: { flex: 1 },
  sampleTile: { aspectRatio: 0.82, alignItems: 'center', justifyContent: 'center' },
  samplePicture: { width: '78%', height: '78%' },
  lead: { fontSize: 15, lineHeight: 22, marginBottom: 14 },
  fields: { gap: 10, marginTop: 14 },
  // The room under the password: the rules (register) or «Забыл пароль?» (sign-in), the same height in both.
  under: { minHeight: 52, justifyContent: 'center' },
  forgot: { alignSelf: 'flex-start' },
  eye: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  problem: { marginBottom: 14 },
  legalPress: { minHeight: 52, justifyContent: 'center' },
  legalLink: { textDecorationLine: 'underline' }
});
