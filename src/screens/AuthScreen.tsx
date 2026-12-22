import type { ScrollViewInstance } from 'react-native';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Keyboard, Linking, Platform, StyleSheet, Text, TextInput, TextInputProps, useWindowDimensions, View } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormScrollView } from '../components/ui/FormScrollView';
import { LANGUAGES, useLanguage, useT } from '../constants/i18n';
import { AppPressable } from '../components/AppPressable';
import { ChoiceSheet } from '../components/SettingsRows';
import { STAGE_IMAGES } from '../components/stage/images';
import { StageButton } from '../components/stage/StageButton';
import { stageColors } from '../components/stage/tokens';
import { Wordmark } from '../components/studio/Wordmark';
import { WORDMARK_METRICS } from '../components/stage/numbers';
import { font, mono, useReducedMotion } from '../components/studio/studio';
import { registerAccount, signIn, Session } from '../services/auth';
import { privacyUrl } from '../constants/ai';
import { houseLayout, REFLECTION_BANDS } from './authLights';
import { checkCredentials, CredentialField } from '../domain/credentials';
import { ForgotPasswordSheet } from '../components/auth/ForgotPassword';

type Mode = 'signIn' | 'register';
type Field = 'login' | 'password';

type AuthScreenProps = {
  onAuthenticated: (session: Session) => void;
  /** Registration on a new phone; sign-in after a sign-out or with an account used here before (App: SessionGate). */
  initialMode?: Mode;
  /** Раньше вход был по телефону; таким людям нужно объяснить, почему их спрашивают снова. */
  returning?: boolean;
  /** A problem the app met outside the form (a sign-out, the device's data): said in the form, with the tally dot. */
  notice?: string;
};

const NATIVE = Platform.OS !== 'web';
/** «Вход» is always the show, whatever the theme: the house is dark until the lights come up on signing in. */
const C = stageColors(true);
/** How long the light takes to come up over the wordmark when the screen opens. */
const LIGHT_UP_MS = 1500;

/**
 * «Вход» = house lights. A black house; as the screen opens the light comes up: a cone onto the floor, a pool on it, the
 * TryLook wordmark standing in it with its reflection on the floor, and one line. Right under it the form: «Вход» and
 * «Регистрация» as two plain words that switch it in place (nothing moves), two squared fields, the one button. The
 * keyboard pushes the stage away and keeps the field and the button above it.
 */
export function AuthScreen({ onAuthenticated, initialMode = 'register', returning = false, notice }: AuthScreenProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const { lang, setLang } = useLanguage();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [mode, setMode] = useState<Mode>(returning ? 'register' : initialMode);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  // The field the form's own problem is about: its frame lights up in the tally red (light, never a fill).
  const [wrong, setWrong] = useState<CredentialField | null>(null);
  const [reveal, setReveal] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  // A notice from outside the form (a sign-out, the device's data) stands until the person starts typing.
  const [noticeSeen, setNoticeSeen] = useState(false);
  useEffect(() => { setNoticeSeen(false); }, [notice]);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState<Field | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const typing = useRef(false);
  typing.current = focused !== null;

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

  const field = (name: Field): Partial<TextInputProps> & { focused: boolean } => ({
    focused: focused === name, onFocus: () => setFocused(name), onBlur: () => setFocused(current => (current === name ? null : current))
  });
  const register = mode === 'register';
  const problem = error || (noticeSeen ? '' : notice);
  const choose = (next: Mode) => { if (next !== mode) { setMode(next); setError(''); setWrong(null); } };
  const edit = (set: (value: string) => void, which: Field) => (value: string) => {
    set(value); setNoticeSeen(true);
    if (wrong === which) { setWrong(null); setError(''); }
  };

  return (
    // The house runs under the clock and the home indicator: the screen is black edge to edge.
    <View style={[styles.root, { marginTop: -insets.top, marginBottom: -insets.bottom }]}>
      <StatusBar style="light" />
      <FormScrollView ref={scroll} contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 18 }]}>
        <House top={insets.top} width={width} height={height} reduced={reduced} onLanguage={() => setLanguageOpen(true)} langCode={lang.toUpperCase()} />

        <View style={[styles.form, { paddingHorizontal: width < 360 ? 18 : 22 }]}>
          {/* Two plain words: the one in the ink is on; the other switches the form in place. */}
          <View accessibilityRole="tablist" style={styles.tabs}>
            {(['signIn', 'register'] as const).map(one => {
              const on = one === mode;
              return (
                <AppPressable key={one} haptics="selection" accessibilityRole="tab" accessibilityState={{ selected: on }}
                  accessibilityLabel={t(one === 'register' ? 'Регистрация' : 'Вход')} onPress={() => choose(one)} style={styles.tab}>
                  <Text style={[font(on ? 'semibold' : 'regular'), styles.tabLabel, { color: on ? C.ink : C.soft }, on ? styles.tabOn : null]} numberOfLines={1}>
                    {t(one === 'register' ? 'Регистрация' : 'Вход')}</Text>
                </AppPressable>
              );
            })}
          </View>
          {/* Only the people who signed in by SMS before need a word of why they are asked again. */}
          {returning ? <Text style={[font('regular'), styles.subtitle, { color: C.soft }]}>
            {t('Вход по SMS больше не используется. Заведи логин и пароль — гардероб и образы останутся на месте.')}</Text> : null}

          <LineField
            label={t('Логин')}
            placeholder={t('Логин')}
            value={login}
            onChangeText={edit(setLogin, 'login')}
            invalid={wrong === 'login'}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="username"
            returnKeyType="done"
            onSubmitEditing={Keyboard.dismiss}
            {...field('login')}
          />
          <LineField
            label={t('Пароль')}
            placeholder={t('Пароль')}
            value={password}
            onChangeText={edit(setPassword, 'password')}
            invalid={wrong === 'password'}
            secureTextEntry={!reveal}
            right={<AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t(reveal ? 'Скрыть пароль' : 'Показать пароль')}
              accessibilityState={{ checked: reveal }} hitSlop={4} onPress={() => setReveal(value => !value)} style={styles.eye}>
              {reveal ? <EyeOff size={20} strokeWidth={1.7} color={C.soft} /> : <Eye size={20} strokeWidth={1.7} color={C.soft} />}
            </AppPressable>}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType={register ? 'newPassword' : 'password'}
            returnKeyType="done"
            onSubmitEditing={submit}
            {...field('password')}
          />
          {/* Under the password: registration's rules; at sign-in «Забыл пароль?» in the same room, so switching moves nothing. */}
          <View style={styles.under}>
            {register ? <Text style={[font('regular'), styles.hint, { color: C.soft }]}>{t('Логин — латиница, цифры, точка, дефис или подчёркивание, от 3 символов. Пароль — от 8.')}</Text>
              : <AppPressable haptics="selection" accessibilityRole="button" onPress={() => setForgotOpen(true)} style={styles.forgot}>
                <Text style={[font('medium'), styles.forgotText, { color: C.ink }]}>{t('Забыл пароль?')}</Text>
              </AppPressable>}
          </View>

          {/* The form's own error first: it is the newer. Said in words, with the tally dot. */}
          {problem ? (
            <View accessibilityRole="alert" style={styles.error}>
              <View style={[styles.errorDot, { backgroundColor: C.tally, shadowColor: C.tally }]} />
              <Text style={[font('medium'), styles.errorText, { color: C.ink }]}>{problem}</Text>
            </View>
          ) : null}

          <StageButton light="show" label={t(register ? 'Создать аккаунт' : 'Войти')} onPress={submit} busy={busy} style={styles.submit} />
          <View pointerEvents={register ? 'auto' : 'none'} style={{ opacity: register ? 1 : 0 }} accessibilityElementsHidden={!register}
            importantForAccessibility={register ? 'auto' : 'no-hide-descendants'}>
            <AppPressable accessibilityRole="link" onPress={() => { void Linking.openURL(privacyUrl()).catch(() => {}); }} style={styles.legalPress}>
              <Text style={[font('regular'), styles.legal, { color: C.soft }]}>
                {t('Создавая аккаунт, ты принимаешь')} <Text style={[font('medium'), styles.legalLink, { color: C.ink }]}>{t('политику конфиденциальности')}</Text>.
              </Text>
            </AppPressable>
          </View>
        </View>
      </FormScrollView>
      <ForgotPasswordSheet visible={forgotOpen} login={login} onClose={() => setForgotOpen(false)} />
      <ChoiceSheet visible={languageOpen} title={t('Язык')} options={LANGUAGES.map(item => ({ value: item.code, label: item.label }))} value={lang}
        onChoose={code => { setLang(code); setLanguageOpen(false); }} onClose={() => setLanguageOpen(false)} />
    </View>
  );
}

/** A squared field: its name as the placeholder (and read out), a hairline box that lights up in the ink while it is filled in. */
function LineField({ label, focused, invalid, right, ...input }: TextInputProps & { label: string; focused: boolean; invalid?: boolean; right?: ReactNode }) {
  return (
    <View style={styles.field}>
      <TextInput
        {...input}
        accessibilityLabel={label}
        placeholderTextColor={C.faint}
        selectionColor={C.ink}
        cursorColor={C.ink}
        keyboardAppearance="dark"
        style={[font('regular'), styles.input, right ? styles.inputWithRight : null, { color: C.ink, borderColor: invalid ? C.tally : focused ? C.ink : C.edge }]}
      />
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

/**
 * The stage above the form: black, then the light comes up (the cone, the pool on the floor, the wordmark lit in it, its
 * reflection), the note and the line. All at once under reduced motion. The language is changed from the corner.
 */
function House({ top, width, height, reduced, onLanguage, langCode }: { top: number; width: number; height: number; reduced: boolean; onLanguage: () => void; langCode: string }) {
  const t = useT();
  const L = houseLayout(width, top, WORDMARK_METRICS, height);
  const light = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { light.setValue(1); return; }
    const run = Animated.timing(light, { toValue: 1, duration: LIGHT_UP_MS, delay: 250, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE });
    run.start();
    return () => run.stop();
  }, [reduced, light]);
  const fade = (from: number, to: number, floor = 0) => light.interpolate({ inputRange: [0, from, to, 1], outputRange: [floor, floor, 1, 1] });
  const { mark, reflection } = L;
  const baseline = mark.height * WORDMARK_METRICS.baseline;
  return (
    <View style={{ height: L.height }}>
      <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { opacity: fade(0, 0.85) }]}>
        <Image source={STAGE_IMAGES.spotCone.source} resizeMode="stretch" fadeDuration={0} style={{ position: 'absolute', ...L.cone }} />
      </Animated.View>
      <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { opacity: fade(0.3, 1) }]}>
        <Image source={STAGE_IMAGES.floorPool.source} resizeMode="stretch" fadeDuration={0} style={{ position: 'absolute', ...L.pool }} />
        <Image source={STAGE_IMAGES.floorPool.source} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: L.pool.left + L.pool.width * 0.2, top: L.pool.top + L.pool.height * 0.25, width: L.pool.width * 0.6, height: L.pool.height * 0.5, opacity: 0.7 }} />
      </Animated.View>

      <Animated.View style={{ position: 'absolute', left: mark.left, top: mark.top, opacity: fade(0.1, 0.75) }}>
        <Wordmark width={mark.width} color={C.ink} />
      </Animated.View>
      {/* The reflection on the glossy floor: the wordmark mirrored about its baseline, in bands that fade away. */}
      <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
        style={{ position: 'absolute', left: mark.left, top: reflection.top, width: mark.width, height: reflection.height, opacity: fade(0.3, 1) }}>
        {Array.from({ length: REFLECTION_BANDS }, (_, i) => (
          <View key={i} style={{ position: 'absolute', left: 0, top: i * reflection.band, width: mark.width, height: reflection.band, overflow: 'hidden',
            opacity: 0.22 * Math.pow(1 - (i + 0.5) / REFLECTION_BANDS, 1.4) }}>
            <View style={{ position: 'absolute', left: 0, top: baseline - mark.height - i * reflection.band, width: mark.width, height: mark.height, transform: [{ scaleY: -1 }] }}>
              <Wordmark width={mark.width} color={C.ink} />
            </View>
          </View>
        ))}
      </Animated.View>

      <Animated.Text style={[font('regular'), styles.line, { top: L.lineTop, left: L.gutter, right: L.gutter, color: 'rgba(242,240,235,0.8)', opacity: fade(0.45, 1) }]}>
        {`${t('Твоя одежда. Твоё фото.')}\n${t('Твои образы.')}`}
      </Animated.Text>

      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Язык')} hitSlop={8} onPress={onLanguage}
        style={[styles.language, { top: top + 8, right: L.gutter, borderColor: C.edge }]}>
        <Text style={[mono(500), styles.languageText, { color: C.ink }]}>{langCode}</Text>
      </AppPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#08080A' },
  scroll: { flexGrow: 1 },
  line: { position: 'absolute', fontSize: 16, lineHeight: 22, textAlign: 'center' },
  language: { position: 'absolute', minWidth: 40, height: 30, borderWidth: 1, borderRadius: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  languageText: { fontSize: 11, lineHeight: 14, letterSpacing: 1.4 },
  form: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  tabs: { flexDirection: 'row', gap: 22, marginBottom: 8 },
  tab: { minHeight: 44, justifyContent: 'center', flexShrink: 1 },
  tabLabel: { fontSize: 17, lineHeight: 22, letterSpacing: -0.1, flexShrink: 1, paddingBottom: 2 },
  // The word that is on: the ink, underlined by a hairline of it.
  tabOn: { textDecorationLine: 'underline' },
  subtitle: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  field: { marginBottom: 10 },
  input: { height: 48, fontSize: 17, paddingHorizontal: 14, paddingVertical: 0, borderWidth: 1, borderRadius: 2, backgroundColor: 'rgba(242,240,235,0.03)',
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : {}) },
  hint: { fontSize: 12, lineHeight: 16 },
  // The room under the password: the rules (register) or «Забыл пароль?» (sign-in), the same height in both.
  under: { minHeight: 34, marginTop: -4, justifyContent: 'center' },
  forgot: { alignSelf: 'flex-start', minHeight: 34, justifyContent: 'center', paddingRight: 12 },
  forgotText: { fontSize: 14, lineHeight: 18, textDecorationLine: 'underline' },
  inputWithRight: { paddingRight: 52 },
  right: { position: 'absolute', right: 2, top: 2, bottom: 2, justifyContent: 'center' },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  error: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 12 },
  errorDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7, shadowOpacity: 0.9, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  errorText: { flexShrink: 1, fontSize: 14, lineHeight: 20 },
  submit: { marginTop: 12 },
  legalPress: { minHeight: 44, justifyContent: 'center' },
  legal: { fontSize: 12, lineHeight: 17 },
  legalLink: { textDecorationLine: 'underline' }
});
