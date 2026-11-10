import { useRef, useState } from 'react';
import { Animated, NativeScrollEvent, NativeSyntheticEvent, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PhotoViewer } from '../components/ResultKit';
import { PersonStanding } from 'lucide-react-native';
import { usePhotoPicker } from '../components/usePhotoPicker';
import { PhotoSource, PhotoSourcePicker } from '../components/PhotoSourcePicker';
import { useTheme } from '../constants/ThemeContext';
import { LANGUAGES, useLanguage, useT } from '../constants/i18n';
import { PaperName, RADII, TYPE } from '../constants/theme';
import { AppPressable } from '../components/AppPressable';
import { PillButton } from '../components/ui/PillButton';
import { Gender } from '../types/profile';
import { SettingSwitch, StylePreferencesFields } from '../components/StylePreferencesFields';
import { ChoiceSheet, SettingsPanel, SettingsRow } from '../components/SettingsRows';
import { MorningLookSettings } from '../components/MorningLookSettings';
import { MorningControl } from '../components/useMorningLook';
import { PhotoAdvice } from '../components/PhotoAdvice';
import { PhotoGuide } from '../components/PhotoGuide';
import { PhotoPrint } from '../components/PhotoPrint';
import { ProductHelp } from '../components/ProductHelp';
import { GroundProvider, PaperSurface } from '../components/studio/PaperBackdrop';
import { onPaper } from '../components/studio/paper';
import { font, serif } from '../components/studio/studio';
import { fitLines } from '../components/studio/studio';

type ProfileScreenProps = {
  displayName: string;
  contact: string;
  authMethod: string;
  /** Kept for the sync; the cover shows the try-on photo, which an old account may have only as its avatar. */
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

/** The header's paper: lilac, the page's own colour in «Обложка» (as the empty covers). */
const HEADER: PaperName = 'lilac';
// App lays the screens out 16 pt in from the sides and 12 below the status bar; the header runs past both to the edges.
const SCREEN_SIDE = 16;
const SCREEN_TOP = 12;
const NATIVE = Platform.OS !== 'web';

export function ProfileScreen({
  displayName,
  contact,
  avatarUri,
  modelUri,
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
  const { mode, setMode, colors: c, isDark } = useTheme();
  const { lang, setLang } = useLanguage();
  const insets = useSafeAreaInsets();
  const narrow = useWindowDimensions().width < 360;
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const [sourceOpen, setSourceOpen] = useState(false);
  const { pickPhoto, cropModal } = usePhotoPicker();

  // Camera or gallery, then the cropper: the person's photo keeps its framing step.
  const handlePickModel = async (source: PhotoSource) => {
    const uri = await pickPhoto(source);
    if (uri) onModelChange(uri);
  };

  const name = t(displayName);
  const paper = onPaper(HEADER);
  // One photo of the person: the try-on photo is also the cover by the name (no separate avatar to pick).
  const portrait = modelUri || avatarUri;
  const coverHeight = narrow ? 116 : 136;

  // The header starts under the clock. Once it has scrolled away, the page's colour comes back behind the status bar so
  // the rows do not run under it; the bar's text follows what is behind it.
  const pull = insets.top + SCREEN_TOP;
  const scrollY = useRef(new Animated.Value(0)).current;
  const [band, setBand] = useState(0);
  const [onHeader, setOnHeader] = useState(true);
  const under = useRef(true);
  const watch = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = event.nativeEvent.contentOffset.y < band - insets.top;
    if (next !== under.current) { under.current = next; setOnHeader(next); }
  };
  const scrim = scrollY.interpolate({ inputRange: [Math.max(0, band - insets.top - 24), Math.max(1, band - insets.top)], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <View style={styles.container}>
      <StatusBar style={onHeader ? (paper.isDark ? 'light' : 'dark') : isDark ? 'light' : 'dark'} />
      <PhotoViewer uri={previewUri} onClose={() => setPreviewUri(null)} />
      <ChoiceSheet visible={languageOpen} title={t('Язык')} options={LANGUAGES.map(item => ({ value: item.code, label: item.label }))} value={lang}
        onChoose={code => { setLang(code); setLanguageOpen(false); }} onClose={() => setLanguageOpen(false)} />
      {helpOpen ? <ProductHelp onClose={() => setHelpOpen(false)} /> : null}
      <PhotoSourcePicker visible={sourceOpen} onClose={() => setSourceOpen(false)} onSelect={source => void handlePickModel(source)} />
      {cropModal}

      <Animated.ScrollView style={{ marginTop: -pull, marginHorizontal: -SCREEN_SIDE }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        scrollEventThrottle={16} onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: NATIVE, listener: watch })}>
        {/* The header: a sheet of lilac paper with the person's photo as a small cover and the name set in the display face. */}
        <View style={[styles.header, { paddingTop: pull + 18 }]} onLayout={event => setBand(event.nativeEvent.layout.height)}>
          <PaperSurface paper={HEADER} />
          <GroundProvider paper={HEADER}>
            <View style={styles.headerRow}>
              {/* The try-on photo is the person every look is put on; the full-length picture opens on tap. */}
              <AppPressable style={styles.print} onPress={() => (modelUri ? setPreviewUri(modelUri) : setSourceOpen(true))}
                accessibilityRole={modelUri ? 'imagebutton' : 'button'} accessibilityLabel={t(modelUri ? 'Фото для примерки' : '+ Добавить фото модели')}>
                {portrait ? <PhotoPrint uri={portrait} height={coverHeight} accessibilityLabel={t('Фото профиля')} /> : (
                  <View style={[styles.empty, { height: coverHeight, width: coverHeight * 0.75 }]}>
                    <PersonStanding size={30} strokeWidth={1.2} color={paper.soft} />
                  </View>
                )}
              </AppPressable>
              <View style={styles.identity}>
                <Text accessibilityRole="header" style={[serif('light'), styles.name, narrow && styles.nameNarrow, { color: paper.ink }]}
                  {...fitLines(name, 2, 0.7)}>{name}</Text>
                <Text style={[font('regular'), styles.login, { color: paper.soft }]} numberOfLines={1}>{contact || t('Контакт не указан')}</Text>
                <PillButton variant="secondary" size="sm" label={t(modelUri ? 'Заменить фото' : 'Добавить фото')} onPress={() => setSourceOpen(true)} style={styles.replace} />
              </View>
            </View>
          </GroundProvider>
        </View>

        <View style={styles.page}>
          <View style={styles.section}>
            <Text accessibilityRole="header" style={[TYPE.sectionTitle, { color: c.text }]}>{t('Фото для примерки')}</Text>
            <Text style={[font('regular'), styles.note, { color: c.muted }]}>
              {t('Встань в полный рост, лицом к камере, руки чуть в стороны. Лучше всего — облегающая одежда: лосины или шорты и топ, спортивная форма. Тогда примерка точно повторит твою фигуру.')}
            </Text>
            {modelUri ? null : <View style={styles.guide}><PhotoGuide /></View>}
            <Text style={[font('regular'), styles.note, { color: c.muted }]}>
              {t('Хороший свет, без объёмной верхней одежды и сумок. Фото нужно только для примерки и не попадает в общий доступ.')}
            </Text>
            {modelUri ? <PhotoAdvice uri={modelUri} /> : null}
          </View>

          <SettingsPanel>
            <StylePreferencesFields gender={gender} beautyAdvice={beautyAdvice} onGenderChange={onGenderChange} onBeautyChange={onBeautyChange} />
            <MorningLookSettings morning={morning} />
          </SettingsPanel>

          <SettingsPanel>
            <SettingsRow title={t('Язык')} value={LANGUAGES.find(item => item.code === lang)?.label} onPress={() => setLanguageOpen(true)} />
            <SettingsRow title={t('Тёмная тема')} right={
              <SettingSwitch accessibilityLabel={t('Тёмная тема')} value={mode === 'dark'} onValueChange={on => setMode(on ? 'dark' : 'light')} />
            } />
            <SettingsRow title={t('Как это работает')} onPress={() => setHelpOpen(true)} />
            <SettingsRow title={t('Политика конфиденциальности')} hint={t('Какие данные обрабатываются и где')} onPress={onOpenPrivacy} />
            <SettingsRow title={t('Согласие на обработку фото ИИ')} hint={t('Посмотреть условия или отозвать разрешение')} onPress={onRevokeAiConsent} />
          </SettingsPanel>

          <SettingsPanel>
            <SettingsRow title={t('Выйти')} accessibilityLabel={t('Выйти из аккаунта')} chevron={false} onPress={onLogout} />
            <SettingsRow danger title={t('Удалить аккаунт')} hint={t('Удалит аккаунт и все данные без возможности восстановления')} onPress={onDeleteAccount} />
          </SettingsPanel>
        </View>
      </Animated.ScrollView>
      {insets.top > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.scrim, { top: -pull, height: insets.top, left: -SCREEN_SIDE, right: -SCREEN_SIDE, backgroundColor: c.background, opacity: scrim }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: 24 },
  header: { paddingHorizontal: 20, paddingBottom: 26 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 18 },
  // A print on the paper: the photo with a thin white border, the corners of a cover.
  print: { borderRadius: RADII.print },
  // No photo yet: a blank print waiting for one.
  empty: { borderRadius: RADII.print, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  identity: { flex: 1, minWidth: 0, paddingBottom: 2 },
  name: { fontSize: 36, lineHeight: 40, letterSpacing: -0.5 },
  nameNarrow: { fontSize: 30, lineHeight: 34 },
  login: { fontSize: 13, lineHeight: 18, marginTop: 4 },
  replace: { alignSelf: 'flex-start', marginTop: 12 },
  page: { paddingHorizontal: 20, paddingTop: 26, gap: 30 },
  section: { gap: 10 },
  note: { fontSize: 13, lineHeight: 19 },
  guide: { paddingVertical: 6 },
  scrim: { position: 'absolute' }
});
