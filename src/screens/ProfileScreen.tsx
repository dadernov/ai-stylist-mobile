import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePhotoPicker } from '../components/usePhotoPicker';
import { PhotoSource, PhotoSourcePicker } from '../components/PhotoSourcePicker';
import { useTheme } from '../constants/ThemeContext';
import { LANGUAGES, useLanguage, useT } from '../constants/i18n';
import { Gender } from '../types/profile';
import { SettingSwitch, StylePreferencesFields } from '../components/StylePreferencesFields';
import { ChoiceSheet, SectionTitle, SegmentSwitch, SettingsPanel, SettingsRow } from '../components/SettingsRows';
import { MorningLookSettings } from '../components/MorningLookSettings';
import { MorningControl } from '../components/useMorningLook';
import { PhotoAdvice } from '../components/PhotoAdvice';
import { PhotoGuide } from '../components/PhotoGuide';
import { ProductHelp } from '../components/ProductHelp';
import { useTryOnJobs } from '../components/TryOnJobsContext';
import { BackstagePass } from '../components/profile/BackstagePass';
import { exitCount } from '../components/stage/exits';
import { useStageScene } from '../components/stage/StageBackdrop';
import { useStageColors } from '../components/stage/tokens';
import { font } from '../components/studio/studio';
import { StageButton } from '../components/stage/StageButton';
import { useStylistTips } from '../components/stage/StylistLine';
import { ConsentSheet } from '../components/profile/ConsentSheet';
import { usePlan } from '../components/beta/PlanContext';
import { planExhausted, planLines } from '../domain/plan';
import { MoreTryonsAction, useMoreTryons } from '../components/beta/MoreTryons';
import { localeFor } from '../constants/i18n';
import { MessageCircle } from 'lucide-react-native';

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
  /** The beta's support window (App: onSupport with this screen). */
  onSupport: () => void;
  /** The beta welcome again («О бете»). */
  onAboutBeta: () => void;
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
 * «Профиль» = the backstage pass, kept calm. The pass hangs on its lanyard from the top of the screen (BackstagePass): the
 * try-on photo as its portrait, the name, how many try-ons in words. Under it a plain list on hairlines: the photo, the
 * theme («Тёмная / Светлая»), the language, the style settings, the help and the data; signing out and deleting the account
 * at the very bottom as labelled rows (deleting with the tally dot and App's confirmation).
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
  onSupport,
  onAboutBeta,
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
  const [languageOpen, setLanguageOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  // The try-ons left: asked again each time Profile opens, so the pass is never a try-on behind.
  const { plan, refresh } = usePlan();
  useEffect(() => { refresh(); }, [refresh]);
  const allowance = useMemo(() => (plan ? planLines(plan, t, localeFor(lang)) : null), [plan, t, lang]);
  // Nothing left in the beta: «Запросить ещё примерки» is the screen's one filled button, the support window under it.
  const more = useMoreTryons(planExhausted(plan) ? plan : null, 'profile');
  const asking = more.status !== 'none';
  const { pickPhoto, cropModal } = usePhotoPicker();
  const stylistTips = useStylistTips();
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
      <ChoiceSheet visible={languageOpen} title={t('Язык')} options={LANGUAGES.map(item => ({ value: item.code, label: item.label }))} value={lang}
        onChoose={code => { setLang(code); setLanguageOpen(false); }} onClose={() => setLanguageOpen(false)} />
      {helpOpen ? <ProductHelp onClose={() => setHelpOpen(false)} /> : null}
      <PhotoSourcePicker visible={sourceOpen} onClose={() => setSourceOpen(false)} onSelect={source => void handlePickModel(source)} />
      {cropModal}
      <ConsentSheet visible={consentOpen} login={contact} onClose={() => setConsentOpen(false)} />

      <Animated.ScrollView style={{ marginTop: -pull, marginHorizontal: -SCREEN_SIDE }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        scrollEventThrottle={16} onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: NATIVE })}>
        {/* A length of strap shows under the clock, so the pass reads as hanging from it. */}
        <View style={{ paddingTop: insets.top + STRAP_SHOWN }} onLayout={event => setPassBottom(event.nativeEvent.layout.height)}>
          {/* The portrait is only a picture (a tap does nothing): the photo is changed in «Фото для примерки» below. */}
          <BackstagePass name={name} portraitUri={portrait}
            tryOns={exits} topInset={insets.top + STRAP_SHOWN} screenWidth={width} show={isDark} allowance={allowance} />
        </View>

        <View style={styles.page}>
          {/* The closed beta: the one filled button of the screen, right under the pass (the request for more try-ons
              takes its place once they ran out). */}
          {asking ? <MoreTryonsAction more={more} /> : null}
          <StageButton icon={MessageCircle} variant={asking ? 'secondary' : 'primary'} label={t('Написать в поддержку')} onPress={onSupport}
            style={asking ? styles.afterRequest : undefined} />

          <SettingsPanel>
            <SettingsRow title={t('Фото для примерки')} value={t(modelUri ? 'Сменить фото' : 'Добавить фото')} onPress={() => setSourceOpen(true)}
              accessibilityLabel={t(modelUri ? 'Сменить фото' : 'Добавить фото')} />
            {modelUri ? <PhotoAdvice uri={modelUri} /> : null}
            <SettingsRow title={t('Тема')} right={
              <SegmentSwitch accessibilityLabel={t('Тема')} value={mode} onChange={setMode}
                options={[{ value: 'dark', label: t('Тёмная') }, { value: 'light', label: t('Светлая') }]} />
            } />
            <SettingsRow title={t('Язык')} value={LANGUAGES.find(item => item.code === lang)?.label} onPress={() => setLanguageOpen(true)} />
          </SettingsPanel>

          {/* What the ideas take into account (Пол, the beauty tips, the morning look): named for what it does. */}
          <SettingsPanel title={t('Идеи под тебя')}>
            <StylePreferencesFields gender={gender} beautyAdvice={beautyAdvice} onGenderChange={onGenderChange} onBeautyChange={onBeautyChange} />
            {/* The stylist's one short line on «Образ дня» and the result: off until turned on, kept per account. */}
            <SettingsRow title={t('Советы стилиста')} hint={t('Одна короткая фраза к образу: по погоде, вещам и оценке')} right={
              <SettingSwitch accessibilityLabel={t('Советы стилиста')} value={stylistTips.enabled} onValueChange={stylistTips.setEnabled} />
            } />
            <MorningLookSettings morning={morning} />
          </SettingsPanel>

          <View style={styles.section}>
            <SectionTitle>{t('Как снять фото')}</SectionTitle>
            <Text style={[font('regular'), styles.note, { color: c.soft }]}>
              {t('Встань в полный рост, лицом к камере, руки чуть в стороны. Лучше всего — облегающая одежда: лосины или шорты и топ, спортивная форма. Тогда примерка точно повторит твою фигуру.')}
            </Text>
            {modelUri ? null : <View style={styles.guide}><PhotoGuide /></View>}
            <Text style={[font('regular'), styles.note, { color: c.soft }]}>
              {t('Хороший свет, без объёмной верхней одежды и сумок. Фото нужно только для примерки и не попадает в общий доступ.')}
            </Text>
          </View>

          <SettingsPanel title={t('Справка и данные')}>
            <SettingsRow title={t('О бете')} hint={t('Что это и как нам помочь')} onPress={onAboutBeta} />
            <SettingsRow title={t('Как это работает')} onPress={() => setHelpOpen(true)} />
            <SettingsRow title={t('Политика конфиденциальности')} hint={t('Какие данные обрабатываются и где')} onPress={onOpenPrivacy} />
            <SettingsRow title={t('Согласие на обработку фото ИИ')} hint={t('Посмотреть условия или отозвать разрешение')} onPress={() => setConsentOpen(true)} />
          </SettingsPanel>

          {/* At the very bottom, labelled rows. «Выход» alone would read as an exit onto the runway: the row says what it does. */}
          <SettingsPanel>
            <SettingsRow title={t('Выйти из аккаунта')} chevron={false} onPress={onLogout} />
            <SettingsRow danger title={t('Удалить аккаунт')} hint={t('Удалит аккаунт и все данные без возможности восстановления')} onPress={onDeleteAccount} />
          </SettingsPanel>
        </View>
      </Animated.ScrollView>
      {insets.top > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.scrim, { top: -pull, height: insets.top, left: -SCREEN_SIDE, right: -SCREEN_SIDE, backgroundColor: c.ground, opacity: scrim }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: 28 },
  page: { paddingHorizontal: 20, paddingTop: 28, gap: 26 },
  // Under «Запросить ещё примерки»: the two buttons read as one group.
  afterRequest: { marginTop: -14 },
  section: { gap: 10 },
  note: { fontSize: 13, lineHeight: 18 },
  guide: { paddingVertical: 6 },
  scrim: { position: 'absolute' }
});
