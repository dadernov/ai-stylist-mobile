import { useMemo, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PhotoViewer } from '../components/ResultKit';
import { usePhotoPicker } from '../components/usePhotoPicker';
import { PhotoSource, PhotoSourcePicker } from '../components/PhotoSourcePicker';
import { useTheme } from '../constants/ThemeContext';
import { LANGUAGES, useLanguage, useT } from '../constants/i18n';
import { Gender } from '../types/profile';
import { SettingSwitch, StylePreferencesFields } from '../components/StylePreferencesFields';
import { ChoiceSheet, SegmentSwitch, SettingsPanel, SettingsRow } from '../components/SettingsRows';
import { MorningLookSettings } from '../components/MorningLookSettings';
import { MorningControl } from '../components/useMorningLook';
import { PhotoAdvice } from '../components/PhotoAdvice';
import { PhotoGuide } from '../components/PhotoGuide';
import { ProductHelp } from '../components/ProductHelp';
import { useTryOnJobs } from '../components/TryOnJobsContext';
import { BackstagePass } from '../components/profile/BackstagePass';
import { seasonCode } from '../components/profile/pass';
import { exitCount } from '../components/stage/exits';
import { ShowNote } from '../components/stage/ShowNote';
import { useStageScene } from '../components/stage/StageBackdrop';
import { useStageColors } from '../components/stage/tokens';
import { font } from '../components/studio/studio';
import { AppPressable } from '../components/AppPressable';

type ProfileScreenProps = {
  displayName: string;
  contact: string;
  authMethod: string;
  /** Kept for the sync; the pass shows the try-on photo, which an old account may have only as its avatar. */
  avatarUri?: string;
  modelUri?: string;
  favoritesCount: number;
  onModelChange: (uri: string) => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
  onOpenPrivacy: () => void;
  onRevokeAiConsent: () => void;
  gender: Gender;
  beautyAdvice: boolean;
  onGenderChange: (gender: Gender) => void;
  onBeautyChange: (enabled: boolean) => void;
  morning: MorningControl;
};

// App lays the screens out 16 pt in from the sides and 12 below the status bar; the pass hangs from above both.
const SCREEN_SIDE = 16;
const SCREEN_TOP = 12;
const NATIVE = Platform.OS !== 'web';
/** How much of the lanyard shows between the status bar and the clip. */
const STRAP_SHOWN = 34;

/**
 * «Профиль» = the backstage pass. The pass hangs on its lanyard from the top of the screen (BackstagePass): the try-on
 * photo as its portrait, the name, the finished try-ons as one big number. Under it a quiet list on hairlines: the
 * photo, the light («Показ / Студия»), the language, the style settings, the help and the data; signing out and
 * deleting the account at the very bottom, as plain words (deleting with the tally dot and App's confirmation).
 */
export function ProfileScreen({
  displayName,
  contact,
  avatarUri,
  modelUri,
  favoritesCount,
  onModelChange,
  onLogout,
  onDeleteAccount,
  onOpenPrivacy,
  onRevokeAiConsent,
  gender,
  beautyAdvice,
  onGenderChange,
  onBeautyChange,
  morning
}: ProfileScreenProps) {
  const t = useT();
  const { mode, setMode, isDark } = useTheme();
  const c = useStageColors();
  const { lang, setLang } = useLanguage();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const { pickPhoto, cropModal } = usePhotoPicker();
  // The pass hangs in the cone of light; the list stands in the dark under it.
  useStageScene({ light: 'spot', floor: 0.6 });

  // Camera or gallery, then the cropper: the person's photo keeps its framing step.
  const handlePickModel = async (source: PhotoSource) => {
    const uri = await pickPhoto(source);
    if (uri) onModelChange(uri);
  };

  // Every finished try-on is an exit onto the runway: the journal's own count (none until it has been read).
  const { jobs, ready } = useTryOnJobs();
  // The pass's big number is the latest exit's (stage/exits: the finished try-ons with their picture).
  const exits = useMemo(() => (ready ? exitCount(jobs) : null), [jobs, ready]);
  const season = useMemo(() => seasonCode(new Date()), []);

  const name = t(displayName) || contact;
  // One photo of the person: the try-on photo is also the pass's portrait (no separate avatar to pick).
  const portrait = modelUri || avatarUri;

  // The pass hangs from under the clock. Once the list scrolls up there, the stage's ground comes back behind the
  // status bar so the rows do not run under it.
  const pull = insets.top + SCREEN_TOP;
  const scrollY = useRef(new Animated.Value(0)).current;
  const [passBottom, setPassBottom] = useState(0);
  const scrim = scrollY.interpolate({ inputRange: [Math.max(0, passBottom - insets.top - 40), Math.max(1, passBottom - insets.top)], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <View style={styles.container}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <PhotoViewer uri={previewUri} onClose={() => setPreviewUri(null)} />
      <ChoiceSheet visible={languageOpen} title={t('Язык')} options={LANGUAGES.map(item => ({ value: item.code, label: item.label }))} value={lang}
        onChoose={code => { setLang(code); setLanguageOpen(false); }} onClose={() => setLanguageOpen(false)} />
      {helpOpen ? <ProductHelp onClose={() => setHelpOpen(false)} /> : null}
      <PhotoSourcePicker visible={sourceOpen} onClose={() => setSourceOpen(false)} onSelect={source => void handlePickModel(source)} />
      {cropModal}

      <Animated.ScrollView style={{ marginTop: -pull, marginHorizontal: -SCREEN_SIDE }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        scrollEventThrottle={16} onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: NATIVE })}>
        {/* A length of strap shows under the clock, so the pass reads as hanging from it. */}
        <View style={{ paddingTop: insets.top + STRAP_SHOWN }} onLayout={event => setPassBottom(event.nativeEvent.layout.height)}>
          {/* The full-length picture opens on a tap on the portrait; with none, the camera or the gallery. */}
          <BackstagePass name={name} login={contact} portraitUri={portrait} onPortraitPress={() => (modelUri ? setPreviewUri(modelUri) : setSourceOpen(true))}
            exits={exits} favorites={favoritesCount} season={season} topInset={insets.top + STRAP_SHOWN} screenWidth={width} show={isDark} />
        </View>

        <View style={styles.page}>
          <SettingsPanel>
            <SettingsRow title={t('Фото для примерки')} value={t(modelUri ? 'Заменить' : 'Добавить')} onPress={() => setSourceOpen(true)}
              accessibilityLabel={t(modelUri ? 'Заменить фото' : 'Добавить фото')} />
            {modelUri ? <PhotoAdvice uri={modelUri} /> : null}
            <SettingsRow title={t('Свет')} right={
              <SegmentSwitch accessibilityLabel={t('Свет')} value={mode} onChange={setMode}
                options={[{ value: 'dark', label: t('Показ') }, { value: 'light', label: t('Студия') }]} />
            } />
            <SettingsRow title={t('Язык')} value={LANGUAGES.find(item => item.code === lang)?.label} onPress={() => setLanguageOpen(true)} />
          </SettingsPanel>

          <SettingsPanel title={t('Стиль')}>
            <StylePreferencesFields gender={gender} beautyAdvice={beautyAdvice} onGenderChange={onGenderChange} onBeautyChange={onBeautyChange} />
            <MorningLookSettings morning={morning} />
          </SettingsPanel>

          <View style={styles.section}>
            <ShowNote tone="faint">{t('Как снять фото')}</ShowNote>
            <Text style={[font('regular'), styles.note, { color: c.soft }]}>
              {t('Встань в полный рост, лицом к камере, руки чуть в стороны. Лучше всего — облегающая одежда: лосины или шорты и топ, спортивная форма. Тогда примерка точно повторит твою фигуру.')}
            </Text>
            {modelUri ? null : <View style={styles.guide}><PhotoGuide /></View>}
            <Text style={[font('regular'), styles.note, { color: c.soft }]}>
              {t('Хороший свет, без объёмной верхней одежды и сумок. Фото нужно только для примерки и не попадает в общий доступ.')}
            </Text>
          </View>

          <SettingsPanel title={t('Справка и данные')}>
            <SettingsRow title={t('Как это работает')} onPress={() => setHelpOpen(true)} />
            <SettingsRow title={t('Политика конфиденциальности')} hint={t('Какие данные обрабатываются и где')} onPress={onOpenPrivacy} />
            <SettingsRow title={t('Согласие на обработку фото ИИ')} hint={t('Посмотреть условия или отозвать разрешение')} onPress={onRevokeAiConsent} />
          </SettingsPanel>

          {/* At the very bottom, plain words. «Выход» alone would read as an exit onto the runway: the row says what it does. */}
          <View style={styles.quiet}>
            <QuietAction label={t('Выйти из аккаунта')} onPress={onLogout} />
            <QuietAction danger label={t('Удалить аккаунт')} hint={t('Удалит аккаунт и все данные без возможности восстановления')} onPress={onDeleteAccount} />
          </View>
        </View>
      </Animated.ScrollView>
      {insets.top > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.scrim, { top: -pull, height: insets.top, left: -SCREEN_SIDE, right: -SCREEN_SIDE, backgroundColor: c.ground, opacity: scrim }]} />
      ) : null}
    </View>
  );
}

/** A last action as plain words: signing out, or deleting the account (with the tally dot; App asks first). */
function QuietAction({ label, hint, danger, onPress }: { label: string; hint?: string; danger?: boolean; onPress: () => void }) {
  const c = useStageColors();
  return (
    <AppPressable haptics accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress} style={styles.quietRow}>
      <View style={styles.quietTitle}>
        {danger ? <View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
        <Text style={[font(danger ? 'medium' : 'regular'), styles.quietLabel, { color: danger ? c.ink : c.soft }]}>{label}</Text>
      </View>
      {hint ? <Text style={[font('regular'), styles.quietHint, { color: c.soft }]}>{hint}</Text> : null}
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: 28 },
  page: { paddingHorizontal: 20, paddingTop: 40, gap: 34 },
  section: { gap: 10 },
  note: { fontSize: 13, lineHeight: 19 },
  guide: { paddingVertical: 6 },
  scrim: { position: 'absolute' },
  quiet: { gap: 4, marginTop: -6 },
  quietRow: { minHeight: 48, justifyContent: 'center', paddingVertical: 6, alignSelf: 'flex-start' },
  quietTitle: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  quietLabel: { flexShrink: 1, fontSize: 15, lineHeight: 20 },
  quietHint: { fontSize: 12, lineHeight: 16, marginTop: 2, paddingLeft: 15 },
  dot: { width: 6, height: 6, borderRadius: 3, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } }
});
