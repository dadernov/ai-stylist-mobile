import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { Camera, ImagePlus } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { PaperName, PAPERS, RADII, TYPE } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';
import { useT } from '../../constants/i18n';
import { analyzeImage, AiResult, prepareGarmentPhoto, sendCategoryFeedback } from '../../services/ai';
import { accountKey, decodeTraits } from '../../services/accountStorage';
import { saveJson } from '../../services/storage';
import { closetHasContent } from '../../services/closetSync';
import { Session } from '../../services/auth';
import { askReadyNotificationPermission } from '../../services/readyNotification';
import { tryOnContext } from '../../services/tryOnJobs';
import { suggestItemName } from '../../domain/itemName';
import { needsCheck } from '../../domain/addQueue';
import { readingColourName } from '../../domain/flatReading';
import { colorOptions, getClosestColorName, getSectionByCategory, normalizeHex } from '../../screens/WardrobeScreen';
import { useAiConsent } from '../AiConsentContext';
import { useTryOnJobs } from '../TryOnJobsContext';
import { usePhotoPicker } from '../usePhotoPicker';
import { PhotoGuide } from '../PhotoGuide';
import { PhotoAdvice } from '../PhotoAdvice';
import { PhotoPrint } from '../PhotoPrint';
import { AppPressable } from '../AppPressable';
import { tryOnStatusLabel } from '../tryOnStatus';
import { GroundProvider, PaperBackdrop, useGround } from '../studio/PaperBackdrop';
import { paperFor } from '../studio/paper';
import { GenerationView } from '../studio/GenerationView';
import { REVEAL_TOTAL_MS } from '../studio/generationReveal';
import { PillButton } from '../ui/PillButton';
import { ChoicePill } from '../studio/Glass';
import { SaveLookButton } from '../SaveLook';
import { lookFromJob } from '../../domain/favorites';
import { font, isCutout, sheetFill, SHEET_CLOSE_MS, useReducedMotion } from '../studio/studio';
import { canTryOn, firstLookDecision, FirstLookStep, magicView, nextStep, QUESTIONS, QuestionId } from './firstLookLogic';

export type FirstLookExit = 'wardrobe' | 'recommendations';
type Source = 'camera' | 'gallery';
export type FirstLookPreference = 'gender' | 'style' | 'event';

/**
 * The AI consent before the camera or gallery opens: iOS shows one window at a time, and the photo goes to the server
 * right after. When the window was on screen, the picker waits for it to close.
 */
async function consentFirst(aiConsent: { allowed: () => Promise<boolean>; ensure: () => Promise<boolean> }) {
  if (await aiConsent.allowed()) return true;
  const granted = await aiConsent.ensure();
  await new Promise(resolve => setTimeout(resolve, SHEET_CLOSE_MS));
  return granted;
}

/**
 * Whether the flow opens for this account (firstLookDecision). Decided once and kept: the flow's own photo and
 * garment must not close it halfway. An app closed halfway has data on the next launch and goes straight to the app.
 */
export function useFirstLookGate({ pending, ready, local, unreadable, session, onRemember }: {
  pending: boolean; ready: boolean; local: boolean; unreadable: boolean; session: Session; onRemember: () => void;
}): 'checking' | 'show' | 'hide' {
  const [state, setState] = useState<'checking' | 'show' | 'hide'>('checking');
  const asked = useRef(false);
  useEffect(() => {
    if (!pending || !ready || asked.current) return;
    asked.current = true;
    const settle = (remote: boolean | null) => {
      const decision = firstLookDecision({ unreadable, local, remote });
      if (decision === 'hide-and-remember') onRemember();
      setState(decision === 'show' ? 'show' : 'hide');
    };
    if (local || unreadable) settle(null);
    else closetHasContent(session).then(settle, () => settle(null));
  }, [pending, ready, local, unreadable]);
  return pending ? state : 'hide';
}

export function FirstLook({ login, items, modelUri, onProfilePhoto, onAddItem, onPreference, onDone, onLateJob }: {
  login: string;
  items: WardrobeItem[];
  modelUri?: string;
  onProfilePhoto: (uri: string) => void;
  onAddItem: (item: WardrobeItem) => void;
  onPreference: (field: FirstLookPreference, value: string) => void;
  /** `jobId`: the try-on still running that the small window should show in the app. */
  onDone: (exit: FirstLookExit, jobId?: string) => void;
  /** «Wait in the app» was tapped before the try-on had its id: here it is. */
  onLateJob: (jobId: string) => void;
}) {
  const t = useT();
  const [step, setStep] = useState<FirstLookStep>('you');
  const [garment, setGarment] = useState<WardrobeItem | null>(null);
  const go = (from: FirstLookStep, hasGarment: boolean) => {
    const next = nextStep(from, { hasPhoto: Boolean(modelUri), hasGarment });
    if (next === 'app') onDone('wardrobe'); else setStep(next);
  };
  const piece = garment ? items.find(item => item.id === garment.id) || garment : null;
  // Every step stands on a sheet of studio paper: lilac for the person, butter while there is no garment yet, then the
  // first garment's own paper, which the try-on keeps. The colour comes from the person's clothes from the first minute.
  const { isDark } = useTheme();
  const paper: PaperName = step === 'you' ? 'lilac' : piece ? paperFor(piece) : 'butter';
  const counter = t('Шаг {step} из {total}', { step: step === 'you' ? 1 : step === 'garment' ? 2 : 3, total: 3 });
  return <PaperBackdrop paper={paper}>
    {/* The room's wall is behind every step: the status bar follows its light. */}
    <StatusBar style={isDark ? 'light' : 'dark'} />
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StepCounter.Provider value={counter}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {step === 'you' ? <YouStep modelUri={modelUri} onPhoto={onProfilePhoto} onNext={() => go('you', false)} /> : null}
          {step === 'garment' ? <GarmentStep hasPhoto={Boolean(modelUri)} garment={garment}
            onAddItem={item => { onAddItem(item); setGarment(item); }} onNext={() => go('garment', true)} onSkip={() => onDone('wardrobe')} /> : null}
          {step === 'magic' && garment && modelUri ? <MagicStep login={login} modelUri={modelUri}
            garment={items.find(item => item.id === garment.id) || garment} onPreference={onPreference} onDone={onDone} onLateJob={onLateJob} /> : null}
        </ScrollView>
      </StepCounter.Provider>
    </SafeAreaView>
  </PaperBackdrop>;
}

/** «Шаг 1 из 3», above every step's title. */
const StepCounter = createContext('');

/** A step standing on its paper: the heading, the picture and the actions, in the middle of the screen. */
function Page({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.page, { paddingBottom: 24 + insets.bottom }]}>{children}</View>;
}

/** The step's title in the display face, in the paper's ink; `written` sets it in the stylist's hand instead. */
function Heading({ title, text, written }: { title: string; text: string; written?: boolean }) {
  const counter = useContext(StepCounter);
  const { ink, soft } = useGround();
  const narrow = useWindowDimensions().width < 360;
  return <View style={styles.heading}>
    <Text style={[font('medium'), styles.counter, { color: soft }]}>{counter}</Text>
    <Text accessibilityRole="header" style={[written ? [font('medium'), styles.written] : [TYPE.screenTitle, narrow && styles.titleNarrow], { color: ink }]}>{title}</Text>
    <Text style={[font('regular'), styles.text, { color: soft }]}>{text}</Text>
  </View>;
}

function Note({ children }: { children: string }) {
  const { ink } = useGround();
  return <Text accessibilityRole="alert" style={[font('regular'), styles.text, { color: ink }]}>{children}</Text>;
}

/** A quiet way on: words in the ground's ink, no pill. */
function TextAction({ label, onPress, align = 'center' }: { label: string; onPress: () => void; align?: 'center' | 'left' }) {
  const { ink } = useGround();
  return <AppPressable accessibilityRole="button" onPress={onPress} style={[styles.textAction, align === 'left' && styles.textActionLeft]}>
    <Text style={[font('medium'), styles.textActionLabel, { color: ink, textAlign: align }]}>{label}</Text>
  </AppPressable>;
}

function SourceButtons({ onPick, disabled, secondary }: { onPick: (source: Source) => void; disabled: boolean; secondary?: boolean }) {
  const t = useT();
  return <View style={styles.actions}>
    <PillButton variant={secondary ? 'secondary' : 'primary'} icon={Camera} label={t('Снять фото')} disabled={disabled} onPress={() => onPick('camera')} />
    <PillButton variant="secondary" icon={ImagePlus} label={t('Из галереи')} disabled={disabled} onPress={() => onPick('gallery')} />
  </View>;
}

/** The first garment on its paper: a cut-out floats over a soft shadow in the paper's own deeper tone; a photo is a print. */
function GarmentShot({ item }: { item: WardrobeItem }) {
  if (!item.imageUri) return null;
  if (!isCutout(item.imageUri)) return <PhotoPrint uri={item.imageUri} style={styles.garmentPrint} accessibilityLabel={item.name} />;
  const shade = PAPERS[paperFor(item)].shade;
  return <View style={styles.garmentStage} accessible accessibilityRole="image" accessibilityLabel={item.name}>
    <View style={styles.shadow} pointerEvents="none">
      <Svg width={150} height={26}>
        <Defs>
          <RadialGradient id="first-garment-floor" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={shade} stopOpacity={0.42} />
            <Stop offset="1" stopColor={shade} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={75} cy={13} rx={75} ry={13} fill="url(#first-garment-floor)" />
      </Svg>
    </View>
    <Image source={{ uri: item.imageUri }} resizeMode="contain" style={styles.garment} />
  </View>;
}

function YouStep({ modelUri, onPhoto, onNext }: { modelUri?: string; onPhoto: (uri: string) => void; onNext: () => void }) {
  const t = useT();
  const aiConsent = useAiConsent();
  const { pickPhoto, cropModal, isPicking } = usePhotoPicker();
  // The photo check sends the photo to the server, so the advice waits for the consent. Declined, the photo is still
  // taken: it stays on the phone, and the try-on asks again.
  const [adviceAllowed, setAdviceAllowed] = useState(false);
  const [asking, setAsking] = useState(false);
  const askingNow = useRef(false);
  const pick = async (source: Source) => {
    if (askingNow.current) return;
    askingNow.current = true; setAsking(true);
    try {
      const granted = await consentFirst(aiConsent);
      const uri = await pickPhoto(source);
      if (!uri) return;
      onPhoto(uri);
      setAdviceAllowed(granted);
    } finally { askingNow.current = false; setAsking(false); }
  };
  return <Page>
    <Heading title={t('Начнём с тебя')} text={t('Нужно фото в полный рост: на нём ты будешь примерять вещи. Подойдёт и снимок из галереи.')} />
    {modelUri ? <PhotoPrint uri={modelUri} style={styles.preview} accessibilityLabel={t('Твоё фото')} /> : <PhotoGuide size="lg" />}
    {adviceAllowed ? <PhotoAdvice uri={modelUri} /> : null}
    {modelUri ? <PillButton label={t('Дальше')} onPress={onNext} /> : null}
    <SourceButtons onPick={source => void pick(source)} disabled={isPicking || asking} secondary={Boolean(modelUri)} />
    {!modelUri ? <TextAction label={t('Пропустить')} onPress={onNext} /> : null}
    {cropModal}
  </Page>;
}

function GarmentStep({ hasPhoto, garment, onAddItem, onNext, onSkip }: {
  hasPhoto: boolean; garment: WardrobeItem | null; onAddItem: (item: WardrobeItem) => void; onNext: () => void; onSkip: () => void;
}) {
  const t = useT();
  const aiConsent = useAiConsent();
  const { pickPhoto, cropModal, isPicking } = usePhotoPicker();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const request = useRef(0);
  useEffect(() => () => { request.current = -1; }, []);

  // As the wardrobe's draft saves it, from the same reading (WardrobeScreen: applyReading, handleSaveItem). A reading the
  // server is unsure of is saved as well, marked to check on its card as a batch-added item is: the flow goes on.
  const save = (photo: string, result: AiResult, category: string) => {
    const unsure = needsCheck(result);
    const hex = normalizeHex(result.dominantColor || '');
    const color = readingColourName({ colorName: result.colorName, dominantColor: hex }, getClosestColorName, colorOptions);
    const palette = [color, ...(result.palette || []).map(normalizeHex).filter(Boolean).map(getClosestColorName)]
      .filter(name => name && name !== 'Не определено');
    const pattern = result.pattern || '';
    const item: WardrobeItem = {
      id: Date.now().toString(),
      name: suggestItemName({ category, color, pattern }) || t(category),
      category, color: color || 'Не определено', season: result.season || 'Не определено', pattern: pattern || 'Не определено',
      section: getSectionByCategory(category), tags: Array.from(new Set(palette)).slice(0, 5),
      imageUri: result.bgRemovedBase64 || photo, sourceImageUri: photo, size: '', store: '', material: '',
      traits: result.traits ? decodeTraits(result.traits) : undefined, needsReview: unsure || undefined,
    };
    // Only a confident reading counts as confirmed; an unsure one waits for the person's check on the card.
    if (result.analysisId && !unsure) sendCategoryFeedback(result.analysisId, category);
    onAddItem(item);
    if (canTryOn(item)) onNext();
    else setNote(t('Вещь уже в гардеробе, но такое пока нельзя примерить. Сними что-то из одежды или обуви, или загляни в приложение.'));
  };

  // No cropper here: the server cuts the garment out of its background itself.
  const add = async (source: Source) => {
    setNote('');
    const id = ++request.current;
    if (!(await consentFirst(aiConsent))) {
      if (request.current === id) setNote(t('Без согласия не получится распознать вещь и примерить её. Можно передумать или пойти дальше без этого.'));
      return;
    }
    if (request.current !== id) return;
    const photo = await pickPhoto(source, { crop: false });
    if (!photo || request.current !== id) return;
    setBusy(true);
    try {
      const upload = await prepareGarmentPhoto(photo);
      const result = await analyzeImage(upload);
      if (request.current !== id) return;
      if (!result.category) setNote(t('Не получилось разглядеть вещь. Попробуй снять её при свете, на однотонном фоне.'));
      else save(photo, result, result.category);
    } catch {
      if (request.current === id) setNote(t('Не получилось обработать фото. Проверь интернет и попробуй ещё раз.'));
    } finally {
      if (request.current === id) setBusy(false);
    }
  };

  const leave = () => { request.current++; onSkip(); };
  return <Page>
    <Heading title={t('Теперь одна вещь')} text={hasPhoto ? t('Сфоткай что-нибудь рядом с тобой: футболку, джинсы, кроссовки. Мы вырежем фон и сразу примерим на тебя.')
      : t('Сфоткай что-нибудь рядом с тобой: футболку, джинсы, кроссовки. Мы вырежем фон и положим вещь в гардероб.')} />
    {garment?.imageUri ? <GarmentShot item={garment} /> : null}
    {busy ? <PillButton variant="secondary" busy label={t('Разглядываем вещь…')} /> : null}
    {note ? <Note>{note}</Note> : null}
    {!busy ? <SourceButtons onPick={source => void add(source)} disabled={isPicking} secondary={Boolean(garment)} /> : null}
    {/* With a garment that cannot be tried on yet, the way on is the app; with none, a quiet skip. */}
    {garment ? <PillButton label={t('В приложение')} onPress={leave} /> : <TextAction label={t('Сейчас нечего снять, пойдём дальше')} onPress={leave} />}
    {cropModal}
  </Page>;
}

function MagicStep({ login, modelUri, garment, onPreference, onDone, onLateJob }: {
  login: string; modelUri: string; garment: WardrobeItem; onPreference: (field: FirstLookPreference, value: string) => void;
  onDone: (exit: FirstLookExit, jobId?: string) => void; onLateJob: (jobId: string) => void;
}) {
  const t = useT();
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const aiConsent = useAiConsent();
  const { store, jobs } = useTryOnJobs();
  const [jobId, setJobId] = useState<string>();
  const [declined, setDeclined] = useState(false);
  const [startError, setStartError] = useState('');
  const [starting, setStarting] = useState(false);
  const [asked, setAsked] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const busy = useRef(false);
  const waiting = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  // Fixed at the first send: photos move to their folder meanwhile, and a retry must find the same job, not pay for a second.
  const inputs = useRef({ modelUri, garment });

  const start = async () => {
    if (busy.current) return;
    busy.current = true;
    setStarting(true); setStartError(''); setDeclined(false);
    try {
      if (!(await aiConsent.ensure())) { if (alive.current) setDeclined(true); return; }
      void askReadyNotificationPermission(t('Готовые образы'));
      const { modelUri: model, garment: item } = inputs.current;
      const context = await tryOnContext(model, [item]);
      await store.start({ modelUri: model, items: [item], context, tuckMode: 'auto', quality: 'quality', onJob: id => { if (alive.current) setJobId(id); if (waiting.current) onLateJob(id); } });
    } catch (error: any) {
      if (alive.current) setStartError(error?.message ? t(String(error.message)) : t('Примерка не получилась. Попробуй ещё раз.'));
    } finally {
      busy.current = false;
      if (alive.current) setStarting(false);
    }
  };
  useEffect(() => { void start(); }, []);

  const job = jobs.find(candidate => candidate.id === jobId);
  const view = declined ? 'declined' : magicView(job, Boolean(startError));
  const resultUri = job?.result?.imageUri || null;
  useEffect(() => {
    if (view !== 'ready') { setRevealed(false); return; }
    // The look sharpens out of its blur first; with reduced motion it simply crossfades.
    const timer = setTimeout(() => setRevealed(true), reduced ? 0 : REVEAL_TOTAL_MS + 100);
    return () => clearTimeout(timer);
  }, [view, reduced]);

  const question = QUESTIONS[asked];
  const answer = (id: QuestionId, value: string) => {
    if (id === 'colors') void saveJson(accountKey(login, 'favoriteColors'), value).catch(() => {});
    else onPreference(id, value);
    setAsked(index => index + 1);
  };

  if (view === 'declined') return <Page>
    <Heading title={t('Нужно твоё согласие')} text={t('Для примерки фото уходят в нейросеть, поэтому без согласия мы их не отправим. Вещь уже в гардеробе.')} />
    <PillButton label={t('Спросить ещё раз')} disabled={starting} onPress={() => void start()} />
    <PillButton variant="secondary" label={t('В приложение')} onPress={() => onDone('wardrobe')} />
  </Page>;
  if (view === 'failed') return <Page>
    <Heading title={t('Примерка не получилась')} text={t('Так бывает, и дело не в тебе. Вещь и фото уже сохранены, можно попробовать ещё раз или вернуться к этому позже.')} />
    {job?.error || startError ? <Note>{job?.error ? t(String(job.error)) : startError}</Note> : null}
    <PillButton label={t('Попробовать ещё раз')} busy={starting} onPress={() => void start()} />
    <PillButton variant="secondary" label={t('В приложение')} onPress={() => onDone('wardrobe')} />
  </Page>;
  const ready = view === 'ready';
  // The heading stays on the paper; the try-on and the questions go on a white sheet (raised black in the dark theme),
  // where the generation's own status line reads in the theme's colours.
  return <>
    <View style={styles.head}>
      <Heading written={ready} title={ready ? t('Вот и ты!') : t('Примеряем на тебя')} text={ready ? t('Твоя первая примерка готова. Дальше будет только интереснее.') : t('Это займёт около полминуты. А пока расскажи немного о себе.')} />
    </View>
    <GroundProvider paper={null}>
      <View style={[styles.sheet, { backgroundColor: sheetFill(isDark), paddingBottom: 24 + insets.bottom }]}>
        {Platform.OS === 'ios' ? <View pointerEvents="none" style={[styles.overscroll, { backgroundColor: sheetFill(isDark) }]} /> : null}
        <View style={styles.sheetBody}>
          <View accessible accessibilityLabel={ready ? t('Готовая примерка') : t('Примерка готовится')}>
            <GenerationView jobKey={jobId} busy={!ready} label={tryOnStatusLabel(job?.progress, t)} stage={job?.progress?.stage} startedAt={job?.createdAt} sourceUri={modelUri}
              photoUri={modelUri} resultUri={resultUri} radius={RADII.print} frameStyle={styles.frame}
              renderResult={fit => <Image source={{ uri: resultUri! }} resizeMode={fit} style={StyleSheet.absoluteFill} />} />
          </View>
          {!ready ? <View style={styles.questions}>
            {question ? <>
              <Text style={[TYPE.sectionTitle, { color: colors.text }]}>{t(question.title)}</Text>
              <View style={styles.choices}>
                {question.options.map(option => <ChoicePill key={option.value} label={t(option.label)} active={false} onPress={() => answer(question.id, option.value)} />)}
              </View>
              <TextAction align="left" label={t('Пропустить вопрос')} onPress={() => setAsked(index => index + 1)} />
            </> : <Text style={[font('medium'), styles.thanks, { color: colors.text }]}>{t('Спасибо! Осталось чуть-чуть.')}</Text>}
          </View> : null}
          {!ready ? <PillButton variant="secondary" label={t('Подождать в приложении')} onPress={() => { waiting.current = true; onDone('wardrobe', jobId); }} /> : null}
          {ready && job?.result?.warning ? <Note>{String(job.result.warning).split(' · ').map(part => t(part)).join('\n')}</Note> : null}
          {ready && revealed ? <>
            {job?.result ? <SaveLookButton look={lookFromJob(job)} /> : null}
            <PillButton label={t('Добавить ещё вещи')} onPress={() => onDone('wardrobe')} />
            <PillButton variant="secondary" label={t('Смотреть идеи')} onPress={() => onDone('recommendations')} />
          </> : null}
        </View>
      </View>
    </GroundProvider>
  </>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1 },
  page: { flexGrow: 1, justifyContent: 'center', gap: 16, paddingHorizontal: 24, paddingTop: 24, width: '100%', maxWidth: 480, alignSelf: 'center' },
  heading: { gap: 8 },
  counter: { fontSize: 13, lineHeight: 18 },
  titleNarrow: { fontSize: 34, lineHeight: 38 },
  written: { fontSize: 40, lineHeight: 52 },
  text: { fontSize: 15, lineHeight: 22 },
  actions: { gap: 10 },
  textAction: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: 12 },
  textActionLeft: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  textActionLabel: { fontSize: 15, lineHeight: 20, textDecorationLine: 'underline' },
  preview: { width: '62%', aspectRatio: 3 / 4, alignSelf: 'center' },
  garmentStage: { width: 200, height: 200, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  garment: { width: 180, height: 180 },
  garmentPrint: { width: 170, height: 200, alignSelf: 'center' },
  shadow: { position: 'absolute', bottom: 0 },
  head: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 24, paddingBottom: 28 },
  sheet: { flexGrow: 1, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  overscroll: { position: 'absolute', left: 0, right: 0, top: '100%', height: 600 },
  sheetBody: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: 16, paddingHorizontal: 20, paddingTop: 22 },
  // A print on the sheet, not edge to edge: the first question shows under it while the try-on runs.
  frame: { width: '80%', aspectRatio: 3 / 4, alignSelf: 'center' },
  questions: { gap: 12 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thanks: { fontSize: 15, lineHeight: 22 },
});
