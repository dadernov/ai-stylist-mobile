import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { STAGE } from '../../constants/theme';
import { font, useReducedMotion } from './studio';
import { RunwayLine, RunwayStage } from './RunwayStage';
import { lineSeed } from './generationLines';
import { progressLedger, progressTarget, progressText } from './generationProgress';
import { PREFETCH_LIMIT_MS, placeholderFill, REVEAL_TOTAL_MS, REVEAL_WATCHDOG_MS, RevealSurface, revealLedger } from './generationReveal';

type Props = {
  /** The photo being dressed: dim on the runway while it runs, whole and still where nothing runs (a failed try-on, one waiting for a retry). */
  photoUri: string | null;
  /** The finished look; when it arrives the runway's light gives way to it. */
  resultUri: string | null;
  developing: boolean;
  isDark: boolean;
  /** The sharp result once revealed (e.g. a zoomable image). */
  children?: React.ReactNode;
  /** The view is the one on screen: the runway stands still otherwise, and a look that finished meanwhile waits to be revealed until it is seen. */
  active?: boolean;
  /** The photo the look was made from, for the before/after wipe; without it there is no comparison. */
  beforeUri?: string | null;
  /** The user asks to see the photo before the try-on. */
  showBefore?: boolean;
  /** The sharp reveal of a look that just finished begins (not a look reopened later). */
  onRevealStart?: () => void;
  /** The look stands revealed, played or already seen. */
  onRevealEnd?: () => void;
  /** The try-on's id: its reveal played once per surface wherever it finished. */
  revealKey?: string;
  /** 'mini': the small window, the same photo and spot and reveal without the garments, the line, the peek and the percent. */
  surface?: RevealSurface;
  /** When the try-on began and its server stage, for the percent. */
  startedAt?: number;
  stage?: string | null;
  /** The chosen garments' pictures: they go onto the figure while the look is put on. */
  garments?: (string | undefined | null)[];
};

const PERCENT_TICK_MS = 250;
// The automatic peek at the source photo: there, a look, and back, about 1.5 s in all.
const WIPE_MS = 520;
const WIPE_HOLD_MS = 460;

/**
 * The one picture of a try-on being made, in every window: the runway (RunwayStage), the photo dim under a follow spot,
 * the garments going onto the figure, the server's real stage setting the light; one line under it changes every few
 * seconds. Then the light gives way to the look, which lies sharp under it, and a slider wipes to the source photo and back.
 * With reduced motion the runway stands still, the line keeps to what is happening, and the peek is skipped.
 */
export function DevelopingImage({ photoUri, resultUri, developing, isDark, children, active = true, beforeUri, showBefore = false, onRevealStart, onRevealEnd, revealKey, surface = 'full', startedAt, stage, garments }: Props) {
  const reduced = useReducedMotion();
  const done = Boolean(resultUri) && !developing;
  // Seen running: its reveal is owed here, even if it finishes while nobody is looking.
  if (revealKey && !done) revealLedger.track(revealKey);
  const owedAtMount = useRef(done && Boolean(revealKey) && revealLedger.owes(revealKey!, surface)).current;
  const haze = useRef(new Animated.Value(0)).current;
  const wipe = useRef(new Animated.Value(showBefore ? 1 : 0)).current;
  const [tall, setTall] = useState(0);
  const [wide, setWide] = useState(0);
  // Set when a reveal plays: the peek belongs to it, not to a finished look reopened later.
  const ceremony = useRef(false);
  const peekRunning = useRef<(() => void) | null>(null);
  const showBeforeRef = useRef(showBefore);
  showBeforeRef.current = showBefore;
  const revealStart = useRef(onRevealStart);
  revealStart.current = onRevealStart;
  const revealEnd = useRef(onRevealEnd);
  revealEnd.current = onRevealEnd;
  const [revealed, setRevealed] = useState(done && !owedAtMount);
  const playing = useRef(false);
  // Neither running nor finished (a failed try-on, one waiting for a retry): just the photo, still and whole.
  const inPlaceholder = developing || done;

  useEffect(() => {
    if (!done) { playing.current = false; haze.stopAnimation(); haze.setValue(0); setRevealed(false); return; }
    if (revealed || !active || playing.current) return;
    // Played on another screen meanwhile: the look just stands here.
    if (revealKey && !revealLedger.owes(revealKey, surface)) { setRevealed(true); return; }
    if (revealKey) revealLedger.settle(revealKey, surface);
    revealStart.current?.();
    playing.current = true;
    if (surface === 'full' && !reduced) ceremony.current = true;
    let begun = false;
    const play = () => {
      if (begun) return;
      begun = true;
      clearTimeout(limit);
      // The house light gives way: the runway fades off the look lying sharp under it.
      Animated.timing(haze, { toValue: 1, duration: reduced ? 300 : REVEAL_TOTAL_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(({ finished }) => { if (finished) setRevealed(true); });
    };
    // The picture at hand, or a slow network has had its time. Once begun it plays on even if the screen is left.
    const limit = setTimeout(play, PREFETCH_LIMIT_MS);
    void (resultUri && /^https?:/i.test(resultUri) ? Image.prefetch(resultUri).catch(() => false) : Promise.resolve(true)).then(play);
  }, [done, active]);

  // Whatever happens, a finished look on screen does not stay behind the runway.
  const showNow = () => { haze.stopAnimation(); setRevealed(true); };
  useEffect(() => {
    if (!done || !active || revealed) return;
    const watchdog = setTimeout(showNow, REVEAL_WATCHDOG_MS);
    return () => clearTimeout(watchdog);
  }, [done, active, revealed]);

  useEffect(() => { if (revealed) revealEnd.current?.(); }, [revealed]);

  // After the reveal: the peek. Leafing away ends it and puts the look back.
  useEffect(() => {
    if (!revealed || !active || !ceremony.current || reduced) return;
    ceremony.current = false;
    if (!beforeUri || showBeforeRef.current) return;
    const peekRun = Animated.sequence([
      Animated.timing(wipe, { toValue: 1, duration: WIPE_MS, delay: 200, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
      Animated.delay(WIPE_HOLD_MS),
      Animated.timing(wipe, { toValue: 0, duration: WIPE_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
    ]);
    peekRunning.current = () => peekRun.stop();
    peekRun.start();
    return () => { peekRun.stop(); wipe.setValue(showBeforeRef.current ? 1 : 0); };
  }, [revealed, active]);

  // The manual before/after: it takes over from the peek wherever that is.
  const firstCompare = useRef(true);
  useEffect(() => {
    if (firstCompare.current) { firstCompare.current = false; return; }
    peekRunning.current?.();
    wipe.stopAnimation();
    if (reduced) wipe.setValue(showBefore ? 1 : 0);
    else Animated.timing(wipe, { toValue: showBefore ? 1 : 0, duration: 360, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start();
  }, [showBefore]);

  const measure = (event: LayoutChangeEvent) => { setTall(event.nativeEvent.layout.height); setWide(event.nativeEvent.layout.width); };
  const neutral = placeholderFill(isDark);
  const seed = lineSeed(revealKey);

  return (
    <View style={StyleSheet.absoluteFill} onLayout={measure}>
      {done ? <View pointerEvents={revealed ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>{children}</View> : null}
      {!inPlaceholder && photoUri ? <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
      {inPlaceholder && !revealed ? (
        // One layer for the whole runway: the reveal fades it off the look as a whole.
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: haze.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
          <RunwayStage width={wide} height={tall} isDark={isDark} photoUri={photoUri} garments={garments} stage={stage} startedAt={startedAt} surface={surface}
            running={active && !reduced && developing} reduced={reduced} seed={seed} />
          {surface === 'full' && tall >= 160 ? <RunwayLine stage={stage} startedAt={startedAt} isDark={isDark} running={active && developing} reduced={reduced} seed={seed} /> : null}
          {surface === 'full' ? <PercentPill jobKey={revealKey} startedAt={startedAt} stage={stage} finished={done} active={active} isDark={isDark} /> : null}
        </Animated.View>
      ) : null}
      {/* Before/after: the source photo slides over the look from the left edge, its edge a thin bright line. */}
      {revealed && beforeUri && wide ? (
        <>
          <Animated.View pointerEvents="none" style={[styles.before, { width: wipe.interpolate({ inputRange: [0, 1], outputRange: [0, wide] }) }]}>
            {/* The look's own rect: the photo whole in it, centred, the neutral grey around it only if the shapes differ. */}
            <View style={{ width: wide, height: tall, backgroundColor: neutral }}>
              <Image source={{ uri: beforeUri }} resizeMode="contain" style={StyleSheet.absoluteFill} />
            </View>
          </Animated.View>
          <Animated.View pointerEvents="none" style={[styles.wipeEdge, { left: wipe.interpolate({ inputRange: [0, 1], outputRange: [0, wide] }),
            opacity: wipe.interpolate({ inputRange: [0, 0.02, 0.98, 1], outputRange: [0, 1, 1, 0] }) }]} />
        </>
      ) : null}
    </View>
  );
}

/** The estimate on the picture, its top right corner: it ticks on its own, so the runway never re-renders for it. */
function PercentPill({ jobKey, startedAt, stage, finished, active, isDark }: { jobKey?: string; startedAt?: number; stage?: string | null; finished: boolean; active: boolean; isDark: boolean }) {
  const began = useRef(startedAt ?? Date.now());
  if (startedAt) began.current = startedAt;
  const own = useRef(`pill-${Math.random()}`).current;
  const read = () => progressLedger.advance(jobKey || own, progressTarget((Date.now() - began.current) / 1000, stage), Date.now());
  const [shown, setShown] = useState(read);
  useEffect(() => {
    if (!active || finished) return;
    setShown(read());
    const timer = setInterval(() => setShown(read()), PERCENT_TICK_MS);
    return () => clearInterval(timer);
  }, [active, finished, stage, jobKey]);
  const percent = progressText(shown, finished);
  return (
    <View pointerEvents="none" accessibilityLabel={`${percent} %`} style={[styles.percent, { backgroundColor: isDark ? STAGE.black : STAGE.white, borderColor: isDark ? STAGE.hairline : STAGE.studioHairline }]}>
      <Text maxFontSizeMultiplier={1.2} style={[font('medium'), styles.percentText, { color: isDark ? STAGE.text : STAGE.ink }]}>{percent} %</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  percent: { position: 'absolute', right: 10, top: 10, height: 28, minWidth: 54, paddingHorizontal: 8, borderRadius: 2, borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center', justifyContent: 'center' },
  percentText: { fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  before: { position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' },
  wipeEdge: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: '#FFFFFF' },
});
