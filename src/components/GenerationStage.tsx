import type { ScrollViewInstance } from 'react-native';
import { forwardRef, ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, LayoutChangeEvent, Modal, NativeScrollEvent, NativeSyntheticEvent, ScrollView, ScrollViewProps,
  StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { PersonStanding, ChevronDown, RefreshCw, X } from 'lucide-react-native';
import { SHADOWS } from '../constants/theme';
import { useTheme } from '../constants/ThemeContext';
import { useT } from '../constants/i18n';
import { GenerationView } from './studio/GenerationView';
import { TryOnOptions } from './TryOnOptions';
import { WardrobeItem } from '../data/mock';
import { GeneratedLook } from '../types/looks';
import { useSaveLook } from './SaveLook';
import { coverLines, DoubleTapArea, HeartBurst, ResultActions, ResultPhotoControls, useGallerySave } from './ResultKit';
import { PhotoShade } from './stage/PhotoShade';
import { piecesLine } from './runway/runway';
import { StylistLine, useResultStylist } from './stage/StylistLine';
import { RESULT_GAP } from './studio/resultLayout';
import { tapHaptic } from '../services/haptics';
import { GarmentOptions } from '../domain/garmentOptions';
import { ZoomableImage } from './ui/ZoomableImage';
import { FormScrollView } from './ui/FormScrollView';
import { SheetGestureContext, useSheetDrag, useSheetScrollLock } from './studio/SheetHandle';
import { Pill } from './studio/Glass';
import { backdropDim, font, glassEdge, INK, INK_ON_DARK, inkSoft, sheetFill, useReducedMotion, handleTint } from './studio/studio';
import { PhotoVerdict } from '../domain/photoFitness';
import { Plan, planExhausted } from '../domain/plan';
import { usePhotoWords } from './PhotoAdvice';
import { StageButton } from './stage/StageButton';
import { useStageColors } from './stage/tokens';
import { FailureScreen, FailureScreenProps } from './runway/FailureScreen';
import { MoreTryonsAction, useMoreTryons } from './beta/MoreTryons';

/** Before the try-on: how each garment is worn, and the button that starts it. */
export type StageSetup = {
  title: string;
  /** The person's photo the look goes on. */
  photoUri?: string | null;
  items: WardrobeItem[];
  options: GarmentOptions;
  onOptions: (options: GarmentOptions) => void;
  onGenerate: () => void;
  /** Takes a garment out of this try-on (its «−» on the step). */
  onRemove?: (itemId: string) => void;
  starting?: boolean;
  error?: string | null;
  /** What keeps the look from being tried on, or from being tried on whole. */
  warnings: string[];
  canGenerate: boolean;
  /** The photo check's verdict for the photo in use (domain/photoFitness): a blocking photo cannot be tried on. */
  photo?: PhotoVerdict;
  /** The account's budget: «Осталось N», and the button stands disabled when nothing is left. */
  plan?: Plan;
  /** «Заменить фото»: the window steps aside for the photo picker and comes back with the new photo. */
  onReplacePhoto?: () => void;
  /** «Написать в поддержку» under a spent limit; without it the link is not shown. */
  onSupport?: () => void;
};

/** One try-on in the window: running, finished or failed. */
export type StagePage = {
  key: string;
  title: string;
  busy: boolean;
  busyLabel: string;
  /** The stage of the running try-on: a new one is felt as well as read. */
  stage?: string | null;
  /** The look's garments that are still in the wardrobe, for the comments and thumbnails while waiting. */
  items: WardrobeItem[];
  /** The photo this try-on started from, for before/after (looks made before this was recorded have none). */
  sourceUri: string | null;
  /** When the running try-on started, for the progress bar. */
  startedAt?: number;
  /** The photo being dressed, or the intermediate frame once there is one. */
  photoUri: string | null;
  resultUri: string | null;
  error?: string | null;
  warning?: string | null;
  /** The finished look as a favourite. */
  favorite?: GeneratedLook | null;
  onShare: () => void;
  onRegenerate: () => void;
  /** The result may be ready on the server after all: asks again, for free. */
  onCheck?: () => void;
  /** Set on a try-on that did not finish: its own screen (offline, server, limit, photo) in place of the picture. */
  failure?: Omit<FailureScreenProps, 'jobKey'>;
};

type Props = {
  /** The try-ons of the dock, the first one first: the window is leafed through like the small one in the corner. */
  pages: StagePage[];
  /** The page the window opens on. */
  initialPage?: number;
  /** Changing it leafs over to that page (the "look is ready" banner). */
  scrollTo?: { page: number; at: number } | null;
  onPageChange?: (page: number) => void;
  onClose: () => void;
  /** Set while a look is being prepared: the window asks how to wear it, then turns into the try-on. */
  setup?: StageSetup;
  /** Drawn over the window: iOS shows nothing from under a modal. */
  banner?: ReactNode;
};

/**
 * The window try-ons happen in: it slides up when the user taps "Try on",
 * shows the one generation view (GenerationView): the runway in the picture's shape
 * under one calm line of status, giving way to the look when it comes. With several try-ons the window leafs
 * through them, the first one first. Closing it early keeps them running.
 */
export function GenerationStage({ pages, initialPage = 0, scrollTo, onPageChange, onClose, setup, banner }: Props) {
  const t = useT();
  const { colors: { danger }, isDark } = useTheme();
  const reduced = useReducedMotion();
  const ink = isDark ? INK_ON_DARK : INK;
  const { height } = useWindowDimensions();
  const slide = useRef(new Animated.Value(height)).current;
  const pager = useRef<ScrollViewInstance>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [page, setPage] = useState(Math.min(initialPage, Math.max(0, pages.length - 1)));
  const current = setup ? null : pages[Math.min(page, pages.length - 1)];

  useEffect(() => {
    if (reduced) slide.setValue(0);
    else Animated.spring(slide, { toValue: 0, damping: 22, stiffness: 180, mass: 0.9, useNativeDriver: true }).start();
  }, [slide, reduced]);
  useEffect(() => { onPageChange?.(page); }, [page]);
  // The setup step turns into the try-ons on the page asked for: the first look, the new one a swipe away.
  useEffect(() => { if (!setup) setPage(Math.min(initialPage, Math.max(0, pages.length - 1))); }, [Boolean(setup)]);
  // A look that left the dock takes its page with it.
  useEffect(() => { if (page > pages.length - 1) setPage(Math.max(0, pages.length - 1)); }, [pages.length, page]);
  // Opened on its page straight away, without a visible scroll from the first.
  useEffect(() => { if (size.width) pager.current?.scrollTo({ x: page * size.width, animated: false }); }, [size.width]);
  useEffect(() => {
    if (!scrollTo || !size.width) return;
    pager.current?.scrollTo({ x: scrollTo.page * size.width, animated: true });
    setPage(scrollTo.page);
  }, [scrollTo?.at]);

  // The whole window drags, like any sheet: pulled down far or fast enough it folds (busy) or closes, the same as the button;
  // onClose decides which. A second close while it slides away (double tap, tap + drag) never calls onClose twice.
  const drag = useSheetDrag({ onClose, value: slide, dismissDistance: height, threshold: Math.min(0.5, 120 / height), velocity: 0.9 });
  const close = () => drag.dismiss();
  const measure = (event: LayoutChangeEvent) => {
    const { width, height: tall } = event.nativeEvent.layout;
    if (width !== size.width || tall !== size.height) setSize({ width, height: tall });
  };
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!size.width) return;
    const next = Math.round(event.nativeEvent.contentOffset.x / size.width);
    if (next !== page && next >= 0 && next < pages.length) setPage(next);
  };
  const busy = Boolean(current?.busy);
  // The look's name in words, never a long chain of garment names cut mid-word («… + Ту…»): «Рубашка и джинсы», a dress by
  // its own name; a name the look was given stands. Two lines at most.
  const heading = setup ? coverLines(setup.title, setup.items, t('и')).title : current ? coverLines(current.title, current.items, t('и')).title : '';

  return (
    // The window animates itself: the modal comes and goes at once, so the sheet under it can
    // close right after (iOS ignores closing a modal while the one on top of it is still fading).
    <Modal transparent visible animationType="none" onRequestClose={close}>
      <SafeAreaProvider>
        <View style={styles.backdrop}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,
            { opacity: slide.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
            <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: backdropDim(isDark) }]} />
          </Animated.View>
          <Animated.View onLayout={drag.onLayout} {...drag.panHandlers} style={[styles.sheet, SHADOWS.floating, { backgroundColor: sheetFill(isDark), borderWidth: StyleSheet.hairlineWidth * 2, borderColor: glassEdge(isDark), borderBottomWidth: 0, transform: [{ translateY: slide }] }]}>
            <View {...drag.grabHandlers} style={styles.grab} accessible accessibilityRole="button"
              accessibilityLabel={t(busy ? 'Свернуть' : 'Закрыть')} accessibilityHint={t('Смахни вниз, чтобы закрыть')} onAccessibilityTap={close}>
              <View style={[styles.handle, { backgroundColor: handleTint(isDark) }]} />
            </View>
            <SheetGestureContext.Provider value={drag.hub}>
            <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
              <View style={styles.header}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.title, { color: ink }]} numberOfLines={1}>{t('Примерка')}</Text>
                  <Text style={[styles.subtitle, { color: inkSoft(isDark) }]} numberOfLines={2}>{heading}</Text>
                </View>
                {/* While the look generates the cross folds the window into the corner. */}
                <Pill size="icon" icon={busy ? ChevronDown : X} accessibilityLabel={t(busy ? 'Свернуть' : 'Закрыть')} onPress={close} />
              </View>
              {!setup && pages.length > 1 ? (
                <View style={styles.dots} accessibilityLabel={t('Образ {page} из {count}', { page: page + 1, count: pages.length })}>
                  {pages.map((item, index) => (
                    <View key={item.key} style={[styles.dot, { backgroundColor: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(18,20,23,0.14)' }, index === page && [styles.dotActive, { backgroundColor: ink }]]} />
                  ))}
                </View>
              ) : null}

              {setup ? <>
                {/* First how each garment is worn; the try-on starts from here and plays in this same window. */}
                <FormScrollView style={{ flex: 1 }} contentContainerStyle={styles.setup} showsVerticalScrollIndicator>
                  <TryOnOptions photoUri={setup.photoUri} items={setup.items} options={setup.options} onChange={setup.onOptions} onRemove={setup.onRemove} disabled={setup.starting} />
                  {setup.warnings.map(warning => <Text key={warning} style={[styles.note, { color: inkSoft(isDark) }]}>{warning}</Text>)}
                  {setup.error ? <Text style={[styles.note, { color: danger }]}>{setup.error}</Text> : null}
                </FormScrollView>
                <SetupGate setup={setup} />
              </> : (
                // The pages run to the sheet's edges: a finished look is full-bleed; each page keeps the gutters for its words.
                <View style={styles.pages} onLayout={measure}>
                  {size.width ? (
                    <Pager ref={pager} pagingEnabled showsHorizontalScrollIndicator={false} bounces={pages.length > 1}
                      onScroll={onScroll} scrollEventThrottle={32} contentOffset={{ x: page * size.width, y: 0 }}>
                      {pages.map((item, index) => (
                        <View key={item.key} style={{ width: size.width, height: size.height }}>
                          <PageView page={item} width={size.width} active={index === page} onDone={close} />
                        </View>
                      ))}
                    </Pager>
                  ) : null}
                </View>
              )}
            </SafeAreaView>
            </SheetGestureContext.Provider>
          </Animated.View>
          {banner}
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}

/** The pages side by side; it stands still while the window follows a downward drag. */
const Pager = forwardRef<ScrollViewInstance, ScrollViewProps>(function Pager(props, ref) {
  const locked = useSheetScrollLock();
  return <ScrollView ref={ref} horizontal scrollEnabled={!locked} {...props} />;
});

/** One try-on: the look developing out of a soft blur, then the look, its status and actions. */
function PageView({ page, width, active, onDone }: { page: StagePage; width: number; active: boolean; onDone: () => void }) {
  if (page.failure && !page.busy && !page.resultUri) return <View style={[styles.failure, styles.gutters]}><FailureScreen jobKey={page.key} active={active} {...page.failure} /></View>;
  return <PageBody page={page} width={width} active={active} onDone={onDone} />;
}

/**
 * Before a try-on can start: what the photo check found (a blocking photo, a warning, still checking, not checked), how many
 * try-ons are left, and the one button. A photo the try-on cannot use turns the button into «Заменить фото»; a photo with a
 * warning keeps «Всё равно примерить» under it; a spent limit leaves the button dim and says so.
 */
function SetupGate({ setup }: { setup: StageSetup }) {
  const t = useT();
  const c = useStageColors();
  const words = usePhotoWords();
  const { photo, plan, starting } = setup;
  const tier = photo?.tier || 'ok';
  const spent = planExhausted(plan);
  const beta = plan?.kind === 'beta';
  // The beta's limit: «Запросить ещё примерки» instead of a dead button.
  const more = useMoreTryons(spent ? plan : null, 'tryon-sheet');
  const asking = more.status !== 'none';
  const replace = setup.onReplacePhoto;
  // No photo of the person yet (a garment's «Примерить» before any photo): never a dead end, the button adds it here and
  // the look comes back to this step with it.
  const noPhoto = !setup.photoUri && !spent;
  // The one plain line over the button: the photo first (it decides the button), else what is left.
  const photoLine = spent || noPhoto ? '' : tier === 'blocking' ? words.advice(photo?.issue) || words.reason(photo?.issue)
    : tier === 'warning' ? words.advice(photo?.issue) : tier === 'checking' ? t('Проверяем фото…') : tier === 'unchecked' ? t('Фото не проверено') : '';
  return (
    <View style={styles.gate}>
      {spent ? (
        <View style={styles.gateText}>
          <Text style={[font('semibold'), styles.gateTitle, { color: c.ink }]}>{beta ? t('На этот месяц примерки закончились') : t('На сегодня примерки закончились')}</Text>
          {beta && !asking ? <Text style={[font('regular'), styles.gateLine, { color: c.soft }]}>{t('Напиши в поддержку, если нужно больше')}</Text> : null}
        </View>
      ) : noPhoto ? (
        <View style={styles.gateText}>
          <Text style={[font('semibold'), styles.gateTitle, { color: c.ink }]}>{t('Нужно твоё фото')}</Text>
          <Text style={[font('regular'), styles.gateLine, { color: c.soft }]}>{t('В полный рост: на нём ты и примеришь эти вещи.')}</Text>
        </View>
      ) : tier === 'blocking' ? (
        <View style={styles.gateText} accessibilityRole="alert">
          <View style={styles.gateHead}>
            <View style={[styles.tally, { backgroundColor: c.tally, shadowColor: c.tally }]} />
            <Text style={[font('semibold'), styles.gateTitle, { color: c.ink }]}>{t('Это фото не подходит')}</Text>
          </View>
          <Text style={[font('regular'), styles.gateLine, { color: c.soft }]} numberOfLines={4}>{photoLine}</Text>
        </View>
      ) : photoLine ? (
        <View style={styles.gateHead}>
          {tier === 'checking' ? <ActivityIndicator size="small" color={c.soft} style={styles.spinner} /> : null}
          <Text style={[font('regular'), styles.gateLine, styles.shrink, { color: tier === 'warning' ? c.ink : c.soft }]} numberOfLines={3}>{photoLine}</Text>
        </View>
      ) : null}
      {plan && !spent ? <Text style={[font('regular'), styles.gateLine, { color: c.soft }]}>{t('Осталось {left} из {total}', { left: plan.remaining, total: plan.credits })}</Text> : null}
      <View style={styles.setupActions}>
        {spent ? <>
          {asking ? <MoreTryonsAction more={more} /> : <StageButton label={beta ? t('Лимит на месяц исчерпан') : t('Лимит на сегодня исчерпан')} disabled />}
          {beta && setup.onSupport ? <StageButton variant="link" label={t('Написать в поддержку')} onPress={setup.onSupport} style={styles.gateLink} /> : null}
        </> : noPhoto ? (
          <StageButton label={t('Добавить фото')} disabled={!replace} onPress={replace || (() => {})} />
        ) : tier === 'blocking' ? (
          replace ? <StageButton label={t('Сменить фото')} onPress={replace} /> : null
        ) : tier === 'warning' && replace ? <>
          <StageButton label={t('Сменить фото')} onPress={replace} disabled={starting} />
          <StageButton variant="secondary" label={t('Всё равно примерить')} busy={starting} disabled={!setup.canGenerate} onPress={setup.onGenerate} />
        </> : (
          <StageButton label={t('Примерить')} icon={PersonStanding} busy={starting || tier === 'checking'} disabled={!setup.canGenerate} onPress={setup.onGenerate} />
        )}
      </View>
    </View>
  );
}

function PageBody({ page, width, active, onDone }: { page: StagePage; width: number; active: boolean; onDone: () => void }) {
  const t = useT();
  const { colors: { danger }, isDark } = useTheme();
  const { key, busy, busyLabel, stage, items, sourceUri, photoUri, resultUri, error, warning, onShare, onRegenerate, onCheck } = page;
  const done = Boolean(resultUri) && !busy;
  const gallery = useGallerySave(done ? resultUri : null);
  const save = useSaveLook(done ? page.favorite : null);

  // Before/after of the finished look: a new result starts on the result.
  const [showBefore, setShowBefore] = useState(false);
  useEffect(() => { setShowBefore(false); }, [resultUri]);
  // The result stands (its reveal has ended): only then its actions and its photo controls come up, so the generating view
  // holds until the picture is decoded and nothing but the result ever stands under «В избранное», «Скачать».
  const [standing, setStanding] = useState(false);
  useEffect(() => { if (!done) setStanding(false); }, [done]);
  // The photo answers only to a double tap: it saves the look, and a second one changes nothing.
  const [burst, setBurst] = useState(0);
  const doubleTap = () => {
    if (!done || !page.favorite) return;
    const bloom = () => setBurst(shot => shot + 1);
    if (save.saved) { bloom(); tapHaptic(); return; }
    // The heart says it is saved: it blooms only once that is true.
    void save.save().then(added => { if (added) bloom(); });
  };

  // The measured pager page, edge to edge of the sheet: the look full-bleed, no frame, no rounded corners, no number.
  const frameWidth = Math.min(width, 600);
  const c = useStageColors();
  const fill = isDark ? '20,20,22' : '255,255,255';
  // One plain line under the name: what it is made of («Рубашка, джинсы, туфли»).
  const line = piecesLine(items.map(item => t(item.category || item.name)));
  const stylist = useResultStylist(items, done);

  return (
    <View style={[{ flex: 1 }, styles.gutters]}>
      <GenerationView jobKey={key} busy={busy} label={busyLabel} stage={stage} startedAt={page.startedAt} sourceUri={sourceUri} photoUri={photoUri} resultUri={resultUri} active={active}
        garments={items.map(item => item.imageUri)} flash showBefore={showBefore} onRevealEnd={() => setStanding(true)} radius={0} frameStyle={[styles.frame, { width: frameWidth }]} note={t('Обычно это около полминуты. Можно свернуть окно: примерка не остановится.')}
        renderResult={fit => <DoubleTapArea enabled={done} onDoubleTap={doubleTap}><ZoomableImage uri={resultUri!} resizeMode={fit} accessibilityLabel={t('Результат')} /></DoubleTapArea>}
        overlay={standing ? <>
          <HeartBurst shot={burst} />
          {/* The name and one line on a soft shade at the photo's foot, as on the runway. */}
          <PhotoShade edge="bottom" rgb={fill} style={styles.shade} />
          <View pointerEvents="none" style={styles.caption}>
            <Text style={[font('semibold'), styles.captionTitle, { color: c.ink }]} numberOfLines={2}>{page.title ? coverLines(page.title, items, t('и')).title : ''}</Text>
            {line ? <Text style={[font('regular'), styles.captionLine, { color: c.soft }]} numberOfLines={1}>{line}</Text> : null}
            <StylistLine facts={stylist} style={styles.captionStylist} />
          </View>
          <ResultPhotoControls onShare={onShare} compare={sourceUri ? { before: showBefore, onChange: setShowBefore } : undefined} />
        </> : null} />

      {!busy && (error || (warning && done)) ? (
        <View style={styles.status}>
          {error ? <Text style={[styles.note, { color: danger }]} numberOfLines={3}>{error}</Text> : null}
          {warning && done ? <Text style={[styles.note, { color: inkSoft(isDark) }]} numberOfLines={2}>{warning}</Text> : null}
        </View>
      ) : null}

      {done ? (
        // Laid out from the moment it is done (the frame does not jump at the reveal), shown once the look stands.
        <View style={[styles.result, !standing && styles.waiting]} pointerEvents={standing ? 'auto' : 'none'}
          accessibilityElementsHidden={!standing} importantForAccessibility={standing ? 'auto' : 'no-hide-descendants'}>
          <ResultActions gallery={gallery} save={save} onAgain={onRegenerate} />
        </View>
      ) : !busy ? (
        <View style={styles.actions}>
          <View style={styles.row}>
            {onCheck ? <Pill style={{ flex: 1 }} icon={RefreshCw} title={t('Проверить результат')} onPress={onCheck} />
              : <Pill style={{ flex: 1 }} icon={RefreshCw} title={t('Примерить снова')} onPress={onRegenerate} />}
            <Pill style={{ flex: 1 }} title={t('Готово')} onPress={onDone} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { height: '94%', width: '100%', maxWidth: 600, alignSelf: 'center', borderTopLeftRadius: 10, borderTopRightRadius: 10, paddingHorizontal: 20, overflow: 'hidden' },
  grab: { alignSelf: 'stretch', paddingTop: 10, paddingBottom: 14 },
  handle: { alignSelf: 'center', width: 38, height: 5, borderRadius: 3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  title: { ...font('semibold'), fontSize: 22, lineHeight: 28, letterSpacing: -0.6 },
  subtitle: { ...font('regular'), fontSize: 13, lineHeight: 18, marginTop: 2 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: -4, marginBottom: 10 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotActive: { width: 16 },
  // The frame runs past the page's gutters to the sheet's edges.
  frame: { flex: 1, minHeight: 150, alignSelf: 'center', marginHorizontal: -20 },
  pages: { flex: 1, marginHorizontal: -20 },
  gutters: { paddingHorizontal: 20 },
  shade: { bottom: 0, height: '42%' },
  caption: { position: 'absolute', left: 20, right: 20, bottom: 14, gap: 2 },
  captionTitle: { fontSize: 20, lineHeight: 25, letterSpacing: -0.3 },
  captionLine: { fontSize: 14, lineHeight: 19 },
  captionStylist: { marginTop: 6 },
  status: { paddingTop: 8, gap: 4 },
  result: { gap: RESULT_GAP, paddingTop: RESULT_GAP, paddingBottom: 4 },
  waiting: { opacity: 0 },
  note: { ...font('regular'), fontSize: 13, lineHeight: 18 },
  actions: { gap: 10, paddingTop: 12, paddingBottom: 8 },
  setup: { flexGrow: 1, gap: 10, paddingBottom: 4 },
  setupActions: { gap: 8, paddingTop: 4, paddingBottom: 8 },
  gate: { gap: 8, paddingTop: 10 },
  gateText: { gap: 4 },
  gateHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gateTitle: { fontSize: 17, lineHeight: 22, flexShrink: 1 },
  gateLine: { fontSize: 14, lineHeight: 19 },
  gateLink: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  shrink: { flexShrink: 1 },
  spinner: { transform: [{ scale: 0.8 }] },
  tally: { width: 6, height: 6, borderRadius: 3, shadowOpacity: 0.9, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  failure: { flex: 1, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
