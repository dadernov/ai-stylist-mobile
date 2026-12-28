import { StatusBar } from 'expo-status-bar';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Easing, Linking, Platform, StyleSheet, Text, useColorScheme, useWindowDimensions, View } from 'react-native';
// Each face from its own file, so only the weights in use are bundled.
import { useFonts } from '@expo-google-fonts/golos-text/useFonts';
import { GolosText_400Regular } from '@expo-google-fonts/golos-text/400Regular';
import { GolosText_500Medium } from '@expo-google-fonts/golos-text/500Medium';
import { GolosText_600SemiBold } from '@expo-google-fonts/golos-text/600SemiBold';
import { Backdrop } from './src/components/kit/Backdrop';
import { Toast } from './src/components/kit/Toast';
import { ScreenReveal } from './src/components/kit/ScreenReveal';
import { ScreenSkeleton } from './src/components/kit/Skeleton';
import { FadeInView } from './src/components/kit/FadeInView';
import { paletteFor, usePalette } from './src/components/kit/palette';
import { Wordmark } from './src/components/kit/Wordmark';
import { Button } from './src/components/kit/Button';
import { display, fitLines, font } from './src/components/kit/text';
import { useReducedMotion } from './src/components/kit/motion';
import { Images, LucideIcon, PersonStanding, Shirt, Sun, UserRound } from 'lucide-react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WardrobeScreen } from './src/screens/WardrobeScreen';
import { queuedPhotos, useAddQueue } from './src/components/useAddQueue';
import { useMorningLook } from './src/components/useMorningLook';
import { cancelMorningNotifications } from './src/services/morningNotifications';
import { applyVote, decodeLookVotes, LookVote } from './src/domain/lookTaste';
import storage from './src/services/keyValueStorage';
import { FittingScreen } from './src/screens/FittingScreen';
import { DailyLookScreen } from './src/screens/DailyLookScreen';
import { FavoritesPart, FavoritesScreen } from './src/screens/FavoritesScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { AuthScreen } from './src/screens/AuthScreen';
import { deleteAccount, readStoredSession, signOut, verifySession, forgetStoredSession, Session } from './src/services/auth';
import { privacyUrl } from './src/constants/ai';
import { Palette, RADIUS, TYPE } from './src/constants/theme';
import { ThemeProvider, useTheme, useThemedStyles } from './src/constants/ThemeContext';
import { LanguageProvider, translate, useLanguage, useT } from './src/constants/i18n';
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
import { Gender, isGender } from './src/types/profile';
import { TryOnJobsProvider, useTryOnJobs } from './src/components/TryOnJobsContext';
import { GenerationDockProvider, RUNNING_ROOM, useGenerationDock } from './src/components/GenerationDock';
import { FavoritesProvider } from './src/components/SaveLook';
import { editFavorite, removeFavorite } from './src/domain/favorites';
import { OverlayProvider } from './src/components/OverlayHost';
import { useClosetSync } from './src/components/useClosetSync';
import { useTidyQueue } from './src/services/tidyQueue';
import { AppDialogProvider } from './src/components/AppDialog';
import { FirstLook, useFirstLookGate } from './src/components/onboarding/FirstLook';
import { hasLocalHistory } from './src/components/onboarding/firstLookLogic';
import { AiConsentProvider } from './src/components/AiConsentContext';
import { useOverlay } from './src/components/OverlayHost';
import { PlanProvider, usePlan } from './src/components/beta/PlanContext';
import { SupportProvider, useSupport, useSupportScreen } from './src/components/beta/Support';
import { BetaWelcome, useBetaWelcome } from './src/components/beta/BetaWelcome';
import { HelpPill, HelpProvider } from './src/components/beta/HelpPill';
import { StartProvider } from './src/components/start/StartContext';
import { SignedOutHelp } from './src/components/auth/ForgotPassword';
// The closed beta's support window, for every screen: `useSupport()` gives onSupport({ screen, error? }) (see Support.tsx).
export type { OnSupport, SupportContext } from './src/components/beta/Support';

type TabKey = 'daily' | 'wardrobe' | 'fitting' | 'favorites' | 'profile';

const STORAGE_KEYS = DATA_KEYS;
const DISMISS_DAYS = 14;
// The sections the outfit ideas are built from: their items get a stylist's profile.
const PROFILED_SECTIONS = new Set(['Верх', 'Низ', 'Обувь', 'Верхняя одежда', 'Сумки']);

/**
 * The five tabs, by their Russian names (the QA harness and screen readers find them by these). «Образ дня» is the home:
 * the first tab and the one the app opens on; the day's ideas live under its hero (there is no «Идеи» tab any more).
 */
const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'daily', label: 'Образ дня' },
  { key: 'wardrobe', label: 'Гардероб' },
  { key: 'fitting', label: 'Примерка' },
  { key: 'favorites', label: 'Образы' },
  { key: 'profile', label: 'Профиль' }
];
/** The tab the app opens on. */
const HOME_TAB: TabKey = 'daily';

// The quiet strip at the bottom: its height over the home indicator, and each tab's touch target.
const TAB_STRIP_HEIGHT = 58;
const TAB_TOUCH = 52;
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

// Before the session is known: the wordmark fades in on the page (at once with reduced motion).
function LoadingScreen() {
  return <Backdrop><FadeInView dy={0} delay={120} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Wordmark width={148} /></FadeInView></Backdrop>;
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
  const t = useT();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [onboarding, setOnboarding] = useState(false);
  const [claim, setClaim] = useState<Session | null>(null);
  const [error, setError] = useState('');
  // A new phone opens on registration; after a sign-out, or with an account used here before, on sign-in.
  const [authMode, setAuthMode] = useState<'signIn' | 'register'>('register');
  // Signed in from the form: the first screen of the app fades in once over the first screen of the app.
  const [signedInAt, setSignedInAt] = useState(0);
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
    const leaving = session?.login;
    try {
      await signOut(session);
    } catch { setError(t('Не удалось выйти из аккаунта. Попробуй ещё раз.')); return; }
    // Signed out: from here nothing can say the sign-out failed (a stale line on the sign-in screen).
    setError('');
    setAuthMode('signIn');
    setSession(null);
    // The batch under way ends with the session: it does not start up by itself at the next sign-in.
    if (leaving) {
      await new Promise(resolve => setTimeout(resolve, 100));
      try { await storage.removeItem(accountKey(leaving, 'addQueue')); } catch { /* a leftover queue is cleared by its own owner next time */ }
    }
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
  if (session) return <TryOnJobsProvider key={session.login} session={session}><OverlayProvider><AiConsentProvider login={session.login}><PlanProvider session={session}><SupportProvider session={session}><AppContent session={session} lightsUp={signedInAt} firstLookPending={onboarding} onFirstLookDone={finishFirstLook} onLogout={() => void logout()} onDeleteAccount={() => void removeAccount()} accountError={error} /></SupportProvider></PlanProvider></AiConsentProvider></OverlayProvider></TryOnJobsProvider>;
  return <Backdrop><SafeAreaView style={{ flex: 1 }}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    {claim ? <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
      <Text accessibilityRole="header" style={[TYPE.screen, display(), { color: colors.ink }]}>{t('Гардероб на устройстве')}</Text>
      <Text style={[font('regular'), { color: colors.soft, fontSize: 16, lineHeight: 24, marginBottom: 8 }]}>{t('Перенести прежние вещи и образы в аккаунт {login}? Подтверди, только если это твой гардероб.', { login: claim.login })}</Text>
      <Button label={t('Перенести мой гардероб')} onPress={() => void activate(claim, true)} />
      <Button variant="secondary" label={t('Начать без переноса')} onPress={() => {
        void startWithoutLegacy(claim.login).then(() => activate(claim)).catch(() => setError(t('Не удалось сохранить выбор. Попробуй ещё раз.')));
      }} />
    </View> : <AuthScreen initialMode={authMode} notice={error} onAuthenticated={next => { setSignedInAt(Date.now()); void activate(next); }} />}
    {error && claim ? <Text accessibilityRole="alert" style={[font('regular'), { padding: 20, fontSize: 15, lineHeight: 22, color: colors.accent }]}>{error}</Text> : null}
    {error && claim ? <View style={{ paddingHorizontal: 20 }}><SignedOutHelp login={claim.login} trouble={error} /></View> : null}
  </SafeAreaView></Backdrop>;
}

const ONBOARDING_SEEN = 'onboardingSeen';

function AppContent({ session, lightsUp = 0, firstLookPending, onFirstLookDone, onLogout, onDeleteAccount, accountError }: { session: Session; lightsUp?: number; firstLookPending: boolean; onFirstLookDone: () => void; onLogout: () => void; onDeleteAccount: () => void; accountError: string }) {
  const insets = useSafeAreaInsets();
  const { isDark, colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const [activeTab, setActiveTab] = useState<TabKey>(HOME_TAB);
  // The closed beta: the support window (opened with where the user is and the error they saw), the try-ons left, the
  // welcome once per account and version. Error screens anywhere below call `useSupport()` for the same onSupport.
  const onSupport = useSupport();
  useSupportScreen(activeTab);
  const { plan } = usePlan();
  // «Добавить вещь» asked for from an empty place elsewhere: the wardrobe opens with it.
  const [addRequest, setAddRequest] = useState<number | undefined>();
  // The first try-on the user chose to wait for in the app: the small window takes it over.
  const [firstLookJob, setFirstLookJob] = useState<string | undefined>();
  // A garment card asks the ideas to be built around that garment.
  const [ideasAnchor, setIdeasAnchor] = useState<{ id: string; at: number } | undefined>();
  // The ways into the day's ideas from elsewhere («Собрать образ», «С чем носить»): the home opens with its feed in view.
  const [feedRequest, setFeedRequest] = useState(0);
  const openIdeas = () => { setFeedRequest(Date.now()); setActiveTab('daily'); };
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

  // The cut-outs tidied again by the server, one at a time in the background (services/tidyQueue).
  useTidyQueue({ login: session.login, ready: isReady, items, setItems });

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
    favoriteItemIds, dismissed: dismissedCores, votes: lookVotes, onOpenIdeas: () => setActiveTab('daily') });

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

  const changeModel = (uri: string) => {
    setModelUri(uri);
    storeProfilePhoto(uri, stored => setModelUri(current => (current === uri ? stored : current)));
  };

  // Decided on what this account already has, before the flow adds anything of its own.
  const firstLook = useFirstLookGate({
    pending: firstLookPending, ready: isReady && jobsReady, session, onRemember: onFirstLookDone,
    unreadable: unreadableKeys.current.size > 0,
    local: hasLocalHistory({ items: items.length, photo: Boolean(modelUri || avatarUri), jobs: jobsStore.getSnapshot().jobs.length, looks: favoriteLooks.length + savedWaiting }),
  });

  // Drawn over whatever is on top (the first minute included), never in place of it: the screens under it keep running.
  // Every cold launch: the full three steps the first time, then the short reminder («Это бета»).
  const welcome = useBetaWelcome({ login: session.login, plan, ready: isReady && firstLook !== 'checking' });
  useOverlay('beta-welcome', welcome.open ? <BetaWelcome visible plan={plan} variant={welcome.variant} onDone={welcome.dismiss} /> : null);

  const favoritesApi = useMemo(() => ({ favorites: favoriteLooks, setFavorites: setFavoriteLooks, login: session.login, notify: showToast }), [favoriteLooks, session.login]);

  // Screens leave this much room at the bottom so the strip never covers their last row.
  const tabBottom = Math.max(insets.bottom - 6, 8);
  const tabBarSpace = TAB_STRIP_HEIGHT + tabBottom;

  const screen = (() => {
    const tryOnModelUri = modelUri || avatarUri;
    if (activeTab === 'wardrobe') {
      return <WardrobeScreen items={items} onItemsChange={handleItemsChange} initialDetailId={wardrobeDetailId} addQueue={addQueue} login={session.login}
        addRequest={addRequest} onAddHandled={() => setAddRequest(undefined)}
        onOpenHistory={item => openLooksHistory(item.id)}
        onStyleWith={item => { setIdeasAnchor({ id: item.id, at: Date.now() }); openIdeas(); }} />;
    }
    // The try-on's error screens open the support window prefilled: onSupport({ screen: 'tryon-tab', error }).
    if (activeTab === 'fitting')
      return (
        <FittingScreen
          items={items}
          onSupport={onSupport}
          gender={gender}
          modelUri={tryOnModelUri}
          onOpenHistory={openLooksHistory}
          onProfile={() => setActiveTab('profile')}
          onModelChange={changeModel}
          onWardrobe={() => { setWardrobeDetailId(undefined); setActiveTab('wardrobe'); }}
        />
      );
    if (activeTab === 'daily')
      return <DailyLookScreen items={items} login={session.login} modelUri={tryOnModelUri} topInset={insets.top} bottomInset={tabBarSpace} feedRequest={feedRequest}
        displayName={displayName} initialStyle={lastContext.style} initialEvent={lastContext.event} anchorRequest={ideasAnchor} gender={gender || 'unspecified'} beautyAdvice={beautyAdvice}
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
          onGoToIdeas={openIdeas}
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
        onModelChange={changeModel}
        onLogout={onLogout}
        onOpenPrivacy={() => { void Linking.openURL(privacyUrl()).catch(() => {}); }}
        onSupport={() => onSupport({ screen: 'profile' })}
        onAboutBeta={welcome.reopen}
        onDeleteAccount={() => Alert.alert(t('Удалить аккаунт?'), t('Аккаунт, история примерок на сервере и все данные приложения на этом устройстве будут удалены. Это действие нельзя отменить.'), [
          { text: t('Отмена'), style: 'cancel' },
          { text: t('Удалить'), style: 'destructive', onPress: onDeleteAccount }
        ])}
      />
    );
  })();

  if (!isReady) {
    return (
      <Backdrop>
        <View style={[styles.container, { paddingTop: insets.top, paddingBottom: tabBarSpace }]}><ScreenSkeleton label={t('Загружаем твои вещи…')} /></View>
        <TabBar active={activeTab} bottom={tabBottom} onSelect={setActiveTab} />
        <StatusBar style={isDark ? 'light' : 'dark'} />
      </Backdrop>
    );
  }

  // No screen of preferences before the app: the gender is the first question while the first try-on runs, and Profile
  // has it; makeup tips stay off until switched on there. Unset, the ideas treat it as unspecified.
  if (firstLook === 'checking' && firstLookPending) {
    return <SafeAreaView style={styles.container} edges={['left', 'right']}><LoadingScreen /></SafeAreaView>;
  }
  if (firstLook === 'show') {
    return <HelpProvider><FavoritesProvider value={favoritesApi}><FirstLook login={session.login} items={items} modelUri={modelUri || avatarUri} onProfilePhoto={changeAvatar}
      onAddItem={item => handleItemsChange(current => [item, ...current])}
      onPreference={(field, value) => {
        if (field === 'gender') { if (isGender(value)) setGender(value); }
        else setLastContext(current => ({ ...current, [field]: value }));
      }}
      onLateJob={setFirstLookJob} onSupport={onSupport}
      onDone={(exit, jobId) => { setActiveTab(exit === 'recommendations' ? 'daily' : exit); if (jobId) setFirstLookJob(jobId); onFirstLookDone(); }} />
      <HelpPill top={insets.top + 12} onPress={() => onSupport({ screen: 'first-look' })} />
      {lightsUp ? <ScreenReveal key={lightsUp} /> : null}</FavoritesProvider></HelpProvider>;
  }


  return (
    <Backdrop>
    <HelpProvider>
    <SafeAreaView style={[styles.container, { paddingTop: insets.top }]} edges={['left', 'right']}>
      {/* Try-ons run above every screen; one folded away is a strip over the tab bar, and the screens end above it. */}
      <FavoritesProvider value={favoritesApi}>
      <StartProvider items={items} gender={gender} onItems={handleItemsChange} onPhoto={changeModel}
        onAdd={() => { setWardrobeDetailId(undefined); setAddRequest(Date.now()); setActiveTab('wardrobe'); }}
        onFailed={() => showToast('Не получилось взять готовые вещи. Проверь интернет и попробуй ещё раз.')}>
      <GenerationDockProvider items={items} modelUri={modelUri || avatarUri} bottom={tabBarSpace + 8} initialDocked={firstLookJob}
        onModelChange={changeModel}
        onSupport={onSupport}>
      {accountError ? <View style={styles.accountError}>
        <Text accessibilityRole="alert" style={[TYPE.body, { color: colors.accent, flexShrink: 1 }]}>{accountError}</Text>
        <Button variant="link" label={t('Написать в поддержку')} onPress={() => onSupport({ screen: activeTab, error: accountError })} />
      </View> : null}
      <ScreenArea bottom={tabBarSpace}><FadeInView key={activeTab} dy={6} duration={240} style={styles.screen}>{screen}</FadeInView></ScreenArea>

      <TabBar active={activeTab} bottom={tabBottom}
        onSelect={key => { setLooksPart('favorites'); setLooksItemId(undefined); setWardrobeDetailId(undefined); setActiveTab(key); }} />

      {/* «Поддержка»: the support window from every tab, always at the top right, level with the screen's title (the
          screens keep their title rows clear of it: useHelpRoom). Sheets and windows are drawn over it. */}
      <HelpPill top={insets.top + 12} onPress={() => onSupport({ screen: activeTab })} />

      {toastMessage ? (
        // The lane spans the screen 24 pt in from each edge and centres the slip: on a phone it fills the lane, on a wide screen it stops at 480 in the middle.
        <ToastLane bottom={tabBarSpace}>
          <Toast message={toastMessage} tone={/не удал|не получ|не читается|ошибк/i.test(toastMessage) ? 'error' : 'info'} progress={toastAnim} />
        </ToastLane>
      ) : null}
      </GenerationDockProvider>
      </StartProvider>
      </FavoritesProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {lightsUp ? <ScreenReveal key={lightsUp} /> : null}
    </SafeAreaView>
    </HelpProvider>
    </Backdrop>
  );
}

/** Where the screens stand: over the tab bar, and over the strip of a running try-on while it is up. */
function ScreenArea({ bottom, children }: { bottom: number; children: ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  const { stripUp } = useGenerationDock();
  return <View style={[styles.content, { paddingBottom: bottom + (stripUp ? RUNNING_ROOM : 0) }]}>{children}</View>;
}

/** The toast's place: over the tab bar, and over a running try-on's strip. */
function ToastLane({ bottom, children }: { bottom: number; children: ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  const { stripUp } = useGenerationDock();
  return <View pointerEvents="none" style={[styles.toastLane, { bottom: bottom + 12 + (stripUp ? RUNNING_ROOM : 0) }]}>{children}</View>;
}

/** The five tabs' icons: plain line pictures that read at once. */
const TAB_ICONS: Record<TabKey, LucideIcon> = {
  // The day's look: the day itself (a sun), apart from the garment (Гардероб) and the person (Примерка).
  daily: Sun,
  wardrobe: Shirt,
  fitting: PersonStanding,
  favorites: Images,
  profile: UserRound
};

/**
 * The tab bar: five tabs, each an icon with its name under it, a fifth of the width and 52 pt tall. The active one is in
 * full ink on a quiet rounded field that fades in. Every tab keeps its role and Russian label for screen readers and the
 * QA harness.
 */
function TabBar({ active, onSelect, bottom }: { active: TabKey; onSelect: (key: TabKey) => void; bottom: number }) {
  const c = usePalette();
  return (
    <View accessibilityRole="tablist" style={[tabStyles.strip, { height: TAB_STRIP_HEIGHT + bottom, paddingBottom: bottom, backgroundColor: c.ground, borderTopColor: c.line }]}>
      {TABS.map(tab => <Tab key={tab.key} tab={tab} active={tab.key === active} onSelect={onSelect} />)}
    </View>
  );
}

function Tab({ tab, active, onSelect }: { tab: { key: TabKey; label: string }; active: boolean; onSelect: (key: TabKey) => void }) {
  const t = useT();
  const c = usePalette();
  const reduced = useReducedMotion();
  // A narrow phone: a smaller word, so the longest name fits in every language.
  const narrow = useWindowDimensions().width < 360;
  const on = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { on.setValue(active ? 1 : 0); return; }
    const run = Animated.timing(on, { toValue: active ? 1 : 0, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE_DRIVER });
    run.start();
    return () => run.stop();
  }, [active, reduced, on]);
  const Icon = TAB_ICONS[tab.key];
  const ink = active ? c.ink : c.soft;
  return (
    <AppPressable haptics="selection" style={tabStyles.tab} accessibilityRole="tab" accessibilityLabel={t(tab.label)} accessibilityState={{ selected: active }}
      onPress={() => onSelect(tab.key)}>
      <View style={tabStyles.iconBox}>
        <Animated.View pointerEvents="none" style={[tabStyles.field, { backgroundColor: c.fill, opacity: on, transform: [{ scaleX: on.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]} />
        <Icon size={22} strokeWidth={active ? 2 : 1.75} color={ink} />
      </View>
      <Text style={[font(active ? 'semibold' : 'medium'), tabStyles.name, narrow && tabStyles.nameNarrow, { color: ink }]} {...fitLines(t(tab.label), 1, 0.8)}>{t(tab.label)}</Text>
    </AppPressable>
  );
}

const tabStyles = StyleSheet.create({
  // From the bottom edge of the screen, over the home indicator's room (`bottom`), with a hairline on top.
  strip: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'stretch', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 3 },
  tab: { flex: 1, minHeight: TAB_TOUCH, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  iconBox: { width: 52, height: 30, alignItems: 'center', justifyContent: 'center' },
  field: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: RADIUS.tile, borderCurve: 'continuous' },
  name: { ...TYPE.tab },
  nameNarrow: { fontSize: 10.5 }
});

export default function App() {
  // Geologica for titles and numbers, Golos Text for everything that is read. Shown before they load, every title would jump.
  const [fontsReady, fontError] = useFonts({ GolosText_400Regular, GolosText_500Medium, GolosText_600SemiBold, Geologica_600SemiBold: require('./assets/fonts/Geologica-600.ttf') });
  const scheme = useColorScheme();
  if (!fontsReady && !fontError) return <View style={{ flex: 1, backgroundColor: paletteFor(scheme === 'dark').ground }} />;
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

const makeStyles = (c: Palette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent'
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12
  },
  screen: { flex: 1 },
  accountError: { paddingHorizontal: 16, paddingVertical: 10, gap: 6, alignItems: 'flex-start' },
  toastLane: {
    position: 'absolute',
    left: 24,
    right: 24,
    alignItems: 'center'
  }
});
