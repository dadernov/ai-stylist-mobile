import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, ImagePlus, Shirt } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { RADII } from '../../constants/theme';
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
import { checkPhoto, PhotoAdvice, usePhotoCheckState, usePhotoWords } from '../PhotoAdvice';
import { tryOnLine } from '../runway/statusLine';
import { FailureScreen, useFailureReason } from '../runway/FailureScreen';
import { OnSupport, useSupport } from '../runway/support';
import { usePlan } from '../beta/PlanContext';
import { photoVerdict, PhotoVerdict } from '../../domain/photoFitness';
import { failureKind } from '../../domain/tryOnFailure';
import { GroundProvider } from '../studio/PaperBackdrop';
import { usePieceAspect } from '../studio/Garment';
import { GenerationView } from '../studio/GenerationView';
import { REVEAL_TOTAL_MS } from '../studio/generationReveal';
import { useImageAspect } from '../studio/useImageAspect';
import { ChoicePill } from '../studio/Glass';
import { SaveLookButton } from '../SaveLook';
import { lookFromJob } from '../../domain/favorites';
import { Flash } from '../stage/Flash';
import { Spot } from '../stage/Spot';
import { StageBackdrop, StageLight, useStageScene } from '../stage/StageBackdrop';
import { StageButton } from '../stage/StageButton';
import { useStageColors } from '../stage/tokens';
import { STAGE_IMAGES } from '../stage/images';
import { display, font, SHEET_CLOSE_MS, useReducedMotion } from '../studio/studio';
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

/**
 * The first run, on the same stage as the app, one thing in the light at a time: your photo standing in the spot, then
 * your first garment, then the first try-on (a flash when it is ready). Each step: «Шаг 1 из 3», a one-line title, one
 * line of text and one main button. The steps, their conditions and what they save are firstLookLogic's and unchanged.
 */
export function FirstLook({ login, items, modelUri, onProfilePhoto, onAddItem, onPreference, onDone, onLateJob, onSupport }: {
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
  /** «Написать в поддержку» on a failed first try-on; without it the app's own (beta/Support's useSupport). */
  onSupport?: OnSupport;
}) {
  const t = useT();
  const [step, setStep] = useState<FirstLookStep>('you');
  const [garment, setGarment] = useState<WardrobeItem | null>(null);
  const [flash, setFlash] = useState(0);
  const go = (from: FirstLookStep, hasGarment: boolean) => {
    const next = nextStep(from, { hasPhoto: Boolean(modelUri), hasGarment });
    if (next === 'app') onDone('wardrobe'); else setStep(next);
  };
  const { isDark } = useTheme();
  const counter = t('Шаг {step} из {total}', { step: step === 'you' ? 1 : step === 'garment' ? 2 : 3, total: 3 });
  // The photo and the garment stand in a cone of light; the first exit brings its own pool (it scrolls with the print).
  const light: StageLight = step === 'magic' ? 'none' : 'spot';
  return <StageBackdrop light={light} floor={0.62}>
    <GroundProvider paper={null}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <StepCounter.Provider value={counter}>
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {step === 'you' ? <YouStep modelUri={modelUri} onPhoto={onProfilePhoto} onNext={() => go('you', false)} /> : null}
            {step === 'garment' ? <GarmentStep hasPhoto={Boolean(modelUri)} garment={garment}
              onAddItem={item => { onAddItem(item); setGarment(item); }} onNext={() => go('garment', true)} onSkip={() => onDone('wardrobe')} /> : null}
            {step === 'magic' && garment && modelUri ? <MagicStep login={login} modelUri={modelUri} onPhoto={onProfilePhoto} onSupport={onSupport}
              garment={items.find(item => item.id === garment.id) || garment} onPreference={onPreference} onDone={onDone} onLateJob={onLateJob}
              onReveal={() => setFlash(value => value + 1)} /> : null}
          </ScrollView>
        </StepCounter.Provider>
      </SafeAreaView>
      {/* The first exit is photographed: one flash as the try-on is revealed (none under reduced motion). */}
      <Flash fire={flash} />
    </GroundProvider>
  </StageBackdrop>;
}

/** «Шаг 1 из 3», above every step's title. */
const StepCounter = createContext('');

/** A step on the stage: the heading, what stands in the light, the actions. */
function Page({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.page, { paddingBottom: 24 + insets.bottom }]}>{children}</View>;
}

/** The step: «Шаг 1 из 3» in plain words, its title on one line (Inter Tight 800, sentence case), one line in Golos. */
function Heading({ title, text }: { title: string; text: string }) {
  const counter = useContext(StepCounter);
  const c = useStageColors();
  return <View style={styles.heading}>
    <Text style={[font('regular'), styles.counter, { color: c.soft }]}>{counter}</Text>
    <Text accessibilityRole="header" style={[display(800, title), styles.title, { color: c.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{title}</Text>
    <Text style={[font('regular'), styles.text, { color: c.soft }]}>{text}</Text>
  </View>;
}

/** Something to say (a problem, a hint): in words, with the tally dot. */
function Note({ children }: { children: string }) {
  const c = useStageColors();
  return <View accessibilityRole="alert" style={styles.note}>
    <View style={[styles.noteDot, { backgroundColor: c.tally, shadowColor: c.tally }]} />
    <Text style={[font('regular'), styles.noteText, { color: c.ink }]}>{children}</Text>
  </View>;
}

/** A quiet way on: words, no frame. */
function TextAction({ label, onPress, align = 'center' }: { label: string; onPress: () => void; align?: 'center' | 'left' }) {
  return <StageButton variant="link" label={label} onPress={onPress} style={[styles.textAction, align === 'left' && styles.textActionLeft]} />;
}

function SourceButtons({ onPick, disabled, secondary }: { onPick: (source: Source) => void; disabled: boolean; secondary?: boolean }) {
  const t = useT();
  return <View style={secondary ? styles.pair : styles.actions}>
    <StageButton variant={secondary ? 'secondary' : 'primary'} icon={Camera} label={t('Снять фото')} disabled={disabled} onPress={() => onPick('camera')}
      compact={secondary} style={secondary ? styles.half : null} />
    <StageButton variant="secondary" icon={ImagePlus} label={t('Из галереи')} disabled={disabled} onPress={() => onPick('gallery')}
      compact={secondary} style={secondary ? styles.half : null} />
  </View>;
}

/** The room a subject stands in: as wide as the page, about half the screen tall, with space under it for the floor. */
function useStageBox() {
  const { width, height } = useWindowDimensions();
  const boxWidth = Math.min(width - 48, 400);
  return { width: boxWidth, height: Math.round(Math.max(220, Math.min(height * 0.36, 340))) };
}

/** Your photo standing in the light, as a framed print; none yet: the two figures of a good and a bad photo, on the floor. */
function YouInLight({ uri }: { uri?: string }) {
  const t = useT();
  const box = useStageBox();
  const aspect = useImageAspect(uri);
  if (!uri) return <View style={[styles.subject, { width: box.width, height: box.height * 0.8 }]}>
    <Spot width={box.width} height={box.height * 0.8 - 16} style={StyleSheet.absoluteFill} />
    <View style={styles.guide}><PhotoGuide size="lg" /></View>
  </View>;
  return <View style={[styles.subject, { width: box.width, height: box.height + Math.round(box.height * 0.14) }]} accessible accessibilityRole="image" accessibilityLabel={t('Твоё фото')}>
    {aspect === undefined ? null : <Spot uri={uri} aspect={aspect} framed width={box.width} height={box.height} />}
  </View>;
}

/** The first garment standing in the light, its name under it; until it is here, an empty frame with a garment's outline. */
function FirstGarment({ item }: { item: WardrobeItem | null }) {
  const t = useT();
  const c = useStageColors();
  const box = useStageBox();
  const aspect = usePieceAspect(item ?? undefined);
  return <View style={{ width: box.width, alignSelf: 'center' }}>
    <View style={[styles.subject, { width: box.width, height: box.height + Math.round(box.height * 0.14) }]}
      accessible={Boolean(item)} accessibilityRole="image" accessibilityLabel={item ? item.name : undefined}>
      {item?.imageUri ? (aspect === undefined ? null : <Spot uri={item.imageUri} aspect={aspect} width={box.width} height={box.height} style={styles.spotFront} />) : <>
        <Spot width={box.width} height={box.height} style={styles.spotFront} />
        <View style={[styles.emptyGarment, { left: (box.width - box.height * 0.62) / 2, top: box.height * 0.18, width: box.height * 0.62, height: box.height * 0.78, borderColor: c.edge }]}
          accessible accessibilityLabel={t('Здесь будет твоя вещь')}>
          <Shirt size={34} strokeWidth={1.2} color={c.soft} />
        </View>
      </>}
    </View>
    {item ? <Text style={[font('medium'), styles.garmentName, { color: c.ink }]} numberOfLines={2}>{item.name}</Text> : null}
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
  // The photo check decides the way on: a photo the try-on cannot use does not go further («Снять другое фото», the
  // reason said above it); while it is checked, «Дальше» waits a moment. Declined consent: no check, the way stays open.
  const { verdict } = usePhotoCheckState(modelUri);
  const blocked = Boolean(modelUri) && verdict.tier === 'blocking';
  const checking = Boolean(modelUri) && adviceAllowed && verdict.tier === 'checking';
  return <Page>
    <Heading title={blocked ? t('Это фото не подойдёт') : t('Начнём с тебя')}
      text={blocked ? t('Примерка на нём не получится. Нужно фото в полный рост: в кадре только ты, видно лицо и стопы.')
        : t('Нужно фото в полный рост: на нём ты будешь примерять вещи. Подойдёт и снимок из галереи.')} />
    <YouInLight uri={modelUri} />
    {adviceAllowed || blocked ? <PhotoAdvice uri={modelUri} /> : null}
    {blocked ? <>
      <StageButton icon={Camera} label={t('Снять другое фото')} disabled={isPicking || asking} onPress={() => void pick('camera')} />
      <StageButton variant="secondary" icon={ImagePlus} label={t('Из галереи')} disabled={isPicking || asking} onPress={() => void pick('gallery')} />
    </> : <>
      {modelUri ? <StageButton label={t('Дальше')} busy={checking} accessibilityHint={checking ? t('Проверяем фото…') : undefined} onPress={onNext} /> : null}
      <SourceButtons onPick={source => void pick(source)} disabled={isPicking || asking} secondary={Boolean(modelUri)} />
    </>}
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
      cutoutMeta: result.bgRemovedBase64 ? result.cutoutMeta : undefined,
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
    <FirstGarment item={garment?.imageUri ? garment : null} />
    {busy ? <StageButton variant="secondary" busy label={t('Разглядываем вещь…')} /> : null}
    {note ? <Note>{note}</Note> : null}
    {!busy ? <SourceButtons onPick={source => void add(source)} disabled={isPicking} secondary={Boolean(garment)} /> : null}
    {/* With a garment that cannot be tried on yet, the way on is the app; with none, a quiet skip. */}
    {garment ? <StageButton label={t('В приложение')} onPress={leave} /> : <TextAction label={t('Сейчас нечего снять, пойдём дальше')} onPress={leave} />}
    {cropModal}
  </Page>;
}

function MagicStep({ login, modelUri, garment, onPhoto, onSupport, onPreference, onDone, onLateJob, onReveal }: {
  login: string; modelUri: string; garment: WardrobeItem; onPhoto: (uri: string) => void; onSupport?: OnSupport;
  onPreference: (field: FirstLookPreference, value: string) => void;
  onDone: (exit: FirstLookExit, jobId?: string) => void; onLateJob: (jobId: string) => void; onReveal: () => void;
}) {
  const t = useT();
  const c = useStageColors();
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
  // The photo is checked before the first try-on: it never starts by itself on a photo the try-on cannot use (blocked), nor
  // on one the check could not see (unchecked: it waits for a tap that knows it). A warning does not hold it back.
  const [gate, setGate] = useState<{ state: 'checking' | 'blocked' | 'unchecked'; verdict?: PhotoVerdict } | null>(null);
  const confirmed = useRef(false);
  const support = useSupport(onSupport);
  const plan = usePlan().plan ?? undefined;
  const words = usePhotoWords();
  const reasonOf = useFailureReason();
  const { pickPhoto, cropModal, isPicking } = usePhotoPicker();
  const { height: windowHeight } = useWindowDimensions();

  const start = async () => {
    if (busy.current) return;
    busy.current = true;
    setStarting(true); setStartError(''); setDeclined(false);
    try {
      if (!(await aiConsent.ensure())) { if (alive.current) setDeclined(true); return; }
      if (!jobId) {
        if (alive.current) setGate({ state: 'checking' });
        const found = await checkPhoto(inputs.current.modelUri);
        if (!alive.current) return;
        const verdict = photoVerdict(found ? 'done' : 'failed', found);
        if (verdict.tier === 'blocking') { setGate({ state: 'blocked', verdict }); return; }
        if (verdict.tier === 'unchecked' && !confirmed.current) { setGate({ state: 'unchecked', verdict }); return; }
        setGate(null);
      }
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
  // A new photo chosen here (the old one could not be tried on): checked, and the first try-on goes on with it.
  const replacing = useRef(false);
  useEffect(() => {
    if (!replacing.current || modelUri === inputs.current.modelUri) return;
    replacing.current = false;
    inputs.current = { modelUri, garment: inputs.current.garment };
    confirmed.current = false;
    void start();
  }, [modelUri]);
  const replacePhoto = async (source: Source) => {
    const uri = await pickPhoto(source);
    if (!uri) return;
    replacing.current = true;
    onPhoto(uri);
  };

  const job = jobs.find(candidate => candidate.id === jobId);
  const view = declined ? 'declined' : magicView(job, Boolean(startError));
  const resultUri = job?.result?.imageUri || null;
  useEffect(() => {
    if (view !== 'ready') { setRevealed(false); return; }
    // The look sharpens out of its blur first; with reduced motion it simply crossfades.
    const timer = setTimeout(() => setRevealed(true), reduced ? 0 : REVEAL_TOTAL_MS + 100);
    return () => clearTimeout(timer);
  }, [view, reduced]);
  // Revealed: the camera flashes once over the stage.
  useEffect(() => { if (revealed) onReveal(); }, [revealed]);

  const question = QUESTIONS[asked];
  const answer = (id: QuestionId, value: string) => {
    if (id === 'colors') void saveJson(accountKey(login, 'favoriteColors'), value).catch(() => {});
    else onPreference(id, value);
    setAsked(index => index + 1);
  };

  if (!job && gate?.state === 'blocked') return <Page>
    <Heading title={t('Это фото не подойдёт')} text={words.advice(gate.verdict?.issue) || t('Примерка на нём не получится. Нужно фото в полный рост: в кадре только ты, видно лицо и стопы.')} />
    <YouInLight uri={modelUri} />
    <StageButton icon={Camera} label={t('Снять другое фото')} disabled={isPicking} onPress={() => void replacePhoto('camera')} />
    <StageButton variant="secondary" icon={ImagePlus} label={t('Из галереи')} disabled={isPicking} onPress={() => void replacePhoto('gallery')} />
    <TextAction label={t('В приложение')} onPress={() => onDone('wardrobe')} />
    {cropModal}
  </Page>;
  if (!job && gate?.state === 'unchecked') return <Page>
    <Heading title={t('Фото не проверено')} text={t('Сейчас не получилось проверить фото. Примерить можно, но если на нём не видно лица или стоп, результат выйдет хуже.')} />
    <YouInLight uri={modelUri} />
    <StageButton label={t('Примерить')} busy={starting} onPress={() => { confirmed.current = true; void start(); }} />
    <StageButton variant="secondary" label={t('В приложение')} onPress={() => onDone('wardrobe')} />
  </Page>;
  if (!job && gate?.state === 'checking') return <Page>
    <Heading title={t('Примеряем на тебя')} text={t('Сначала проверим фото: это пара секунд.')} />
    <YouInLight uri={modelUri} />
    <StageButton variant="secondary" busy label={t('Проверяем фото…')} />
  </Page>;
  if (view === 'declined') return <Page>
    <Heading title={t('Нужно твоё согласие')} text={t('Для примерки фото уходят в нейросеть, поэтому без согласия мы их не отправим. Вещь уже в гардеробе.')} />
    <StageButton label={t('Спросить ещё раз')} disabled={starting} onPress={() => void start()} />
    <StageButton variant="secondary" label={t('В приложение')} onPress={() => onDone('wardrobe')} />
  </Page>;
  if (view === 'failed') {
    // The first try-on did not finish: the same screens as in the app (runway/FailureScreen), and the way into the app.
    const error = job?.error ? t(String(job.error)) : startError;
    const kind = failureKind({ status: job?.status || 'retry', error, plan });
    const reason = reasonOf(kind, error, modelUri, plan);
    return <View style={[styles.page, styles.failedPage, { paddingBottom: 24 + insets.bottom }]}>
      <View style={{ height: Math.max(340, Math.min(540, windowHeight - insets.top - insets.bottom - 120)) }}>
        <FailureScreen kind={kind} jobKey={jobId || 'first-look'} photoUri={modelUri} plan={plan} reason={reason} retrying={starting}
          onRetry={kind === 'server' || kind === 'busy' || kind === 'offline' ? () => void start() : undefined}
          onReplacePhoto={kind === 'photo' ? () => { setJobId(undefined); setStartError(''); setGate({ state: 'blocked' }); } : undefined}
          onSupport={support ? () => support({ screen: 'first-look', error }) : undefined} />
      </View>
      <StageButton variant="secondary" label={t('В приложение')} onPress={() => onDone('wardrobe')} />
      {cropModal}
    </View>;
  }
  const ready = view === 'ready';
  // The first exit: the try-on develops in a print standing in the light (the generation's own view, untouched); the
  // questions wait under it while it runs, and the ways on come once it is revealed.
  return <View style={[styles.page, styles.magic, { paddingBottom: 24 + insets.bottom }]}>
    <Heading title={ready ? t('Вот и ты!') : t('Примеряем на тебя')} text={ready ? t('Твоя первая примерка готова. Дальше будет только интереснее.') : t('Это займёт около полминуты. А пока расскажи немного о себе.')} />
    <View>
      <View style={styles.print} accessible accessibilityLabel={ready ? t('Готовая примерка') : t('Примерка готовится')}>
        <Image source={c.show ? STAGE_IMAGES.floorPool.source : STAGE_IMAGES.contactShadow.source} resizeMode="stretch" fadeDuration={0}
          style={c.show ? styles.printPool : styles.printShadow} />
        <GenerationView jobKey={jobId} busy={!ready} label={tryOnLine(jobId, job?.progress, t)} stage={job?.progress?.stage} startedAt={job?.createdAt} sourceUri={modelUri}
          photoUri={modelUri} resultUri={resultUri} garments={[garment.imageUri]} radius={RADII.print} frameStyle={styles.frame}
          renderResult={fit => <Image source={{ uri: resultUri! }} resizeMode={fit} style={StyleSheet.absoluteFill} />} />
      </View>
    </View>
    {!ready ? <View style={styles.questions}>
      {question ? <>
        <Text style={[font('semibold'), styles.question, { color: c.ink }]}>{t(question.title)}</Text>
        <View style={styles.choices}>
          {question.options.map(option => <ChoicePill key={option.value} label={t(option.label)} active={false} onPress={() => answer(question.id, option.value)} />)}
        </View>
        <TextAction align="left" label={t('Пропустить вопрос')} onPress={() => setAsked(index => index + 1)} />
      </> : <Text style={[font('medium'), styles.thanks, { color: c.ink }]}>{t('Спасибо! Осталось чуть-чуть.')}</Text>}
    </View> : null}
    {!ready ? <StageButton variant="secondary" label={t('Подождать в приложении')} onPress={() => { waiting.current = true; onDone('wardrobe', jobId); }} /> : null}
    {ready && job?.result?.warning ? <Note>{String(job.result.warning).split(' · ').map(part => t(part)).join('\n')}</Note> : null}
    {ready && revealed ? <>
      {job?.result ? <SaveLookButton look={lookFromJob(job)} /> : null}
      <StageButton label={t('Добавить ещё вещи')} onPress={() => onDone('wardrobe')} />
      <StageButton variant="secondary" label={t('Смотреть идеи')} onPress={() => onDone('recommendations')} />
    </> : null}
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1 },
  page: { flexGrow: 1, justifyContent: 'center', gap: 16, paddingHorizontal: 24, paddingTop: 20, width: '100%', maxWidth: 480, alignSelf: 'center' },
  magic: { justifyContent: 'flex-start' },
  failedPage: { justifyContent: 'flex-start' },
  heading: { gap: 6, marginBottom: 4 },
  counter: { fontSize: 14, lineHeight: 19 },
  title: { fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  garmentName: { fontSize: 16, lineHeight: 21, textAlign: 'center', marginTop: 2 },
  emptyGarment: { position: 'absolute', borderWidth: 1, borderStyle: 'dashed', borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 15, lineHeight: 22 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  noteDot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, shadowOpacity: 0.9, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  noteText: { flexShrink: 1, fontSize: 15, lineHeight: 22 },
  actions: { gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  textAction: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: 12 },
  textActionLeft: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  subject: { alignSelf: 'center', alignItems: 'center' },
  guide: { position: 'absolute', left: 0, right: 0, bottom: 12, alignItems: 'center' },
  spotFront: { position: 'absolute', left: 0, top: 0 },
  // The try-on as a print standing in the light: the pool on the floor at its foot (a contact shadow in the studio).
  print: { alignSelf: 'center', width: '82%' },
  printPool: { position: 'absolute', left: '-30%', right: '-30%', bottom: -34, height: 80 },
  printShadow: { position: 'absolute', left: '-6%', right: '-6%', bottom: -10, height: 22 },
  frame: { width: '100%', aspectRatio: 3 / 4, alignSelf: 'center' },
  questions: { gap: 12 },
  question: { fontSize: 19, lineHeight: 24, letterSpacing: -0.2 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thanks: { fontSize: 15, lineHeight: 22 },
});
