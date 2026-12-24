import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { RADIUS } from '../../constants/theme';
import { paletteFor } from '../kit/palette';
import { font } from '../kit/text';
import { useReducedMotion } from '../kit/motion';
import { DressingLine, DressingStage } from './DressingStage';
import { lineSeed } from './generationLines';
import { progressLedger, progressTarget, progressText } from './generationProgress';
import { DECODE_LIMIT_MS, FLASH_PEAK_MS, REVEAL_TOTAL_MS, REVEAL_WATCHDOG_MS, RevealSurface, revealLedger } from './generationReveal';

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
  /** 'mini': the small window, the same photo and spot and reveal without the garments, the line and the percent. */
  surface?: RevealSurface;
  /** When the try-on began and its server stage, for the percent. */
  startedAt?: number;
  stage?: string | null;
  /** The chosen garments' pictures: they go onto the figure while the look is put on. */
  garments?: (string | undefined | null)[];
  /**
   * The screen fires a camera flash as the reveal starts: the runway then leaves at once at the flash's peak, and the look
   * appears as the flash fades (without it the runway fades off the look over REVEAL_TOTAL_MS).
   */
  flashCut?: boolean;
};

const PERCENT_TICK_MS = 250;

/**
 * The one picture of a try-on being made, in every window: the runway (DressingStage), the photo dim under a follow spot,
 * the garments going onto the figure, the server's real stage setting the light; one line under it changes every few
 * seconds. The runway holds until the finished picture has been decoded (nothing else ever stands in its place: not the
 * person's own photo), then the light gives way to the look (under the screen's flash: at once, at its peak). The source
 * photo is shown only when the user asks for it (`showBefore`), never on its own.
 * With reduced motion the runway stands still and the line keeps to what is happening.
 */
export function DevelopingImage({ photoUri, resultUri, developing, isDark, children, active = true, beforeUri, showBefore = false, onRevealStart, onRevealEnd, revealKey, surface = 'full', startedAt, stage, garments, flashCut = false }: Props) {
  const reduced = useReducedMotion();
  const done = Boolean(resultUri) && !developing;
  // Seen running: its reveal is owed here, even if it finishes while nobody is looking.
  if (revealKey && !done) revealLedger.track(revealKey);
  const owedAtMount = useRef(done && Boolean(revealKey) && revealLedger.owes(revealKey!, surface)).current;
  const haze = useRef(new Animated.Value(0)).current;
  const wipe = useRef(new Animated.Value(showBefore ? 1 : 0)).current;
  const [tall, setTall] = useState(0);
  const [wide, setWide] = useState(0);
  const revealStart = useRef(onRevealStart);
  revealStart.current = onRevealStart;
  const revealEnd = useRef(onRevealEnd);
  revealEnd.current = onRevealEnd;
  const [revealed, setRevealed] = useState(done && !owedAtMount);
  // The finished picture has been decoded (its probe below has loaded): only then may the runway leave.
  const [decoded, setDecoded] = useState(false);
  const decodedUri = useRef<string | null>(null);
  const markDecoded = (uri: string | null) => { if (uri && uri === resultUri) { decodedUri.current = uri; setDecoded(true); } };
  const playing = useRef(false);
  // Neither running nor finished (a failed try-on, one waiting for a retry): just the photo, still and whole.
  const inPlaceholder = developing || done;

  // A new result (or none): it has to be decoded again before it can be shown.
  useEffect(() => { if (decodedUri.current !== resultUri) setDecoded(false); }, [resultUri]);

  useEffect(() => {
    if (!done) { playing.current = false; haze.stopAnimation(); haze.setValue(0); setRevealed(false); return; }
    if (revealed || !active || playing.current) return;
    // Played on another screen meanwhile: the look just stands here.
    if (revealKey && !revealLedger.owes(revealKey, surface)) { setRevealed(true); return; }
    // The runway holds (its status, its light) until the picture is ready to be seen.
    if (!decoded) return;
    if (revealKey) revealLedger.settle(revealKey, surface);
    revealStart.current?.();
    playing.current = true;
    // Once begun the reveal plays on even if the screen is left.
    if (flashCut && !reduced) { setTimeout(() => { haze.stopAnimation(); haze.setValue(1); setRevealed(true); }, FLASH_PEAK_MS); return; }
    // The house light gives way: the runway fades off the look lying sharp under it.
    Animated.timing(haze, { toValue: 1, duration: reduced ? 300 : REVEAL_TOTAL_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(({ finished }) => { if (finished) setRevealed(true); });
  }, [done, active, decoded]);

  // A picture that never loads (a broken link) does not keep the runway up for ever.
  useEffect(() => {
    if (!done || decoded || revealed) return;
    const limit = setTimeout(() => { decodedUri.current = resultUri; setDecoded(true); }, DECODE_LIMIT_MS);
    return () => clearTimeout(limit);
  }, [done, decoded, revealed, resultUri]);

  // Whatever happens, a decoded look on screen does not stay behind the runway.
  const showNow = () => { haze.stopAnimation(); setRevealed(true); };
  useEffect(() => {
    if (!done || !active || revealed || !decoded) return;
    const watchdog = setTimeout(showNow, REVEAL_WATCHDOG_MS);
    return () => clearTimeout(watchdog);
  }, [done, active, revealed, decoded]);

  useEffect(() => { if (revealed) revealEnd.current?.(); }, [revealed]);

  // The before/after, only when asked for: the source photo wipes over the look and back.
  const firstCompare = useRef(true);
  useEffect(() => {
    if (firstCompare.current) { firstCompare.current = false; return; }
    wipe.stopAnimation();
    if (reduced) wipe.setValue(showBefore ? 1 : 0);
    else Animated.timing(wipe, { toValue: showBefore ? 1 : 0, duration: 360, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start();
  }, [showBefore]);

  const measure = (event: LayoutChangeEvent) => { setTall(event.nativeEvent.layout.height); setWide(event.nativeEvent.layout.width); };
  const neutral = paletteFor(isDark).raised;
  const seed = lineSeed(revealKey);

  return (
    <View style={StyleSheet.absoluteFill} onLayout={measure}>
      {done ? <View pointerEvents={revealed ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>{children}</View> : null}
      {/* The probe: the finished picture decoded off screen, so the reveal never shows a frame still loading. */}
      {done && resultUri && !decoded && !revealed ? <Image key={resultUri} source={{ uri: resultUri }} fadeDuration={0} style={styles.probe}
        onLoad={() => markDecoded(resultUri)} onError={() => markDecoded(resultUri)} accessibilityElementsHidden importantForAccessibility="no" /> : null}
      {!inPlaceholder && photoUri ? <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
      {inPlaceholder && !revealed ? (
        // One layer for the whole runway: the reveal fades it off the look as a whole.
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: haze.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
          <DressingStage width={wide} height={tall} isDark={isDark} photoUri={photoUri} garments={garments} stage={stage} startedAt={startedAt} surface={surface}
            running={active && !reduced && developing} reduced={reduced} seed={seed} />
          {surface === 'full' && tall >= 160 ? <DressingLine stage={stage} startedAt={startedAt} isDark={isDark} running={active && developing} reduced={reduced} seed={seed} /> : null}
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
    <View pointerEvents="none" accessibilityLabel={`${percent} %`} style={[styles.percent, { backgroundColor: paletteFor(isDark).veil }]}>
      <Text maxFontSizeMultiplier={1.2} style={[font('medium'), styles.percentText, { color: paletteFor(isDark).ink }]}>{percent} %</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  percent: { position: 'absolute', right: 10, top: 10, height: 28, minWidth: 54, paddingHorizontal: 8, borderRadius: RADIUS.mark + 3, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  percentText: { fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  before: { position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' },
  probe: { position: 'absolute', left: 0, top: 0, width: 2, height: 2, opacity: 0 },
  wipeEdge: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: paletteFor(false).surface },
});
