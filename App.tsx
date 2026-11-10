import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Easing, LayoutChangeEvent, Linking, Platform, StyleSheet, Text, useColorScheme, useWindowDimensions, View } from 'react-native';
// Each face from its own file, so only the weights in use are bundled.
import { useFonts } from '@expo-google-fonts/jost/useFonts';
import { Jost_400Regular } from '@expo-google-fonts/jost/400Regular';
import { Jost_500Medium } from '@expo-google-fonts/jost/500Medium';
import { Jost_600SemiBold } from '@expo-google-fonts/jost/600SemiBold';
import { NotoSerifDisplay_300Light } from '@expo-google-fonts/noto-serif-display/300Light';
import { NotoSerifDisplay_300Light_Italic } from '@expo-google-fonts/noto-serif-display/300Light_Italic';
import { NotoSerifDisplay_400Regular } from '@expo-google-fonts/noto-serif-display/400Regular';
import { NotoSerifDisplay_500Medium } from '@expo-google-fonts/noto-serif-display/500Medium';
import { BadScript_400Regular } from '@expo-google-fonts/bad-script/400Regular';
import { StudioBackdrop } from './src/components/studio/StudioBackdrop';
import { Wordmark } from './src/components/studio/Wordmark';
import { PillButton } from './src/components/ui/PillButton';
import { font, INK, INK_ON_DARK, inkSoft, serif, useReducedMotion } from './src/components/studio/studio';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WardrobeScreen } from './src/screens/WardrobeScreen';
import { queuedPhotos, useAddQueue } from './src/components/useAddQueue';
import { useMorningLook } from './src/components/useMorningLook';
import { cancelMorningNotifications } from './src/services/morningNotifications';
import { applyVote, decodeLookVotes, LookVote } from './src/domain/lookTaste';
import storage from './src/services/keyValueStorage';
import { FittingScreen } from './src/screens/FittingScreen';
import { RecommendationsScreen } from './src/screens/RecommendationsScreen';
import { FavoritesPart, FavoritesScreen } from './src/screens/FavoritesScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { AuthScreen } from './src/screens/AuthScreen';
import { deleteAccount, readStoredSession, signOut, verifySession, forgetStoredSession, Session } from './src/services/auth';
import { privacyUrl } from './src/constants/ai';
import { ThemeColors } from './src/constants/theme';
import { ThemeProvider, useTheme, useThemedStyles } from './src/constants/ThemeContext';
import { LanguageProvider, localeFor, translate, useLanguage, useT } from './src/constants/i18n';
import { isAutoItemName, suggestItemName } from './src/domain/itemName';
import { WardrobeItem } from './src/data/mock';
import { loadJson, loadRaw, saveJson, loadValidated } from './src/services/storage';
import { persistPhoto, accountPhotoDirectory, removeUnusedPhotos } from './src/services/photos';
import { accountKey, DATA_KEYS, decodeTraits, loadAccountData, migrateSavedLooks, prepareAccountStorage, settleFavoriteLinks, purgeAccountData, startWithoutLegacy, ProfileState } from './src/services/accountStorage';
import { readGarmentProfile, readGarmentStyle, readGarmentTraits } from './src/services/ai';
import { decodeGarmentProfile } from './src/domain/garmentTraits';
import { hasAiConsent } from './src/services/aiConsent';
import { GeneratedLook } from './src/types/looks';
import { AppPressable } from './src/components/AppPressable';
import { AlertCircle, Check, Shirt, PersonStanding, Lightbulb, Heart, UserRound, LucideIcon } from 'lucide-react-native';
import { Gender, isGender } from './src/types/profile';
import { TryOnJobsProvider, useTryOnJobs } from './src/components/TryOnJobsContext';
import { GenerationDockProvider } from './src/components/GenerationDock';
import { FavoritesProvider } from './src/components/SaveLook';
import { editFavorite, removeFavorite } from './src/domain/favorites';
import { OverlayProvider } from './src/components/OverlayHost';
import { useClosetSync } from './src/components/useClosetSync';
import { AppDialogProvider } from './src/components/AppDialog';
import { FirstLook, useFirstLookGate } from './src/components/onboarding/FirstLook';
import { hasLocalHistory } from './src/components/onboarding/firstLookLogic';
import { AiConsentProvider, useAiConsent } from './src/components/AiConsentContext';

type TabKey = 'wardrobe' | 'fitting' | 'recommendations' | 'favorites' | 'profile';

const STORAGE_KEYS = DATA_KEYS;
const DISMISS_DAYS = 14;
// The sections the outfit ideas are built from: their items get a stylist's profile.
const PROFILED_SECTIONS = new Set(['Верх', 'Низ', 'Обувь', 'Верхняя одежда', 'Сумки']);

const TABS: Array<{ key: TabKey; icon: LucideIcon; label: string }> = [
  { key: 'wardrobe', icon: Shirt, label: 'Гардероб' },
  { key: 'fitting', icon: PersonStanding, label: 'Примерка' },
  { key: 'recommendations', icon: Lightbulb, label: 'Идеи' },
  { key: 'favorites', icon: Heart, label: 'Образы' },
  { key: 'profile', icon: UserRound, label: 'Профиль' }
];

// The floating ink capsule: its height, the gap under it, the active pill inside it (also every tab's touch target).
const TAB_BAR_HEIGHT = 60;
const TAB_BAR_GAP = 12;
const TAB_PILL = 44;
const TAB_PAD = (TAB_BAR_HEIGHT - TAB_PILL) / 2;
// The pill's middle is a 100-wide bar scaled to the gap between its two round ends (native transforms only).
const PILL_MIDDLE = 100;
// About 250 ms to settle.
const TAB_SPRING = { damping: 26, stiffness: 320, mass: 0.9 };
const NATIVE_DRIVER = Platform.OS !== 'web';

const textWithDefaults = Text as unknown as { defaultProps?: { allowFontScaling?: boolean } };
textWithDefaults.defaultProps = textWithDefaults.defaultProps || {};
textWithDefaults.defaultProps.allowFontScaling = false;

const LEGACY_DEFAULT_ITEM_SIGNATURES = new Set([
  '1|Белая футболка oversize|Футболка|Верх',
  '2|Синие джинсы mom-fit|Джинсы|Низ',
  '3|Черный жакет|Пиджак|Верхняя одежда',
  '4|Бежевые лоферы|Обувь|Обувь'
]);

const isLegacyDefaultItem = (item: WardrobeItem) =>
  LEGACY_DEFAULT_ITEM_SIGNATURES.has(`${item.id}|${item.name}|${item.category}|${item.section}`);

// While the account loads: the wordmark on the page, breathing slowly (still when motion is reduced).
function LoadingScreen() {
  const styles = useThemedStyles(makeStyles);
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduced) { pulse.setValue(1); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.45, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE_DRIVER })
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);

  return (
    <View style={styles.loadingWrap}>
      <Animated.View style={{ opacity: pulse }}>
        <Wordmark width={176} />
      </Animated.View>
    </View>
  );
}

// Someone has signed in on this phone before: every account marks its storage here, and a deleted one loses the mark.
async function accountUsedHere(except?: string) {
  try {
    const keys = await AsyncStorage.getAllKeys();
    return keys.some(key => key.startsWith('account:') && key.endsWith(':storageVersion') && (!except || key !== accountKey(except, 'storageVersion')));
  } catch { return false; }
}

function SessionGate() {
  const language = useLanguage();
  const { isDark, colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [onboarding, setOnboarding] = useState(false);
  const [claim, setClaim] = useState<Session | null>(null);
  const [error, setError] = useState('');
  // A new phone opens on registration; after a sign-out, or with an account used here before, on sign-in.
  const [authMode, setAuthMode] = useState<'signIn' | 'register'>('register');
  const activate = async (next: Session, confirmed = false) => {
    setReady(false); setError('');
    try {
      if (await prepareAccountStorage(next.login, confirmed) === 'claim') setClaim(next);
      else {
        // Per account: another account on this phone has its own first minute. useFirstLookGate still hides it for anyone with data.
        const seen = await loadRaw(accountKey(next.login, ONBOARDING_SEEN));
        setOnboarding(seen.value !== 'true');
        setClaim(null); setSession(next);
      }
    } catch { setError(t('Не удалось прочитать данные на устройстве. Попробуй ещё раз.')); }
    finally { setReady(true); }
  };
  useEffect(() => {
    void Promise.all([readStoredSession(), loadRaw(ONBOARDING_SEEN), accountUsedHere()]).then(async ([stored, legacy, used]) => {
      if (used) setAuthMode('signIn');
      // The old flag was one per device: it now belongs to the account signed in when it is met, once.
      if (legacy.value === 'true') {
        if (stored) await AsyncStorage.setItem(accountKey(stored.login, ONBOARDING_SEEN), 'true').catch(() => {});
        await AsyncStorage.removeItem(ONBOARDING_SEEN).catch(() => {});
      }
      if (stored) await activate(stored);
      else setReady(true);
    });
  }, []);
  useEffect(() => {
    if (!session) return;
    let active = true;
    void verifySession(session).then(async live => {
      if (!active || live) return;
      await forgetStoredSession(session);
      if (active) { setAuthMode('signIn'); setSession(current => current?.token === session.token ? null : current); }
    }).catch(() => {});
    return () => { active = false; };
  }, [session?.token]);
  // However the session ended (sign-out, deletion, an expired token): this account's mornings stop on this phone.
  const hadSession = useRef(false);
  useEffect(() => {
    if (session) hadSession.current = true;
    else if (hadSession.current) { hadSession.current = false; void cancelMorningNotifications(); }
  }, [session]);
  const logout = async () => {
    try {
      const leaving = session?.login;
      await signOut(session);
      setError('');
      setAuthMode('signIn');
      setSession(null);
      // The batch under way ends with the session: it does not start up by itself at the next sign-in.
      if (leaving) { await new Promise(resolve => setTimeout(resolve, 100)); await storage.removeItem(accountKey(leaving, 'addQueue')).catch(() => {}); }
    } catch { setError(t('Не удалось завершить выход. Попробуй ещё раз.')); }
  };
  const removeAccount = async () => {
    if (!session) return;
    try {
      await deleteAccount(session);
      setError('');
      setAuthMode(await accountUsedHere(session.login) ? 'signIn' : 'register');
      // The screens go first, with their try-on polling: one still running would write its journal back after the purge.
      setSession(null);
      await new Promise(resolve => setTimeout(resolve, 100));
      await purgeAccountData(session.login);
    } catch (e: any) { setError(e?.message || t('Не удалось удалить аккаунт. Проверь соединение и попробуй ещё раз.')); }
  };
  // No language screen: the phone's language is on from the start, and the sign-in screen has its own switch.
  if (!ready || !language.ready) return <LoadingScreen />;
  const finishFirstLook = () => {
    setOnboarding(false);
    if (session) void AsyncStorage.setItem(accountKey(session.login, ONBOARDING_SEEN), 'true').catch(() => {});
  };
  // App-wide windows (consent, generation) are drawn in the topmost sheet: see OverlayHost.
  if (session) return <TryOnJobsProvider key={session.login} session={session}><OverlayProvider><AiConsentProvider login={session.login}><AppContent session={session} firstLookPending={onboarding} onFirstLookDone={finishFirstLook} onLogout={() => void logout()} onDeleteAccount={() => void removeAccount()} accountError={error} /></AiConsentProvider></OverlayProvider></TryOnJobsProvider>;
  // The studio fills the whole screen; only the content keeps inside the safe area.
  return <StudioBackdrop><SafeAreaView style={{ flex: 1 }}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    {claim ? <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
      <Text accessibilityRole="header" style={[serif('light'), { color: isDark ? INK_ON_DARK : INK, fontSize: 34, lineHeight: 38, letterSpacing: -0.4 }]}>{t('Гардероб на устройстве')}</Text>
      <Text style={[font('regular'), { color: inkSoft(isDark), fontSize: 16, lineHeight: 24, marginBottom: 8 }]}>{t('Перенести прежние вещи и образы в аккаунт {login}? Подтверди, только если это твой гардероб.', { login: claim.login })}</Text>
      <PillButton label={t('Перенести мой гардероб')} onPress={() => void activate(claim, true)} />
      <PillButton variant="secondary" label={t('Начать без переноса')} onPress={() => {
        void startWithoutLegacy(claim.login).then(() => activate(claim)).catch(() => setError(t('Не удалось сохранить выбор. Попробуй ещё раз.')));
      }} />
    </View> : <AuthScreen initialMode={authMode} notice={error} onAuthenticated={next => void activate(next)} />}
    {/* Over the cover's paper red can't be read: the sign-in screen says it on its sheet; here the page is white or black. */}
    {error && claim ? <Text accessibilityRole="alert" style={[font('regular'), { padding: 20, fontSize: 15, lineHeight: 22, color: colors.danger }]}>{error}</Text> : null}
  </SafeAreaView></StudioBackdrop>;
}

const ONBOARDING_SEEN = 'onboardingSeen';

function AppContent({ session, firstLookPending, onFirstLookDone, onLogout, onDeleteAccount, accountError }: { session: Session; firstLookPending: boolean; onFirstLookDone: () => void; onLogout: () => void; onDeleteAccount: () => void; accountError: string }) {
  const aiConsent = useAiConsent();
  const insets = useSafeAreaInsets();
  const { isDark, colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const [activeTab, setActiveTab] = useState<TabKey>('wardrobe');
  // The first try-on the user chose to wait for in the app: the small window takes it over.
  const [firstLookJob, setFirstLookJob] = useState<string | undefined>();
  // A garment card asks the ideas to be built around that garment.
  const [ideasAnchor, setIdeasAnchor] = useState<{ id: string; at: number } | undefined>();
  // «Образы»: the part it opens on, the garment «Все примерки» is filtered by, and a token so a link followed again reopens it.
  const [looksPart, setLooksPart] = useState<FavoritesPart>('favorites');
  const [looksItemId, setLooksItemId] = useState<string>();
  const [looksRequest, setLooksRequest] = useState(0);
  const [wardrobeDetailId, setWardrobeDetailId] = useState<string>();
  // The card asked for from «Образы» opens once: the wardrobe reads it as it mounts, and a later visit opens on the showcase.
  useEffect(() => { if (activeTab === 'wardrobe' && wardrobeDetailId) setWardrobeDetailId(undefined); }, [activeTab, wardrobeDetailId]);
  // «Все» beside the recent try-ons and a card's «История примерок»: every try-on, with this garment when one is given.
  const openLooksHistory = (itemId?: string) => {
    setLooksPart('history'); setLooksItemId(itemId); setLooksRequest(request => request + 1); setActiveTab('favorites');
  };
  const { store: jobsStore, ready: jobsReady } = useTryOnJobs();
  const [displayName, setDisplayName] = useState(session.displayName || session.login);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const photoDirectory = accountPhotoDirectory(session.login);
  const [avatarUri, setAvatarUri] = useState<string | undefined>(undefined);
  const [modelUri, setModelUri] = useState<string | undefined>(undefined);
  const [gender, setGender] = useState<Gender>();
  const [beautyAdvice, setBeautyAdvice] = useState(false);
  const [items, setItems] = useState<WardrobeItem[]>([]);
  const itemsNow = useRef(items);
  itemsNow.current = items;
  // Ключи, которые не удалось прочитать: в них запрещено писать, иначе
  // состояние по умолчанию затрёт данные, которые, возможно, ещё спасаемы.
  const unreadableKeys = useRef<Set<string>>(new Set());
  const reportedSaveFailures = useRef<Set<string>>(new Set());
  const [favoriteLooks, setFavoriteLooks] = useState<GeneratedLook[]>([]);
  // Looks of the retired «Подбор», as they were stored: only their try-ons are of use, to the journal.
  const [lastLooks, setLastLooks] = useState<GeneratedLook[]>([]);
  const [lastContext, setLastContext] = useState<{ style: string; event: string; weather: string }>({
    style: '',
    event: '',
    weather: ''
  });
  // Looks still waiting in the retired list (it could not be moved into the favourites yet): the account is not new.
  const [savedWaiting, setSavedWaiting] = useState(0);
  // Looks put aside with "Not now": they sink in the ideas for two weeks.
  const [dismissedLooks, setDismissedLooks] = useState<{ core: string; at: number }[]>([]);
  const [lookVotes, setLookVotes] = useState<LookVote[]>([]);
  const [isReady, setReady] = useState(false);
  useEffect(() => {
    if (isReady && jobsReady) void jobsStore.importLooks([...favoriteLooks, ...lastLooks], items).catch(() => {});
  }, [isReady, jobsReady, jobsStore, favoriteLooks, lastLooks, items]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);


  useEffect(() => {
    const hydrate = async () => {
      const data = await loadAccountData(session.login);
      // Before anything is shown or written: the old list of looks joins the favourites.
      const migrated = await migrateSavedLooks(session.login, data);
      const moved = { ...migrated, favorites: await settleFavoriteLinks(session.login, migrated.favorites, data.failed).catch(() => migrated.favorites) };
      if (!alive.current) return;
      unreadableKeys.current = data.failed;
      const profile = data.profile;
      if (profile) {
        setDisplayName(profile.displayName || session.displayName || session.login);
        setAvatarUri(profile.avatarUri); setModelUri(profile.modelUri);
        setGender(profile.gender); setBeautyAdvice(profile.beautyAdvice === true);
      }
      // Вещи с заглушкой вместо имени («Новая вещь…», голая категория) получают имя по анализу.
      const cleanedItems = data.items.filter(item => !isLegacyDefaultItem(item)).map(item => {
        if (!isAutoItemName(item.name, item.category)) return item;
        const name = suggestItemName(item);
        return name && name !== item.name ? { ...item, name } : item;
      });
      setItems(cleanedItems); setFavoriteLooks(moved.favorites); setLastLooks(data.looks); setSavedWaiting(moved.pending);
      if (data.context) setLastContext(data.context);
      const dismissed = await loadJson<{ core: string; at: number }[]>(accountKey(session.login, 'dismissedLooks'));
      if (!alive.current) return;
      if (Array.isArray(dismissed.value)) setDismissedLooks(dismissed.value.filter(entry => entry && typeof entry.core === 'string'
        && Number.isFinite(entry.at) && entry.at > Date.now() - DISMISS_DAYS * 86_400_000));
      const votes = await loadValidated(accountKey(session.login, 'lookVotes'), decodeLookVotes);
      if (!alive.current) return;
      if (votes.failed) unreadableKeys.current.add('lookVotes'); else setLookVotes(votes.value || []);
      if (data.failed.size) {
        showToast('Часть сохранённых данных не читается. Она сохранена как есть и не перезаписывается.');
      } else if (moved.pending) {
        showToast('Не удалось перенести образы в избранное. Они целы: попробуем при следующем запуске.');
      }
      setReady(true);

      // Файлы, на которые больше никто не ссылается, удаляются один раз при
      // запуске — иначе уборку пришлось бы дублировать в каждом месте, откуда
      // вещь можно удалить.
      const referenced = [
        ...cleanedItems.flatMap((item) => [item.imageUri, item.sourceImageUri]),
        profile?.avatarUri, profile?.modelUri
      ];
      // The photos looks were made from stay for «before», as long as the journal names them; an unreadable journal stops the cleaning.
      const journal = await loadRaw(accountKey(session.login, 'tryOnJobs')).catch(() => ({ failed: true, value: null }));
      let sources: string[] | null = [];
      try { sources = (JSON.parse(journal.value || '[]') as { sourceUri?: string }[]).flatMap(job => job.sourceUri ? [job.sourceUri] : []); } catch { sources = null; }
      if (!data.failed.size && !journal.failed && sources) {
        const queued = await queuedPhotos(session.login);
        if (!queued.failed) removeUnusedPhotos([...referenced, ...sources, ...queued.photos], session.login).catch((error) => console.warn('Failed to clean photo folder', error));
      }

      // Перенос для тех, кто уже пользуется приложением: их фото лежат в
      // AsyncStorage как base64 и занимают там всё место. Разово переписываем
      // такие вещи файлами — иначе лимит хранилища остаётся исчерпанным.
      if (!data.failed.has(STORAGE_KEYS.wardrobe)) {
        void movePhotosToFiles(cleanedItems);
      }
      const legacyAvatar = profile?.avatarUri;
      if (legacyAvatar && !legacyAvatar.startsWith(photoDirectory)) {
        storeProfilePhoto(legacyAvatar, (stored) => setAvatarUri((current) => (current === legacyAvatar ? stored : current)));
      }
      const legacyModel = profile?.modelUri;
      if (legacyModel && !legacyModel.startsWith(photoDirectory)) {
        storeProfilePhoto(legacyModel, (stored) => setModelUri((current) => (current === legacyModel ? stored : current)));
      }
    };

    hydrate().catch((error) => {
      console.warn('Failed to load local state', error);
      unreadableKeys.current = new Set(Object.values(STORAGE_KEYS));
      if (!alive.current) return;
      showToast(t('Не удалось прочитать данные на устройстве. Попробуй ещё раз.'));
      setReady(true);
    });
  }, []);

  // Молчаливая потеря записи — это потерянная вещь, о которой пользователь
  // узнает только после перезапуска. Поэтому о неудаче сообщаем, но один раз
  // на ключ: иначе каждое нажатие вызывало бы новый тост.
  const persist = (key: string, value: unknown, label: string) => {
    if (!isReady || unreadableKeys.current.has(key)) return;
    saveJson(accountKey(session.login, key), value)
      .then(() => reportedSaveFailures.current.delete(key))
      .catch((error) => {
        console.warn(`Failed to save ${key}`, error);
        if (reportedSaveFailures.current.has(key)) return;
        reportedSaveFailures.current.add(key);
        showToast(translate('Не удалось сохранить {label}. Освободи место на устройстве.', { label: translate(label) }));
      });
  };

  // Фото приходят с экранов как data-URL (вырез от сервера) или как путь в
  // кеше ImagePicker. И то и другое нельзя хранить: первое раздувает
  // AsyncStorage до отказа, второе система вправе удалить в любой момент.
  // Поэтому состояние сначала обновляется как есть — чтобы картинка появилась
  // сразу, — а файл переезжает к нам следом, и путь подменяется.
  const movePhotosToFiles = async (next: WardrobeItem[]) => {
    for (const item of next) {
      const updates: Partial<WardrobeItem> = {};
      try {
        if (item.imageUri && !item.imageUri.startsWith(photoDirectory)) {
          updates.imageUri = await persistPhoto(item.imageUri, session.login);
        }
        if (item.sourceImageUri && !item.sourceImageUri.startsWith(photoDirectory)) {
          updates.sourceImageUri = await persistPhoto(item.sourceImageUri, session.login);
        }
      } catch (error) {
        console.warn('Failed to store item photo', error);
        continue;
      }
      if (!alive.current) return;
      if (!Object.keys(updates).length) continue;
      setItems((current) =>
        current.map((candidate) => (candidate.id === item.id ? { ...candidate,
          imageUri: candidate.imageUri === item.imageUri ? updates.imageUri || candidate.imageUri : candidate.imageUri,
          sourceImageUri: candidate.sourceImageUri === item.sourceImageUri ? updates.sourceImageUri || candidate.sourceImageUri : candidate.sourceImageUri } : candidate))
      );
    }
  };

  // Worked out on the newest list: the add queue may have landed items since the calling dialog last rendered.
  const handleItemsChange = (change: (current: WardrobeItem[]) => WardrobeItem[]) => {
    setItems(change);
    void movePhotosToFiles(change(itemsNow.current));
  };

  const storeProfilePhoto = (uri: string, apply: (stored: string) => void) => {
    persistPhoto(uri, session.login)
      .then((stored) => {
        if (alive.current && stored && stored !== uri) apply(stored);
      })
      .catch((error) => console.warn('Failed to store profile photo', error));
  };

  useEffect(() => {
    const profile: ProfileState = {
      displayName,
      avatarUri,
      modelUri,
      gender,
      beautyAdvice
    };
    persist(STORAGE_KEYS.profile, profile, 'профиль');
  }, [isReady, displayName, avatarUri, modelUri, gender, beautyAdvice]);

  useEffect(() => {
    persist(STORAGE_KEYS.wardrobe, items, 'гардероб');
  }, [isReady, items]);

  useEffect(() => {
    persist(STORAGE_KEYS.favorites, favoriteLooks, 'избранное');
  }, [isReady, favoriteLooks]);

  // Items the server has not read yet get its reading once, in the background: the traits
  // (sleeves, length, front opening, bulk) for the try-on, and the stylist's profile (kind,
  // fabric, fit, formality, warmth, styles) for the outfit ideas. Only with the AI consent already
  // given; one item every couple of seconds; an item that could not be read is tried again on the
  // next launch.
  const traitsAsked = useRef(new Set<string>());
  const profileAsked = useRef(new Set<string>());
  const styleAsked = useRef(new Set<string>());
  useEffect(() => {
    if (!isReady) return;
    const photo = (item: WardrobeItem) => item.sourceImageUri || item.imageUri;
    const needsTraits = (item: WardrobeItem) => !item.traits && ['Верх', 'Верхняя одежда'].includes(item.section) && !traitsAsked.current.has(item.id);
    const needsProfile = (item: WardrobeItem) => !item.profile && PROFILED_SECTIONS.has(item.section) && !profileAsked.current.has(item.id);
    // The style vector reads the card picture (cut out or smoothed), close to the product photos it learned from.
    const needsStyle = (item: WardrobeItem) => !item.styleVec && item.imageUri && PROFILED_SECTIONS.has(item.section) && !styleAsked.current.has(`${item.id}:${item.imageUri.length}`);
    const pending = items.filter(item => photo(item) && (needsTraits(item) || needsProfile(item) || needsStyle(item)));
    if (!pending.length) return;
    let cancelled = false;
    void (async () => {
      if (!(await hasAiConsent(session.login))) return;
      for (const item of pending) {
        if (cancelled || !alive.current) return;
        if (needsTraits(item)) {
          traitsAsked.current.add(item.id);
          try {
            const traits = decodeTraits(await readGarmentTraits(photo(item) || '', item.category));
            if (traits && alive.current) {
              setItems(current => current.map(candidate => candidate.id === item.id && !candidate.traits ? { ...candidate, traits } : candidate));
            }
          } catch { /* offline or busy: read again on the next launch */ }
        }
        if (needsProfile(item)) {
          profileAsked.current.add(item.id);
          try {
            const profile = decodeGarmentProfile(await readGarmentProfile(photo(item) || '', item.category));
            if (profile && alive.current) {
              setItems(current => current.map(candidate => candidate.id === item.id && !candidate.profile ? { ...candidate, profile } : candidate));
            }
          } catch { /* the same: again on the next launch */ }
        }
        if (needsStyle(item) && item.imageUri) {
          const card = item.imageUri;
          styleAsked.current.add(`${item.id}:${card.length}`);
          try {
            const styleVec = await readGarmentStyle(card, item.category, item.section);
            if (styleVec && alive.current) {
              setItems(current => current.map(candidate => candidate.id === item.id && candidate.imageUri === card ? { ...candidate, styleVec } : candidate));
            }
          } catch { /* the same */ }
        }
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    })();
    return () => { cancelled = true; };
  }, [isReady, items]);

  // The wardrobe and the try-on photo also live on the server, so they survive
  // the phone and appear on another device (services/closetSync.ts).
  useClosetSync({
    session, ready: isReady, items, setItems,
    blocked: () => unreadableKeys.current.has(STORAGE_KEYS.wardrobe) || unreadableKeys.current.has(STORAGE_KEYS.profile),
    profile: { gender, beautyAdvice, modelUri, avatarUri },
    applyProfile: next => {
      setGender(next.gender); setBeautyAdvice(next.beautyAdvice === true);
      setModelUri(next.modelUri); setAvatarUri(next.avatarUri);
    }
  });

  useEffect(() => {
    persist(STORAGE_KEYS.lastContext, lastContext, 'настройки подбора');
  }, [isReady, lastContext]);

  useEffect(() => {
    persist('dismissedLooks', dismissedLooks, 'скрытые образы');
  }, [isReady, dismissedLooks]);

  useEffect(() => {
    persist('lookVotes', lookVotes, 'оценки образов');
  }, [isReady, lookVotes]);

  const addQueue = useAddQueue({ login: session.login, ready: isReady, setItems, name: key => translate(key) });
  const favoriteItemIds = useMemo(() => [...new Set(favoriteLooks.flatMap(look => look.itemIds))], [favoriteLooks]);
  const dismissedCores = useMemo(() => dismissedLooks.map(entry => entry.core), [dismissedLooks]);
  const morning = useMorningLook({ login: session.login, displayName, ready: isReady, items, gender: gender || 'unspecified', beautyAdvice,
    favoriteItemIds, dismissed: dismissedCores, votes: lookVotes, onOpenIdeas: () => setActiveTab('recommendations') });

  useEffect(() => {
    return () => {
      if (toastTimeout.current) clearTimeout(toastTimeout.current);
    };
  }, []);

  const showToast = (message: string) => {
    // Russian source strings are keys; translated text passes through unchanged.
    setToastMessage(translate(message));
    toastAnim.stopAnimation();
    toastAnim.setValue(0);
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    Animated.timing(toastAnim, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    toastTimeout.current = setTimeout(() => {
      Animated.timing(toastAnim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
        setToastMessage(null);
      });
    }, Math.max(1600, translate(message).length * 55));
  };

  const changeAvatar = (uri: string) => {
    setAvatarUri(uri);
    setModelUri((prev) => prev || uri);
    storeProfilePhoto(uri, (stored) => {
      setAvatarUri((current) => (current === uri ? stored : current));
      setModelUri((current) => (current === uri ? stored : current));
    });
  };

  // Decided on what this account already has, before the flow adds anything of its own.
  const firstLook = useFirstLookGate({
    pending: firstLookPending, ready: isReady && jobsReady, session, onRemember: onFirstLookDone,
    unreadable: unreadableKeys.current.size > 0,
    local: hasLocalHistory({ items: items.length, photo: Boolean(modelUri || avatarUri), jobs: jobsStore.getSnapshot().jobs.length, looks: favoriteLooks.length + savedWaiting }),
  });

  const favoritesApi = useMemo(() => ({ favorites: favoriteLooks, setFavorites: setFavoriteLooks, login: session.login, notify: showToast }), [favoriteLooks, session.login]);

  const screen = (() => {
    const tryOnModelUri = modelUri || avatarUri;
    if (activeTab === 'wardrobe') {
      return <WardrobeScreen items={items} onItemsChange={handleItemsChange} initialDetailId={wardrobeDetailId} addQueue={addQueue} login={session.login}
        onOpenHistory={item => openLooksHistory(item.id)}
        onStyleWith={item => { setIdeasAnchor({ id: item.id, at: Date.now() }); setActiveTab('recommendations'); }} />;
    }
    if (activeTab === 'fitting')
      return (
        <FittingScreen
          items={items}
          modelUri={tryOnModelUri}
          onOpenHistory={openLooksHistory}
          onProfile={() => setActiveTab('profile')}
          onModelChange={uri => {
            setModelUri(uri);
            storeProfilePhoto(uri, stored => setModelUri(current => (current === uri ? stored : current)));
          }}
          onWardrobe={() => { setWardrobeDetailId(undefined); setActiveTab('wardrobe'); }}
        />
      );
    if (activeTab === 'recommendations')
      return <RecommendationsScreen items={items} login={session.login} displayName={displayName} initialStyle={lastContext.style} initialEvent={lastContext.event} anchorRequest={ideasAnchor} gender={gender || 'unspecified'} beautyAdvice={beautyAdvice}
        dismissed={dismissedCores} votes={lookVotes} onVote={(selection, vote) => setLookVotes(previous => applyVote(previous, selection, vote, Date.now()))}
        onContext={({ style, event }) => setLastContext(current => current.style === style && current.event === event ? current : { ...current, style, event })}
        onDismiss={core => setDismissedLooks(previous => [{ core, at: Date.now() }, ...previous.filter(entry => entry.core !== core)].slice(0, 60))}
        onWardrobe={() => setActiveTab('wardrobe')} />;
    if (activeTab === 'favorites')
      return (
        <FavoritesScreen
          looks={favoriteLooks}
          beautyAdvice={beautyAdvice}
          items={items}
          modelUri={tryOnModelUri}
          onRemove={(id) => setFavoriteLooks((prev) => removeFavorite(prev, id))}
          onEdit={(id, change) => setFavoriteLooks((prev) => editFavorite(prev, id, change))}
          onGoToBuilder={() => setActiveTab('fitting')}
          initialPart={looksPart}
          historyItemId={looksItemId}
          request={looksRequest}
          onOpenItem={id => { setWardrobeDetailId(id); setActiveTab('wardrobe'); }}
        />
      );
    return (
      <ProfileScreen
        displayName={displayName}
        contact={session?.login || ''}
        authMethod={t('Логин и пароль')}
        avatarUri={avatarUri}
        modelUri={modelUri}
        favoritesCount={favoriteLooks.length}
        gender={gender || 'unspecified'}
        beautyAdvice={beautyAdvice}
        morning={morning}
        onGenderChange={setGender}
        onBeautyChange={setBeautyAdvice}
        onModelChange={(uri) => {
          setModelUri(uri);
          storeProfilePhoto(uri, (stored) => setModelUri((current) => (current === uri ? stored : current)));
        }}
        onLogout={onLogout}
        onOpenPrivacy={() => { void Linking.openURL(privacyUrl()).catch(() => {}); }}
        // Not given, or given to older terms: this is where to read and accept them without starting anything.
        onRevokeAiConsent={() => { void aiConsent.allowed().then(given => { if (!given) { void aiConsent.ensure(); return; } Alert.alert(t('Отозвать согласие?'), t('ИИ-анализ вещей и примерка будут снова спрашивать разрешение перед отправкой фото.'), [
          { text: t('Отмена'), style: 'cancel' },
          { text: t('Отозвать'), style: 'destructive', onPress: () => { void aiConsent.revoke(); } }
        ]); }); }}
        onDeleteAccount={() => Alert.alert(t('Удалить аккаунт?'), t('Аккаунт, история примерок на сервере и все данные приложения на этом устройстве будут удалены. Это действие нельзя отменить.'), [
          { text: t('Отмена'), style: 'cancel' },
          { text: t('Удалить'), style: 'destructive', onPress: onDeleteAccount }
        ])}
      />
    );
  })();

  if (!isReady) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <LoadingScreen />
        <StatusBar style={isDark ? 'light' : 'dark'} />
      </SafeAreaView>
    );
  }

  // No screen of preferences before the app: the gender is the first question while the first try-on runs, and Profile
  // has it; makeup tips stay off until switched on there. Unset, the ideas treat it as unspecified.
  if (firstLook === 'checking' && firstLookPending) {
    return <SafeAreaView style={styles.container} edges={['left', 'right']}><LoadingScreen /></SafeAreaView>;
  }
  if (firstLook === 'show') {
    return <FavoritesProvider value={favoritesApi}><FirstLook login={session.login} items={items} modelUri={modelUri || avatarUri} onProfilePhoto={changeAvatar}
      onAddItem={item => handleItemsChange(current => [item, ...current])}
      onPreference={(field, value) => {
        if (field === 'gender') { if (isGender(value)) setGender(value); }
        else setLastContext(current => ({ ...current, [field]: value }));
      }}
      onLateJob={setFirstLookJob}
      onDone={(exit, jobId) => { setActiveTab(exit); if (jobId) setFirstLookJob(jobId); onFirstLookDone(); }} /></FavoritesProvider>;
  }

  // Screens leave this much room at the bottom so the floating bar never covers their last row.
  const tabBarSpace = TAB_BAR_HEIGHT + TAB_BAR_GAP + Math.max(insets.bottom, 14) + 8;

  return (
    <StudioBackdrop>
    <SafeAreaView style={[styles.container, { paddingTop: insets.top }]} edges={['left', 'right']}>
      {/* Try-ons run above every screen; the folded window sits over the fitting room's own button. */}
      <FavoritesProvider value={favoritesApi}>
      <GenerationDockProvider items={items} modelUri={modelUri || avatarUri} bottom={tabBarSpace + 76} initialDocked={firstLookJob}>
      {accountError ? <Text accessibilityRole="alert" style={{ color: colors.danger, padding: 12 }}>{accountError}</Text> : null}
      <View style={[styles.content, { paddingBottom: tabBarSpace }]}>{screen}</View>

      <TabBar active={activeTab} bottom={Math.max(insets.bottom, 14)}
        onSelect={key => { setLooksPart('favorites'); setLooksItemId(undefined); setWardrobeDetailId(undefined); setActiveTab(key); }} />

      {toastMessage ? (
        // The lane spans the screen 24 pt in from each edge and centres the capsule: on a phone it fills the lane, on a wide screen it stops at 480 in the middle.
        <View pointerEvents="none" style={[styles.toastLane, { bottom: tabBarSpace + 12 }]}>
          <Animated.View
            accessibilityLiveRegion="polite"
            style={[
              styles.toast,
              {
                opacity: toastAnim,
                transform: [
                  {
                    translateY: toastAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [8, 0]
                    })
                  }
                ]
              }
            ]}
          >
            {/не удал|не читается|ошибк/i.test(toastMessage) ? <AlertCircle size={18} strokeWidth={1.8} color={colors.danger} /> : <Check size={18} strokeWidth={1.8} color={colors.toastText} />}
            <Text style={styles.toastText}>{toastMessage}</Text>
          </Animated.View>
        </View>
      ) : null}
      </GenerationDockProvider>
      </FavoritesProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </SafeAreaView>
    </StudioBackdrop>
  );
}

type TabLayout = { x: number; width: number };

/**
 * The floating ink capsule (white in the dark theme): icons only, the active tab a white pill with its icon and name.
 * The pill slides to the tab it is given, on measured layouts, with a ~250 ms spring run on the native side: two round
 * ends move to its edges and a bar between them is scaled to the gap, so its width changes without a layout per frame.
 * Each icon and the name fade from the capsule's colour to the pill's ink as the pill arrives, so both stay legible all the
 * way. With reduced motion it all moves at once.
 */
function TabBar({ active, onSelect, bottom }: { active: TabKey; onSelect: (key: TabKey) => void; bottom: number }) {
  const { isDark } = useTheme();
  const t = useT();
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  // A narrow phone: tighter margins and tabs, so the longest name fits in every language.
  const narrow = width < 360;
  const capsule = isDark ? '#FFFFFF' : INK;
  const onCapsule = isDark ? INK : '#FFFFFF';
  const layouts = useRef<Partial<Record<TabKey, TabLayout>>>({}).current;
  const left = useRef(new Animated.Value(0)).current;
  const right = useRef(new Animated.Value(TAB_PILL)).current;
  const [placed, setPlaced] = useState(false);
  const covered = useRef(Object.fromEntries(TABS.map(tab => [tab.key, new Animated.Value(tab.key === active ? 1 : 0)])) as Record<TabKey, Animated.Value>).current;
  const uncovered = useRef(Object.fromEntries(TABS.map(tab => [tab.key, Animated.subtract(1, covered[tab.key])])) as Record<TabKey, Animated.AnimatedSubtraction>).current;
  const drawn = useRef<TabLayout | null>(null);

  const slideTo = (at: TabLayout) => {
    if (drawn.current && drawn.current.x === at.x && drawn.current.width === at.width) return;
    const first = !drawn.current;
    drawn.current = at;
    if (first || reduced) {
      left.setValue(at.x); right.setValue(at.x + at.width);
      if (first) setPlaced(true);
      return;
    }
    Animated.parallel([
      Animated.spring(left, { ...TAB_SPRING, toValue: at.x, useNativeDriver: NATIVE_DRIVER }),
      Animated.spring(right, { ...TAB_SPRING, toValue: at.x + at.width, useNativeDriver: NATIVE_DRIVER })
    ]).start();
  };
  const measured = (key: TabKey) => (event: LayoutChangeEvent) => {
    const { x, width: w } = event.nativeEvent.layout;
    layouts[key] = { x, width: w };
    if (key === active) slideTo(layouts[key] as TabLayout);
  };
  useEffect(() => {
    TABS.forEach(tab => {
      const to = tab.key === active ? 1 : 0;
      if (reduced) covered[tab.key].setValue(to);
      else Animated.timing(covered[tab.key], { toValue: to, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE_DRIVER }).start();
    });
  }, [active, reduced, covered]);

  const middleX = useMemo(() => Animated.add(Animated.multiply(Animated.add(left, right), 0.5), -PILL_MIDDLE / 2), [left, right]);
  const middleScale = useMemo(() => Animated.subtract(right, left).interpolate({
    inputRange: [TAB_PILL - 2, TAB_PILL - 2 + PILL_MIDDLE], outputRange: [0.001, 1], extrapolateLeft: 'clamp'
  }), [left, right]);
  const rightEnd = useMemo(() => Animated.add(right, -TAB_PILL), [right]);
  const iconSize = narrow ? 19 : 20;

  return (
    <View style={[tabStyles.wrap, { bottom, left: narrow ? 10 : 16, right: narrow ? 10 : 16 }]} pointerEvents="box-none">
      <View accessibilityRole="tablist" style={[tabStyles.capsule, { backgroundColor: capsule }]}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: placed ? 1 : 0 }]}>
          <Animated.View style={[tabStyles.end, { backgroundColor: onCapsule, transform: [{ translateX: left }] }]} />
          <Animated.View style={[tabStyles.middle, { backgroundColor: onCapsule, transform: [{ translateX: middleX }, { scaleX: middleScale }] }]} />
          <Animated.View style={[tabStyles.end, { backgroundColor: onCapsule, transform: [{ translateX: rightEnd }] }]} />
        </View>
        {TABS.map(tab => {
          const isActive = tab.key === active;
          const TabIcon = tab.icon;
          return (
            <AppPressable key={tab.key} haptics="selection" onLayout={measured(tab.key)} hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
              style={[tabStyles.tab, isActive ? (narrow ? tabStyles.activeNarrow : tabStyles.active) : (narrow ? tabStyles.idleNarrow : tabStyles.idle)]}
              accessibilityRole="tab" accessibilityLabel={t(tab.label)} accessibilityState={{ selected: isActive }} onPress={() => onSelect(tab.key)}>
              <View style={{ width: iconSize, height: iconSize }}>
                <Animated.View style={[StyleSheet.absoluteFill, { opacity: uncovered[tab.key] }]}>
                  <TabIcon size={iconSize} strokeWidth={1.8} color={onCapsule} />
                </Animated.View>
                <Animated.View style={[StyleSheet.absoluteFill, { opacity: covered[tab.key] }]}>
                  <TabIcon size={iconSize} strokeWidth={1.8} color={capsule} />
                </Animated.View>
              </View>
              {/* The name in the capsule's colour until the pill is under it, then in the pill's ink. */}
              {isActive ? <View style={tabStyles.labelBox}>
                <Animated.Text style={[tabStyles.label, { color: capsule, opacity: covered[tab.key] }]} numberOfLines={1}>{t(tab.label)}</Animated.Text>
                <Animated.Text style={[tabStyles.label, tabStyles.labelOver, { color: onCapsule, opacity: uncovered[tab.key] }]} numberOfLines={1}
                  accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{t(tab.label)}</Animated.Text>
              </View> : null}
            </AppPressable>
          );
        })}
      </View>
    </View>
  );
}

const tabStyles = StyleSheet.create({
  wrap: { position: 'absolute', alignItems: 'center' },
  capsule: {
    width: '100%', maxWidth: 520, height: TAB_BAR_HEIGHT, borderRadius: TAB_BAR_HEIGHT / 2, paddingHorizontal: TAB_PAD,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10
  },
  end: { position: 'absolute', left: 0, top: TAB_PAD, width: TAB_PILL, height: TAB_PILL, borderRadius: TAB_PILL / 2 },
  middle: { position: 'absolute', left: 0, top: TAB_PAD, width: PILL_MIDDLE, height: TAB_PILL },
  // Widths only in the idle styles: the web compiles styles to classes, where a later `width: undefined` would not undo one.
  tab: { height: TAB_PILL, borderRadius: TAB_PILL / 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  idle: { width: TAB_PILL, flexShrink: 0 },
  idleNarrow: { width: 40, flexShrink: 0 },
  active: { flexShrink: 1, minWidth: TAB_PILL, paddingLeft: 12, paddingRight: 16 },
  activeNarrow: { flexShrink: 1, minWidth: 40, paddingLeft: 10, paddingRight: 14 },
  labelBox: { flexShrink: 1 },
  label: { ...font('medium'), fontSize: 13, lineHeight: 17 },
  labelOver: { position: 'absolute', top: 0, left: 0, right: 0 }
});

export default function App() {
  // «Обложка»'s faces: Jost for the interface, Noto Serif Display for titles and numbers, Bad Script for the stylist's hand.
  // Shown before they load, every title would jump.
  const [fontsReady, fontError] = useFonts({ Jost_400Regular, Jost_500Medium, Jost_600SemiBold, NotoSerifDisplay_300Light,
    NotoSerifDisplay_300Light_Italic, NotoSerifDisplay_400Regular, NotoSerifDisplay_500Medium, BadScript_400Regular });
  const scheme = useColorScheme();
  if (!fontsReady && !fontError) return <View style={{ flex: 1, backgroundColor: scheme === 'dark' ? '#000000' : '#FFFFFF' }} />;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LanguageProvider>
          <AppDialogProvider><SessionGate /></AppDialogProvider>
        </LanguageProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  // The backdrop (StudioBackdrop: the page, or the paper of what a screen has in focus) shows through every screen.
  container: {
    flex: 1,
    backgroundColor: 'transparent'
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12
  },
  // --- Заставка ---
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    backgroundColor: c.background
  },
  // --- Тост: an ink capsule (white in the dark theme) over the tab bar ---
  toastLane: {
    position: 'absolute',
    left: 24,
    right: 24,
    alignItems: 'center'
  },
  toast: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: c.toastBg,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8
  },
  toastText: {
    ...font('medium'),
    flexShrink: 1,
    color: c.toastText,
    fontSize: 14,
    lineHeight: 19
  }
});
