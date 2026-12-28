import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { usePhotoPicker } from '../components/usePhotoPicker';
import { PhotoSource, PhotoSourcePicker } from '../components/PhotoSourcePicker';
import { useTheme } from '../constants/ThemeContext';
import { LANGUAGES, useLanguage, useT } from '../constants/i18n';
import { Gender } from '../types/profile';
import { SettingSwitch, StylePreferencesFields } from '../components/StylePreferencesFields';
import { ChoiceSheet, SectionTitle, SettingsPanel, SettingsRow } from '../components/SettingsRows';
import { MorningLookSettings } from '../components/MorningLookSettings';
import { MorningControl } from '../components/useMorningLook';
import { PhotoAdvice } from '../components/PhotoAdvice';
import { PhotoGuide } from '../components/PhotoGuide';
import { ProductHelp } from '../components/ProductHelp';
import { useTryOnJobs } from '../components/TryOnJobsContext';
import { ProfileCard } from '../components/profile/ProfileCard';
import { finishedLooks } from '../domain/finishedLooks';
import { ScreenTitle } from '../components/kit/ScreenTitle';
import { Segmented } from '../components/kit/Segmented';
import { usePalette } from '../components/kit/palette';
import { useCompactTitle, useHelpRoom } from '../components/beta/HelpPill';
import { font } from '../components/kit/text';
import { Button } from '../components/kit/Button';
import { useStylistTips } from '../components/kit/StylistLine';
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
  /** Kept for the sync; the card shows the try-on photo, which an old account may have only as its avatar. */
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

/**
 * «Профиль»: who this is and the try-ons left (ProfileCard), the way to the support window, then the settings in groups:
 * the photo, the theme and the language; what the ideas take into account; how to take the photo; the help and the data;
 * signing out and deleting the account at the very bottom (deleting with App's confirmation).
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
  const c = usePalette();
  const { lang, setLang } = useLanguage();
  const helpRoom = useHelpRoom();
  const onScroll = useCompactTitle(t('Профиль'));
  const [languageOpen, setLanguageOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  // The try-ons left: asked again each time Profile opens, so the card is never a try-on behind.
  const { plan, refresh } = usePlan();
  useEffect(() => { refresh(); }, [refresh]);
  const allowance = useMemo(() => (plan ? planLines(plan, t, localeFor(lang)) : null), [plan, t, lang]);
  // Nothing left in the beta: «Запросить ещё примерки» is the screen's one filled button, the support window under it.
  const more = useMoreTryons(planExhausted(plan) ? plan : null, 'profile');
  const asking = more.status !== 'none';
  const { pickPhoto, cropModal } = usePhotoPicker();
  const stylistTips = useStylistTips();
  // Camera or gallery, then the cropper: the person's photo keeps its framing step.
  const handlePickModel = async (source: PhotoSource) => {
    const uri = await pickPhoto(source);
    if (uri) onModelChange(uri);
  };

  // How many try-ons are finished, by the journal (none until it has been read).
  const { jobs, ready } = useTryOnJobs();
  const made = useMemo(() => (ready ? finishedLooks(jobs) : null), [jobs, ready]);

  const name = t(displayName) || contact;
  // One photo of the person: the try-on photo is also the portrait (no separate avatar to pick).
  const portrait = modelUri || avatarUri;

  return (
    <View style={styles.container}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ChoiceSheet visible={languageOpen} title={t('Язык')} options={LANGUAGES.map(item => ({ value: item.code, label: item.label }))} value={lang}
        onChoose={code => { setLang(code); setLanguageOpen(false); }} onClose={() => setLanguageOpen(false)} />
      {helpOpen ? <ProductHelp onClose={() => setHelpOpen(false)} /> : null}
      <PhotoSourcePicker visible={sourceOpen} onClose={() => setSourceOpen(false)} onSelect={source => void handlePickModel(source)} />
      {cropModal}
      <ConsentSheet visible={consentOpen} login={contact} onClose={() => setConsentOpen(false)} />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32}>
          <ScreenTitle title={t('Профиль')} style={{ paddingRight: helpRoom }} />
          <ProfileCard name={name} photoUri={portrait} tryOns={made} allowance={plan && allowance ? { plan, ...allowance } : null} />
          {/* The closed beta's support window, quiet: the corner button opens it too. The one filled button here is the
              request for more try-ons, once they ran out. */}
          {asking ? <MoreTryonsAction more={more} /> : null}
          <Button icon={MessageCircle} variant="secondary" label={t('Написать в поддержку')} onPress={onSupport}
            style={asking ? styles.afterRequest : undefined} />

          <SettingsPanel>
            <SettingsRow title={t('Фото для примерки')} value={t(modelUri ? 'Сменить фото' : 'Добавить фото')} onPress={() => setSourceOpen(true)}
              accessibilityLabel={t(modelUri ? 'Сменить фото' : 'Добавить фото')} />
            {modelUri ? <PhotoAdvice uri={modelUri} /> : null}
            <SettingsRow title={t('Тема')} right={
              <Segmented role="radio" size="sm" accessibilityLabel={t('Тема')} value={mode} onChange={setMode}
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

          {/* At the very bottom, labelled rows. */}
          <SettingsPanel>
            <SettingsRow title={t('Выйти из аккаунта')} chevron={false} onPress={onLogout} />
            <SettingsRow danger title={t('Удалить аккаунт')} hint={t('Удалит аккаунт и все данные без возможности восстановления')} onPress={onDeleteAccount} />
          </SettingsPanel>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  // The app's side margin is 16; a card's own shadow needs the scroll view to run edge to edge.
  scroll: { flex: 1, marginHorizontal: -16 },
  page: { paddingHorizontal: 20, paddingBottom: 28, gap: 24 },
  // Under «Запросить ещё примерки»: the two buttons read as one group.
  afterRequest: { marginTop: -12 },
  section: { gap: 10 },
  note: { fontSize: 13, lineHeight: 18 },
  guide: { paddingVertical: 6 }
});
