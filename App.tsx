import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Easing, Linking, Platform, StyleSheet, Text, useColorScheme, useWindowDimensions, View } from 'react-native';
// Each face from its own file, so only the weights in use are bundled.
import { useFonts } from '@expo-google-fonts/golos-text/useFonts';
import { InterTight_800ExtraBold } from '@expo-google-fonts/inter-tight/800ExtraBold';
import { InterTight_900Black } from '@expo-google-fonts/inter-tight/900Black';
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium';
import { GolosText_400Regular } from '@expo-google-fonts/golos-text/400Regular';
import { GolosText_500Medium } from '@expo-google-fonts/golos-text/500Medium';
import { GolosText_600SemiBold } from '@expo-google-fonts/golos-text/600SemiBold';
import { StudioBackdrop } from './src/components/studio/StudioBackdrop';
import { Images, LucideIcon, PersonStanding, Shirt, Sun, UserRound } from 'lucide-react-native';
import { StageBackdrop } from './src/components/stage/StageBackdrop';
import { StageToast } from './src/components/stage/StageToast';
import { HouseLights } from './src/components/stage/HouseLights';
import { stageColors } from './src/components/stage/tokens';
import { Wordmark } from './src/components/studio/Wordmark';
import { StageButton } from './src/components/stage/StageButton';
import { fitLines, font, INK, INK_ON_DARK, inkSoft, useReducedMotion } from './src/components/studio/studio';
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
import { STAGE, ThemeColors } from './src/constants/theme';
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
import { Gender, isGender } from './src/types/profile';
import { TryOnJobsProvider, useTryOnJobs } from './src/components/TryOnJobsContext';
import { GenerationDockProvider } from './src/components/GenerationDock';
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

// While the account loads: the house lights come on over the stage, then the wordmark (all at once with reduced motion).
function LoadingScreen() {
  const styles = useThemedStyles(makeStyles);
  const reduced = useReducedMotion();
  const dark = useRef(new Animated.Value(reduced ? 0 : 1)).current;
  const mark = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) { dark.setValue(0); mark.setValue(1); return; }
    const run = Animated.sequence([
      Animated.timing(dark, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(mark, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE_DRIVER })
    ]);
    run.start();
    return () => run.stop();
  }, [dark, mark, reduced]);

  return (
    <StageBackdrop light="spot" floor={0.62}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: STAGE.black, opacity: dark }]} />
      <View style={styles.loadingWrap}>
        <Animated.View style={{ opacity: mark }}>
          <Wordmark width={196} />
        </Animated.View>
      </View>
    </StageBackdrop>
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
  // Signed in from the form: the house lights come up once over the first screen of the app.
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
  // The studio fills the whole screen; only the content keeps inside the safe area.
  return <StudioBackdrop><SafeAreaView style={{ flex: 1 }}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    {claim ? <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
      <Text accessibilityRole="header" style={[font('semibold'), { color: isDark ? INK_ON_DARK : INK, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 }]}>{t('Гардероб на устройстве')}</Text>
      <Text style={[font('regular'), { color: inkSoft(isDark), fontSize: 16, lineHeight: 24, marginBottom: 8 }]}>{t('Перенести прежние вещи и образы в аккаунт {login}? Подтверди, только если это твой гардероб.', { login: claim.login })}</Text>
      <StageButton label={t('Перенести мой гардероб')} onPress={() => void activate(claim, true)} />
      <StageButton variant="secondary" label={t('Начать без переноса')} onPress={() => {
        void startWithoutLegacy(claim.login).then(() => activate(claim)).catch(() => setError(t('Не удалось сохранить выбор. Попробуй ещё раз.')));
      }} />
    </View> : <AuthScreen initialMode={authMode} notice={error} onAuthenticated={next => { setSignedInAt(Date.now()); void activate(next); }} />}
    {/* Over the cover's paper red can't be read: the sign-in screen says it on its sheet; here the page is white or black. */}
    {error && claim ? <Text accessibilityRole="alert" style={[font('regular'), { padding: 20, fontSize: 15, lineHeight: 22, color: colors.danger }]}>{error}</Text> : null}
  </SafeAreaView></StudioBackdrop>;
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
        onOpenHistory={item => openLooksHistory(item.id)}
        onStyleWith={item => { setIdeasAnchor({ id: item.id, at: Date.now() }); openIdeas(); }} />;
    }
    // The try-on's error screens open the support window prefilled: onSupport({ screen: 'tryon-runway', error }).
    if (activeTab === 'fitting')
      return (
        <FittingScreen
          items={items}
          onSupport={onSupport}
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
        onModelChange={(uri) => {
          setModelUri(uri);
          storeProfilePhoto(uri, (stored) => setModelUri((current) => (current === uri ? stored : current)));
        }}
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
    return <HelpProvider><FavoritesProvider value={favoritesApi}><FirstLook login={session.login} items={items} modelUri={modelUri || avatarUri} onProfilePhoto={changeAvatar}
      onAddItem={item => handleItemsChange(current => [item, ...current])}
      onPreference={(field, value) => {
        if (field === 'gender') { if (isGender(value)) setGender(value); }
        else setLastContext(current => ({ ...current, [field]: value }));
      }}
      onLateJob={setFirstLookJob} onSupport={onSupport}
      onDone={(exit, jobId) => { setActiveTab(exit === 'recommendations' ? 'daily' : exit); if (jobId) setFirstLookJob(jobId); onFirstLookDone(); }} />
      <HelpPill top={insets.top + 12} onPress={() => onSupport({ screen: 'first-look' })} />
      {lightsUp ? <HouseLights key={lightsUp} /> : null}</FavoritesProvider></HelpProvider>;
  }


  return (
    <StudioBackdrop>
    <HelpProvider>
    <SafeAreaView style={[styles.container, { paddingTop: insets.top }]} edges={['left', 'right']}>
      {/* Try-ons run above every screen; the folded window sits over the fitting room's own button. */}
      <FavoritesProvider value={favoritesApi}>
      <GenerationDockProvider items={items} modelUri={modelUri || avatarUri} bottom={tabBarSpace + 76} initialDocked={firstLookJob}
        onModelChange={uri => { setModelUri(uri); storeProfilePhoto(uri, stored => setModelUri(current => (current === uri ? stored : current))); }}
        onSupport={onSupport}>
      {accountError ? <View style={styles.accountError}>
        <Text accessibilityRole="alert" style={[font('regular'), { color: colors.danger, flexShrink: 1, fontSize: 14, lineHeight: 20 }]}>{accountError}</Text>
        <StageButton variant="link" label={t('Написать в поддержку')} onPress={() => onSupport({ screen: activeTab, error: accountError })} />
      </View> : null}
      <View style={[styles.content, { paddingBottom: tabBarSpace }]}>{screen}</View>

      <TabBar active={activeTab} bottom={tabBottom}
        onSelect={key => { setLooksPart('favorites'); setLooksItemId(undefined); setWardrobeDetailId(undefined); setActiveTab(key); }} />

      {/* «Помощь»: the support window from every tab, always at the top right, level with the screen's title (the
          screens keep their title rows clear of it: useHelpRoom). Sheets and windows are drawn over it. */}
      <HelpPill top={insets.top + 12} onPress={() => onSupport({ screen: activeTab })} />

      {toastMessage ? (
        // The lane spans the screen 24 pt in from each edge and centres the slip: on a phone it fills the lane, on a wide screen it stops at 480 in the middle.
        <View pointerEvents="none" style={[styles.toastLane, { bottom: tabBarSpace + 12 }]}>
          <StageToast message={toastMessage} tone={/не удал|не читается|ошибк/i.test(toastMessage) ? 'error' : 'info'} progress={toastAnim} />
        </View>
      ) : null}
      </GenerationDockProvider>
      </FavoritesProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {lightsUp ? <HouseLights key={lightsUp} /> : null}
    </SafeAreaView>
    </HelpProvider>
    </StudioBackdrop>
  );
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
 * The tab bar: five tabs, each an icon with its name under it (Golos 11–12 pt), a fifth of the width and 52 pt tall. The
 * active one in full ink with the tally dot lit over its icon, the others soft. No capsule. Every tab keeps its role and
 * Russian label for screen readers and the QA harness.
 */
function TabBar({ active, onSelect, bottom }: { active: TabKey; onSelect: (key: TabKey) => void; bottom: number }) {
  const { isDark } = useTheme();
  const t = useT();
  const { width } = useWindowDimensions();
  // A narrow phone: a smaller word, so the longest name fits in every language.
  const narrow = width < 360;
  const c = stageColors(isDark);
  return (
    <View accessibilityRole="tablist" style={[tabStyles.strip, { height: TAB_STRIP_HEIGHT + bottom, paddingBottom: bottom, backgroundColor: c.ground, borderTopColor: c.line }]}>
      {TABS.map(tab => {
        const isActive = tab.key === active;
        const Icon = TAB_ICONS[tab.key];
        const ink = isActive ? c.ink : c.soft;
        return (
          <AppPressable key={tab.key} haptics="selection" style={tabStyles.tab}
            accessibilityRole="tab" accessibilityLabel={t(tab.label)} accessibilityState={{ selected: isActive }} onPress={() => onSelect(tab.key)}>
            <View style={tabStyles.iconBox}>
              {/* The active tab is the ink and a heavier line, nothing more: a red dot there read as a badge. */}
              <Icon size={23} strokeWidth={isActive ? 2.1 : 1.5} color={ink} />
            </View>
            <Text style={[font(isActive ? 'semibold' : 'medium'), tabStyles.name, narrow && tabStyles.nameNarrow, { color: ink }]} {...fitLines(t(tab.label), 1, 0.8)}>{t(tab.label)}</Text>
          </AppPressable>
        );
      })}
    </View>
  );
}

const tabStyles = StyleSheet.create({
  // From the bottom edge of the screen, over the home indicator's room (`bottom`), with a hairline on top.
  strip: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'stretch', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 3 },
  tab: { flex: 1, minHeight: TAB_TOUCH, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 2 },
  iconBox: { width: 28, height: 26, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 12, lineHeight: 15, letterSpacing: 0 },
  nameNarrow: { fontSize: 11, lineHeight: 14 }
});

export default function App() {
  // «Подиум»'s faces: Golos Text for the interface, Inter Tight for exit numbers and display lines, IBM Plex Mono for the
  // show notes. Shown before they load, every title would jump.
  const [fontsReady, fontError] = useFonts({ GolosText_400Regular, GolosText_500Medium, GolosText_600SemiBold,
    InterTight_800ExtraBold, InterTight_900Black, IBMPlexMono_400Regular, IBMPlexMono_500Medium });
  const scheme = useColorScheme();
  if (!fontsReady && !fontError) return <View style={{ flex: 1, backgroundColor: scheme === 'dark' ? STAGE.black : STAGE.cyclorama }} />;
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
  // The backdrop (StudioBackdrop: the stage in the current light) shows through every screen.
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
    paddingHorizontal: 32
  },
  accountError: { paddingHorizontal: 16, paddingVertical: 10, gap: 6, alignItems: 'flex-start' },
  // --- Тост: a slip over the tab bar (StageToast) ---
  toastLane: {
    position: 'absolute',
    left: 24,
    right: 24,
    alignItems: 'center'
  }
});
