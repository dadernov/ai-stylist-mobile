import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, Linking, Platform, StyleSheet, Text, TextInput, TextInputProps, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormScrollView } from '../components/ui/FormScrollView';
import { PillButton } from '../components/ui/PillButton';
import { FadeInView } from '../components/ui/FadeInView';
import { PaperName, ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../constants/ThemeContext';
import { LANGUAGES, useLanguage, useT } from '../constants/i18n';
import { AppPressable } from '../components/AppPressable';
import { ChoiceSheet } from '../components/SettingsRows';
import { GroundProvider, PAPER_FADE_MS, useGround } from '../components/studio/PaperBackdrop';
import { useStudioPaper } from '../components/studio/StudioBackdrop';
import { Wordmark, WORDMARK_BASELINE, WORDMARK_CAP_TOP, WORDMARK_RATIO } from '../components/studio/Wordmark';
import { onPaper } from '../components/studio/paper';
import { font, hand, INK_FAINT, serif, sheetFill, useReducedMotion } from '../components/studio/studio';
import { registerAccount, signIn, Session } from '../services/auth';
import { privacyUrl } from '../constants/ai';
import { COVER_DWELL_MS, coverCycles, coverLayout, mastheadInk, nextLook } from './authCover';

type Mode = 'signIn' | 'register';
type Field = 'login' | 'password';

type AuthScreenProps = {
  onAuthenticated: (session: Session) => void;
  /** Registration on a new phone; sign-in after a sign-out or with an account used here before (App: SessionGate). */
  initialMode?: Mode;
  /** Раньше вход был по телефону; таким людям нужно объяснить, почему их спрашивают снова. */
  returning?: boolean;
  /** A problem the app met outside the form (a sign-out, the device's data): said on the sheet, where it can be read on any paper. */
  notice?: string;
};

/**
 * The cover's looks, as on the site: the same AI-generated model in the same pose, re-dressed by the try-on, each on
 * the paper Task 1 chose for it (redesign-assets/looks/manifest.json). Only the outfit changes between them.
 */
const LOOKS: { id: string; paper: PaperName; source: number }[] = [
  { id: 'emerald', paper: 'peony', source: require('../../assets/redesign/cover-emerald.png') },
  { id: 'red', paper: 'sky', source: require('../../assets/redesign/cover-red.png') },
  { id: 'blazer', paper: 'cobalt', source: require('../../assets/redesign/cover-blazer.png') }
];
const WORDMARK = { ratio: WORDMARK_RATIO, capTop: WORDMARK_CAP_TOP, baseline: WORDMARK_BASELINE };
const NATIVE = Platform.OS !== 'web';

export function AuthScreen({ onAuthenticated, initialMode = 'register', returning = false, notice }: AuthScreenProps) {
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const { colors: c, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { lang, setLang } = useLanguage();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [mode, setMode] = useState<Mode>(returning ? 'register' : initialMode);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState<Field | null>(null);

  const submit = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setError('');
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

  const fill = sheetFill(isDark);
  const field = (name: Field): Partial<TextInputProps> & { focused: boolean } => ({
    focused: focused === name, onFocus: () => setFocused(name), onBlur: () => setFocused(current => (current === name ? null : current))
  });

  return (
    // App draws the paper (StudioBackdrop) behind the safe area: under the clock it is the cover's own paper.
    <View style={styles.root}>
      <FormScrollView contentContainerStyle={styles.scroll}>
        <Cover still={focused !== null || languageOpen} busy={busy} />

        {/* The form on a white sheet (raised black in the dark theme): its text and pills take the page's colours. */}
        <GroundProvider paper={null}>
          <View style={[styles.sheet, { backgroundColor: fill }]}>
            {Platform.OS === 'ios' ? <View pointerEvents="none" style={[styles.overscroll, { backgroundColor: fill }]} /> : null}
            <View style={styles.titleRow}>
              {/* One line: on a narrow phone (or with large text) the serif shrinks to fit beside the language pill. */}
              <Text accessibilityRole="header" style={[serif('light'), styles.title, { color: c.text }]}
                numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t(mode === 'register' ? 'Регистрация' : 'Вход')}</Text>
              {/* The phone's language is on from the start; the small pill changes it before anything else is asked. */}
              <PillButton variant="secondary" size="sm" label={lang.toUpperCase()} accessibilityLabel={t('Язык')} onPress={() => setLanguageOpen(true)} />
            </View>
            <Text style={[font('regular'), styles.subtitle, { color: c.muted }]}>{t(returning
              ? 'Вход по SMS больше не используется. Заведи логин и пароль — гардероб и образы останутся на месте.'
              : 'Логин и пароль, чтобы сохранять гардероб и образы.')}</Text>

            <FadeInView key={mode} style={styles.form}>
              <LineField
                label={t('Логин')}
                placeholder="sasha"
                value={login}
                onChangeText={setLogin}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="username"
                returnKeyType="done"
                onSubmitEditing={Keyboard.dismiss}
                {...field('login')}
              />
              <LineField
                label={t('Пароль')}
                placeholder="••••••••"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                textContentType={mode === 'register' ? 'newPassword' : 'password'}
                returnKeyType="done"
                onSubmitEditing={submit}
                hint={mode === 'register' ? t('Не короче 8 символов.') : undefined}
                {...field('password')}
              />

              {/* The form's own error first: it is the newer. */}
              {error || notice ? <Text accessibilityRole="alert" style={[font('medium'), styles.error, { color: c.danger }]}>{error || notice}</Text> : null}

              <PillButton label={t(mode === 'register' ? 'Создать аккаунт' : 'Войти')} onPress={submit} busy={busy} style={styles.submit} />
              {mode === 'register' && <AppPressable accessibilityRole="link" onPress={() => { void Linking.openURL(privacyUrl()).catch(() => {}); }}>
                <Text style={[font('regular'), styles.legal, { color: c.muted }]}>
                  {t('Создавая аккаунт, ты принимаешь')} <Text style={[font('medium'), styles.legalLink, { color: c.text }]}>{t('политику конфиденциальности')}</Text>.
                </Text>
              </AppPressable>}

              <AppPressable
                onPress={() => { setMode(mode === 'register' ? 'signIn' : 'register'); setError(''); }}
                accessibilityRole="button"
                style={styles.switchPress}
              >
                <Text style={[font('medium'), styles.switch, { color: c.text }]}>
                  {t(mode === 'register' ? 'Уже есть аккаунт — войти' : 'Нет аккаунта — зарегистрироваться')}
                </Text>
              </AppPressable>
            </FadeInView>
          </View>
        </GroundProvider>
      </FormScrollView>
      {/* The sheet runs on under the home indicator. */}
      {insets.bottom > 0 ? <View pointerEvents="none" style={[styles.skirt, { height: insets.bottom, bottom: -insets.bottom, backgroundColor: fill }]} /> : null}
      <ChoiceSheet visible={languageOpen} title={t('Язык')} options={LANGUAGES.map(item => ({ value: item.code, label: item.label }))} value={lang}
        onChoose={code => { setLang(code); setLanguageOpen(false); }} onClose={() => setLanguageOpen(false)} />
    </View>
  );
}

/** A field written on a line, as on a printed form: its name above, the line darkening while it is being filled in. */
function LineField({ label, hint, focused, ...input }: TextInputProps & { label: string; hint?: string; focused: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const { colors: c } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[font('medium'), styles.label, { color: focused ? c.text : c.muted }]}>{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        placeholderTextColor={INK_FAINT}
        style={[font('regular'), styles.input, { color: c.text, borderBottomColor: focused ? c.text : INK_FAINT }]}
      />
      {hint ? <Text style={[font('regular'), styles.hint, { color: c.muted }]}>{hint}</Text> : null}
    </View>
  );
}

/**
 * The cover: full-bleed paper, the TryLook masthead across the top and the model in front of it, her head over the
 * letters. Every 3.5 s she is re-dressed: the next outfit comes up under the old one as it fades, the masthead takes
 * the new paper's colour and the paper behind cross-fades (App's backdrop). Still under reduced motion, while the
 * person types, and while the form waits for the server.
 */
function Cover({ still, busy }: { still: boolean; busy: boolean }) {
  const t = useT();
  const { lang } = useLanguage();
  const reduced = useReducedMotion();
  const ground = useGround();
  const window = useWindowDimensions();
  const [box, setBox] = useState({ width: window.width, height: 0 });
  const [look, setLook] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const ready = useRef(LOOKS.map(() => false));
  const fades = useRef(LOOKS.map((_, index) => new Animated.Value(index === 0 ? 1 : 0))).current;
  const entrance = useRef(new Animated.Value(0)).current;
  useStudioPaper(LOOKS[look].paper);

  const cycles = coverCycles({ reduced, looks: LOOKS.length, typing: still, busy });
  useEffect(() => {
    if (!cycles) return;
    const timer = setTimeout(() => {
      const next = nextLook(look, ready.current);
      if (next === look) { setTick(value => value + 1); return; }
      setLeaving(look);
      setLook(next);
    }, COVER_DWELL_MS);
    return () => clearTimeout(timer);
  }, [cycles, look, tick]);

  // A dissolve, not a cross-fade: the new outfit rises under the old one, which fades on top. The face is the same in
  // every look, so it never thins out; only the clothes change. Both run with the paper's fade, on the native side.
  useEffect(() => {
    if (leaving === null) return;
    const incoming = fades[look];
    const outgoing = fades[leaving];
    const run = Animated.parallel([
      Animated.timing(incoming, { toValue: 1, duration: PAPER_FADE_MS, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      Animated.timing(outgoing, { toValue: 0, duration: PAPER_FADE_MS, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE })
    ]);
    run.start(({ finished }) => { if (finished) setLeaving(null); });
    return () => run.stop();
  }, [look, leaving]);

  const loaded = (index: number) => {
    ready.current[index] = true;
    if (index === 0) Animated.timing(entrance, { toValue: 1, duration: reduced ? 0 : 420, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  };
  // The look going away stays on top while it fades; the one coming in stands right under it.
  const layer = (index: number) => (index === leaving ? 2 : index === look ? 1 : 0);

  const { mast, figure, note } = coverLayout(box.width, WORDMARK);
  // The remark is written only where the sheet leaves room for it, and only in a script Bad Script has: set in a plain
  // face, Chinese would read as a label on the cover rather than a word in the stylist's hand.
  const noteFits = box.height > note.top + note.height + 12 && lang !== 'zh';
  const statusStyle = ground.paper ? (onPaper(ground.paper).isDark ? 'light' : 'dark') : ground.isDark ? 'light' : 'dark';

  return (
    <View style={[stylesCover.cover, { minHeight: figure.top + figure.height * 0.36 }]}
      onLayout={event => { const { width, height } = event.nativeEvent.layout; setBox(prev => (prev.width === width && prev.height === height ? prev : { width, height })); }}>
      <StatusBar style={statusStyle} />
      <View style={[stylesCover.layer, mast]} accessible accessibilityRole="image" accessibilityLabel="TryLook">
        {LOOKS.map((item, index) => (
          <Animated.View key={item.id} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
            style={[StyleSheet.absoluteFill, { opacity: fades[index], zIndex: layer(index) }]}>
            <Wordmark width={mast.width} color={mastheadInk(item.paper)} />
          </Animated.View>
        ))}
      </View>
      <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
        style={[stylesCover.layer, figure, { opacity: entrance }]}>
        {LOOKS.map((item, index) => (
          <Animated.Image key={item.id} source={item.source} resizeMode="contain" fadeDuration={0} onLoad={() => loaded(index)}
            style={[StyleSheet.absoluteFill, { width: figure.width, height: figure.height, opacity: fades[index], zIndex: layer(index) }]} />
        ))}
      </Animated.View>
      {noteFits ? (
        <Text importantForAccessibility="no" accessibilityElementsHidden numberOfLines={2}
          style={[hand(), stylesCover.note, { left: note.left, top: note.top, width: note.width, fontSize: note.fontSize, lineHeight: note.fontSize * 1.25, color: ground.ink }]}>
          {t('тебе идёт')}
        </Text>
      ) : null}
    </View>
  );
}

const stylesCover = StyleSheet.create({
  cover: { flexGrow: 1, overflow: 'hidden' },
  layer: { position: 'absolute' },
  note: { position: 'absolute', transform: [{ rotate: '-7deg' }] }
});

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 22, paddingTop: 22, paddingBottom: 10 },
  overscroll: { position: 'absolute', left: 0, right: 0, top: '100%', height: 600 },
  skirt: { position: 'absolute', left: 0, right: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flexShrink: 1, fontSize: 34, lineHeight: 40, letterSpacing: -0.4 },
  subtitle: { fontSize: 15, lineHeight: 22, marginTop: 6 },
  form: { gap: 12, marginTop: 16 },
  field: { gap: 2 },
  label: { fontSize: 13, lineHeight: 18 },
  input: { fontSize: 17, paddingHorizontal: 0, paddingTop: 8, paddingBottom: 9, borderBottomWidth: 1, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : {}) },
  hint: { fontSize: 12, lineHeight: 16, marginTop: 6 },
  error: { fontSize: 13, lineHeight: 18 },
  submit: { marginTop: 6 },
  legal: { fontSize: 12, lineHeight: 17 },
  legalLink: { textDecorationLine: 'underline' },
  switchPress: { minHeight: 44, justifyContent: 'center' },
  switch: { fontSize: 15, lineHeight: 20 }
});
