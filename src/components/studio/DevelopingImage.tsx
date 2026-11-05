import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { font, useReducedMotion } from './studio';
import { DotMatrix } from './DotMatrix';
import { dotColors, dotSeed } from './dotField';
import { progressLedger, progressTarget, progressText } from './generationProgress';
import { PREFETCH_LIMIT_MS, placeholderFill, REVEAL_WATCHDOG_MS, RevealSurface, revealLedger } from './generationReveal';
import { loadDots } from './skiaModule';

type Props = {
  /** The photo being dressed: shown only where nothing is running (a failed try-on, one waiting for a retry). */
  photoUri: string | null;
  /** The finished look; when it arrives the dots open onto it. */
  resultUri: string | null;
  developing: boolean;
  isDark: boolean;
  /** The sharp result once revealed (e.g. a zoomable image). */
  children?: React.ReactNode;
  /** The view is the one on screen: the dots pause otherwise, and a look that finished meanwhile waits to be revealed until it is seen. */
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
  /** 'mini': the small window, the same dots and reveal without the peek and the percent. */
  surface?: RevealSurface;
  /** When the try-on began and its server stage, for the percent. */
  startedAt?: number;
  stage?: string | null;
};

const PERCENT_TICK_MS = 250;
// The automatic peek at the source photo: there, a look, and back, about 1.5 s in all.
const WIPE_MS = 520;
const WIPE_HOLD_MS = 460;

/**
 * The one picture of a try-on being made, in every window: a matrix of dots in the picture's shape with a luminous cloud drifting through it;
 * then the dots grow and open onto the look, which lies sharp under them. A slider then wipes to the source photo and back.
 * With reduced motion, or with no canvas, the matrix stands still and the look crossfades; with reduced motion the peek is skipped too.
 */
export function DevelopingImage({ photoUri, resultUri, developing, isDark, children, active = true, beforeUri, showBefore = false, onRevealStart, onRevealEnd, revealKey, surface = 'full', startedAt, stage }: Props) {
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
  const [dissolving, setDissolving] = useState(false);
  const [canvasBroken, setCanvasBroken] = useState(false);
  const playing = useRef(false);
  // Dots that open need the canvas and the motion; otherwise the still matrix dissolves as a whole.
  const dissolves = !reduced && !canvasBroken && Boolean(loadDots());
  // Neither running nor finished (a failed try-on, one waiting for a retry): just the photo, still and whole.
  const inPlaceholder = developing || done;

  useEffect(() => {
    if (!done) { playing.current = false; haze.stopAnimation(); haze.setValue(0); setDissolving(false); setRevealed(false); return; }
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
      if (dissolves) { setDissolving(true); return; }
      Animated.timing(haze, { toValue: 1, duration: reduced ? 300 : 700, useNativeDriver: true }).start(({ finished }) => { if (finished) setRevealed(true); });
    };
    // The picture at hand, or a slow network has had its time. Once begun it plays on even if the screen is left.
    const limit = setTimeout(play, PREFETCH_LIMIT_MS);
    void (resultUri && /^https?:/i.test(resultUri) ? Image.prefetch(resultUri).catch(() => false) : Promise.resolve(true)).then(play);
  }, [done, active]);

  // Whatever happens, a finished look on screen does not stay behind the dots.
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

  return (
    <View style={StyleSheet.absoluteFill} onLayout={measure}>
      {done ? <View pointerEvents={revealed ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>{children}</View> : null}
      {!inPlaceholder && photoUri ? <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
      {inPlaceholder && !revealed ? (
        // Opening dots need no layer of their own; the crossfade dissolves the whole matrix off the look.
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, !dissolving ? { opacity: haze.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) } : null]}>
          <DotMatrix width={wide} height={tall} isDark={isDark} seed={dotSeed(revealKey)} running={active && !reduced && developing} revealing={dissolving}
            onRevealed={() => setRevealed(true)} onFailed={() => { setCanvasBroken(true); if (dissolving) setRevealed(true); }} />
        </Animated.View>
      ) : null}
      {inPlaceholder && !revealed && surface === 'full' ? <PercentPill jobKey={revealKey} startedAt={startedAt} stage={stage} finished={done} active={active} isDark={isDark} /> : null}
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

/** The estimate on the picture: it ticks on its own, so the frame loop and the picture never re-render for it. */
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
  const colors = dotColors(isDark);
  const percent = progressText(shown, finished);
  return (
    <View pointerEvents="none" accessibilityLabel={`${percent} %`} style={[styles.percent, { backgroundColor: colors.groundCss, borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(18,20,23,0.12)' }]}>
      <Text maxFontSizeMultiplier={1.2} style={[font('medium'), styles.percentText, { color: colors.dotCss }]}>{percent} %</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  percent: { position: 'absolute', right: 12, bottom: 12, height: 34, minWidth: 62, paddingHorizontal: 12, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center', justifyContent: 'center' },
  percentText: { fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
  before: { position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' },
  wipeEdge: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: '#FFFFFF' },
});
