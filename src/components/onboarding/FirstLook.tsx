import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, ImagePlus } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { RADIUS, shadow, TYPE } from '../../constants/theme';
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
import { tryOnLine } from '../tryon/statusLine';
import { FailureScreen, useFailureReason } from '../tryon/FailureScreen';
import { OnSupport, useSupport } from '../tryon/support';
import { usePlan } from '../beta/PlanContext';
import { photoVerdict, PhotoVerdict } from '../../domain/photoFitness';
import { failureKind } from '../../domain/tryOnFailure';
import { usePieceAspect } from '../studio/Garment';
import { GenerationView } from '../studio/GenerationView';
import { REVEAL_TOTAL_MS } from '../studio/generationReveal';
import { useImageAspect } from '../studio/useImageAspect';
import { Choice } from '../kit/Choice';
import { Flash } from '../kit/Flash';
import { Spot } from '../kit/Spot';
import { Backdrop } from '../kit/Backdrop';
import { Button } from '../kit/Button';
import { Notice } from '../kit/Notice';
import { usePalette } from '../kit/palette';
import { display, font } from '../kit/text';
import { SHEET_CLOSE_MS, useReducedMotion } from '../kit/motion';
import { SaveLookButton } from '../SaveLook';
import { lookFromJob } from '../../domain/favorites';
import { canTryOn, firstLookDecision, FirstLookStep, magicView, nextStep, QUESTIONS, QuestionId } from './firstLookLogic';
import { SupportLink } from '../beta/SupportLink';
import { SampleShelf } from '../start/SampleShelf';
import { missingSamples, SampleKey, SAMPLES } from '../../domain/samples';
import { loadSamples } from '../../services/samples';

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
    if (next === 'app') onDone('recommendations'); else setStep(next);
  };
  const { isDark } = useTheme();
  const counter = t('Шаг {step} из {total}', { step: step === 'you' ? 1 : step === 'garment' ? 2 : 3, total: 3 });
  return <Backdrop>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <StepCounter.Provider value={counter}>
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {step === 'you' ? <YouStep modelUri={modelUri} onPhoto={onProfilePhoto} onNext={() => go('you', false)} /> : null}
            {step === 'garment' ? <GarmentStep hasPhoto={Boolean(modelUri)} garment={garment} items={items}
              onAddItem={item => { onAddItem(item); setGarment(item); }} onNext={() => go('garment', true)} onSkip={() => onDone('recommendations')} /> : null}
            {step === 'magic' && garment && modelUri ? <MagicStep login={login} modelUri={modelUri} onPhoto={onProfilePhoto} onSupport={onSupport}
              garment={items.find(item => item.id === garment.id) || garment} onPreference={onPreference} onDone={onDone} onLateJob={onLateJob}
              onReveal={() => setFlash(value => value + 1)} onAnother={() => { setGarment(null); setStep('garment'); }} /> : null}
          </ScrollView>
        </StepCounter.Provider>
      </SafeAreaView>
      {/* The first exit is photographed: one flash as the try-on is revealed (none under reduced motion). */}
      <Flash fire={flash} />
  </Backdrop>;
}

/** «Шаг 1 из 3», above every step's title. */
const StepCounter = createContext('');

/**
 * A step: the heading at the top (always at the same height, its counter level with «Поддержка»), the subject in the
 * middle of what is left, the actions at the foot. A short phone scrolls.
 */
function Page({ heading, actions, children }: { heading: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.page, { paddingBottom: 16 + insets.bottom }]}>
    {heading}
    <View style={styles.middle}>{children}</View>
    {actions ? <View style={styles.actions}>{actions}</View> : null}
  </View>;
}

/** The step: «Шаг 1 из 3» in plain words, its title on one line, one line in Golos. */
function Heading({ title, text }: { title: string; text: string }) {
  const counter = useContext(StepCounter);
  const c = usePalette();
  return <View style={styles.heading}>
    <View style={styles.counterRow}><Text style={[font('regular'), styles.counter, { color: c.soft }]}>{counter}</Text></View>
    <Text accessibilityRole="header" style={[TYPE.screen, display(title), { color: c.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{title}</Text>
    <Text style={[font('regular'), styles.text, { color: c.soft }]}>{text}</Text>
  </View>;
}

/** A quiet way on: words, no frame. */
function TextAction({ label, onPress, align = 'center' }: { label: string; onPress: () => void; align?: 'center' | 'left' }) {
  return <Button variant="link" label={label} onPress={onPress} style={[styles.textAction, align === 'left' && styles.textActionLeft]} />;
}

function SourceButtons({ onPick, disabled, secondary }: { onPick: (source: Source) => void; disabled: boolean; secondary?: boolean }) {
  const t = useT();
  return <View style={secondary ? styles.pair : styles.stack}>
    <Button variant={secondary ? 'secondary' : 'primary'} icon={Camera} label={t('Снять фото')} disabled={disabled} onPress={() => onPick('camera')}
      compact={secondary} style={secondary ? styles.half : null} />
    <Button variant="secondary" icon={ImagePlus} label={t('Из галереи')} disabled={disabled} onPress={() => onPick('gallery')}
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

/** The garment just added, standing in the light, its name under it. */
function FirstGarment({ item }: { item: WardrobeItem }) {
  const c = usePalette();
  const box = useStageBox();
  const aspect = usePieceAspect(item);
  return <View style={{ width: box.width, alignSelf: 'center' }}>
    <View style={[styles.subject, { width: box.width, height: box.height + Math.round(box.height * 0.14) }]} accessible accessibilityRole="image" accessibilityLabel={item.name}>
      {aspect === undefined ? null : <Spot uri={item.imageUri} aspect={aspect} width={box.width} height={box.height} style={styles.spotFront} />}
    </View>
    <Text style={[font('medium'), styles.garmentName, { color: c.ink }]} numberOfLines={2}>{item.name}</Text>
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
  return <Page
    heading={<Heading title={blocked ? t('Это фото не подойдёт') : t('Начнём с тебя')}
      text={blocked ? t('Примерка на нём не получится. Нужно фото в полный рост: в кадре только ты, видно лицо и стопы.')
        : t('Нужно фото в полный рост: на нём ты будешь примерять вещи. Подойдёт и снимок из галереи.')} />}
    actions={<>
      {blocked ? <>
        <Button icon={Camera} label={t('Снять другое фото')} disabled={isPicking || asking} onPress={() => void pick('camera')} />
        <Button variant="secondary" icon={ImagePlus} label={t('Из галереи')} disabled={isPicking || asking} onPress={() => void pick('gallery')} />
      </> : <>
        {modelUri ? <Button label={t('Дальше')} busy={checking} accessibilityHint={checking ? t('Проверяем фото…') : undefined} onPress={onNext} /> : null}
        <SourceButtons onPick={source => void pick(source)} disabled={isPicking || asking} secondary={Boolean(modelUri)} />
      </>}
      {!modelUri ? <TextAction label={t('Пропустить')} onPress={onNext} /> : null}
    </>}>
    <YouInLight uri={modelUri} />
    {adviceAllowed || blocked ? <PhotoAdvice uri={modelUri} /> : null}
    {cropModal}
  </Page>;
}

function GarmentStep({ hasPhoto, garment, items, onAddItem, onNext, onSkip }: {
  hasPhoto: boolean; garment: WardrobeItem | null; items: WardrobeItem[]; onAddItem: (item: WardrobeItem) => void; onNext: () => void; onSkip: () => void;
}) {
  const t = useT();
  const aiConsent = useAiConsent();
  const { pickPhoto, cropModal, isPicking } = usePhotoPicker();
  const c = usePalette();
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

  // A ready-made garment: no photo to take and nothing to read, so the try-on starts from this one tap.
  const [taking, setTaking] = useState<SampleKey | null>(null);
  const offered = missingSamples(items, SAMPLES.map(sample => sample.key));
  const take = async (key: SampleKey) => {
    if (taking || busy) return;
    const id = ++request.current;
    setNote(''); setTaking(key);
    try {
      const [item] = await loadSamples([key], t);
      if (request.current !== id) return;
      onAddItem(item);
      onNext();
    } catch {
      if (request.current === id) setNote(t('Не получилось взять вещь. Проверь интернет и попробуй ещё раз.'));
    } finally { if (request.current === id) setTaking(null); }
  };
  const { width, height } = useWindowDimensions();
  const cell = Math.round(Math.min(width * 0.44, height * 0.2, 190));

  const leave = () => { request.current++; onSkip(); };
  const waiting = busy || Boolean(taking);
  return <Page
    heading={<Heading title={t('Что примерим?')} text={hasPhoto ? t('Нажми на готовую вещь, и меньше чем через минуту увидишь её на себе. Или сними свою.')
      : t('Возьми готовую вещь или сними свою: она появится в гардеробе.')} />}
    actions={<>
      {note ? <Notice>{note}</Notice> : null}
      {note ? <SupportLink error={note} screen="first-look" /> : null}
      {busy ? <Button variant="secondary" busy label={t('Разглядываем вещь…')} /> : <>
        <Button icon={Camera} variant={garment ? 'secondary' : 'primary'} label={t('Снять свою вещь')} disabled={isPicking || waiting} onPress={() => void add('camera')} />
        <Button variant="secondary" icon={ImagePlus} label={t('Из галереи')} disabled={isPicking || waiting} onPress={() => void add('gallery')} />
      </>}
      {/* With a garment that cannot be tried on yet, the way on is the app; with none, a quiet skip. */}
      {garment ? <Button label={t('В приложение')} onPress={leave} /> : <TextAction label={t('Пропустить')} onPress={leave} />}
    </>}>
    {garment?.imageUri ? <FirstGarment item={garment} /> : offered.length ? <View>
      <SampleShelf keys={offered} cell={cell} side={24} busy={taking} disabled={waiting} onPick={key => void take(key)} />
      <Text style={[font('regular'), styles.madeByAi, { color: c.soft }]}>{t('Картинки вещей созданы ИИ.')}</Text>
    </View> : null}
    {cropModal}
  </Page>;
}

function MagicStep({ login, modelUri, garment, onPhoto, onSupport, onPreference, onDone, onLateJob, onReveal, onAnother }: {
  login: string; modelUri: string; garment: WardrobeItem; /** «Примерить ещё одну»: back to choosing a garment. */ onAnother: () => void; onPhoto: (uri: string) => void; onSupport?: OnSupport;
  onPreference: (field: FirstLookPreference, value: string) => void;
  onDone: (exit: FirstLookExit, jobId?: string) => void; onLateJob: (jobId: string) => void; onReveal: () => void;
}) {
  const t = useT();
  const c = usePalette();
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
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // As large as leaves the buttons on the screen: the look and what to do with it are seen together.
  const printWidth = Math.round(Math.max(180, Math.min(Math.min(windowWidth, 480) * 0.82, (windowHeight - insets.top - insets.bottom - 430) * 0.75)));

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

  if (!job && gate?.state === 'blocked') return <Page
    heading={<Heading title={t('Это фото не подойдёт')} text={words.advice(gate.verdict?.issue) || t('Примерка на нём не получится. Нужно фото в полный рост: в кадре только ты, видно лицо и стопы.')} />}
    actions={<>
      <Button icon={Camera} label={t('Снять другое фото')} disabled={isPicking} onPress={() => void replacePhoto('camera')} />
      <Button variant="secondary" icon={ImagePlus} label={t('Из галереи')} disabled={isPicking} onPress={() => void replacePhoto('gallery')} />
      <TextAction label={t('В приложение')} onPress={() => onDone('recommendations')} />
    </>}>
    <YouInLight uri={modelUri} />
    {cropModal}
  </Page>;
  if (!job && gate?.state === 'unchecked') return <Page
    heading={<Heading title={t('Фото не проверено')} text={t('Сейчас не получилось проверить фото. Примерить можно, но если на нём не видно лица или стоп, результат выйдет хуже.')} />}
    actions={<>
      <Button label={t('Примерить')} busy={starting} onPress={() => { confirmed.current = true; void start(); }} />
      <Button variant="secondary" label={t('В приложение')} onPress={() => onDone('recommendations')} />
    </>}>
    <YouInLight uri={modelUri} />
  </Page>;
  if (!job && gate?.state === 'checking') return <Page
    heading={<Heading title={t('Примеряем на тебя')} text={t('Сначала проверим фото: это пара секунд.')} />}
    actions={<Button variant="secondary" busy label={t('Проверяем фото…')} />}>
    <YouInLight uri={modelUri} />
  </Page>;
  if (view === 'declined') return <Page
    heading={<Heading title={t('Нужно твоё согласие')} text={t('Для примерки фото уходят в нейросеть, поэтому без согласия мы их не отправим. Вещь уже в гардеробе.')} />}
    actions={<>
      <Button label={t('Спросить ещё раз')} disabled={starting} onPress={() => void start()} />
      <Button variant="secondary" label={t('В приложение')} onPress={() => onDone('recommendations')} />
    </>}>
    <YouInLight uri={modelUri} />
  </Page>;
  if (view === 'failed') {
    // The first try-on did not finish: the same screens as in the app (tryon/FailureScreen), and the way into the app.
    const error = job?.error ? t(String(job.error)) : startError;
    const kind = failureKind({ status: job?.status || 'retry', error, plan });
    const reason = reasonOf(kind, error, modelUri, plan);
    return <View style={[styles.page, styles.gaps, { paddingBottom: 16 + insets.bottom }]}>
      <View style={{ height: Math.max(340, Math.min(540, windowHeight - insets.top - insets.bottom - 120)) }}>
        <FailureScreen kind={kind} jobKey={jobId || 'first-look'} photoUri={modelUri} plan={plan} reason={reason} retrying={starting}
          onRetry={kind === 'server' || kind === 'busy' || kind === 'offline' ? () => void start() : undefined}
          onReplacePhoto={kind === 'photo' ? () => { setJobId(undefined); setStartError(''); setGate({ state: 'blocked' }); } : undefined}
          onSupport={support ? () => support({ screen: 'first-look', error }) : undefined} />
      </View>
      <Button variant="secondary" label={t('В приложение')} onPress={() => onDone('recommendations')} />
      {cropModal}
    </View>;
  }
  const ready = view === 'ready';
  // The first exit: the try-on develops in a print standing in the light (the generation's own view, untouched); the
  // questions wait under it while it runs, and the ways on come once it is revealed.
  return <View style={[styles.page, styles.gaps, { paddingBottom: 16 + insets.bottom }]}>
    <Heading title={ready ? t('Вот и ты!') : t('Примеряем на тебя')} text={ready ? t('Так можно примерить любую вещь: свою или готовую.') : t('Обычно это меньше минуты. А пока расскажи немного о себе.')} />
    <View>
      <View style={[styles.print, { width: printWidth, backgroundColor: c.raised }, shadow(c.isDark, 'lift')]} accessible accessibilityLabel={ready ? t('Готовая примерка') : t('Примерка готовится')}>
        <GenerationView jobKey={jobId} busy={!ready} label={tryOnLine(jobId, job?.progress, t)} stage={job?.progress?.stage} startedAt={job?.createdAt} sourceUri={modelUri}
          photoUri={modelUri} resultUri={resultUri} garments={[garment.imageUri]} radius={RADIUS.card} frameStyle={styles.frame}
          renderResult={fit => <Image source={{ uri: resultUri! }} resizeMode={fit} style={StyleSheet.absoluteFill} />} />
      </View>
    </View>
    {!ready ? <View style={styles.questions}>
      {question ? <>
        <Text style={[font('semibold'), styles.question, { color: c.ink }]}>{t(question.title)}</Text>
        <View style={styles.choices}>
          {question.options.map(option => <Choice key={option.value} label={t(option.label)} active={false} onPress={() => answer(question.id, option.value)} />)}
        </View>
        <TextAction align="left" label={t('Пропустить вопрос')} onPress={() => setAsked(index => index + 1)} />
      </> : <Text style={[font('medium'), styles.thanks, { color: c.ink }]}>{t('Спасибо! Осталось чуть-чуть.')}</Text>}
    </View> : null}
    {!ready ? <Button variant="secondary" label={t('Подождать в приложении')} onPress={() => { waiting.current = true; onDone('recommendations', jobId); }} /> : null}
    {ready && job?.result?.warning ? <Notice>{String(job.result.warning).split(' · ').map(part => t(part)).join('\n')}</Notice> : null}
    {ready && revealed ? <>
      <View style={styles.stack}>
        <Button label={t('Примерить ещё одну')} onPress={onAnother} />
        {job?.result ? <SaveLookButton look={lookFromJob(job)} /> : null}
        <TextAction label={t('В приложение')} onPress={() => onDone('recommendations')} />
      </View>
    </> : null}
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1 },
  // The top padding is the app's own: the counter's row stands level with «Поддержка».
  page: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
  gaps: { gap: 16 },
  middle: { flexGrow: 1, justifyContent: 'center', gap: 14, paddingVertical: 16 },
  heading: { gap: 6 },
  counterRow: { minHeight: 40, justifyContent: 'center' },
  counter: { fontSize: 15, lineHeight: 20 },
  garmentName: { fontSize: 16, lineHeight: 21, textAlign: 'center', marginTop: 2 },
  madeByAi: { fontSize: 13, lineHeight: 18, marginTop: 12 },
  text: { fontSize: 15, lineHeight: 22 },
  actions: { gap: 10 },
  stack: { gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  textAction: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: 12 },
  textActionLeft: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  subject: { alignSelf: 'center', alignItems: 'center' },
  guide: { position: 'absolute', left: 0, right: 0, bottom: 12, alignItems: 'center' },
  spotFront: { position: 'absolute', left: 0, top: 0 },
  print: { alignSelf: 'center', borderRadius: RADIUS.card, borderCurve: 'continuous' },
  frame: { width: '100%', aspectRatio: 3 / 4, alignSelf: 'center' },
  questions: { gap: 12 },
  question: { fontSize: 18, lineHeight: 24 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thanks: { fontSize: 15, lineHeight: 22 },
});
