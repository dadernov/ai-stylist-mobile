import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, LayoutChangeEvent, Platform, StyleSheet, View } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { paletteFor } from '../kit/palette';
import { useReducedMotion } from '../kit/motion';
import { DressingStage } from './DressingStage';
import { lineSeed } from './generationLines';
import { DECODE_LIMIT_MS, FLASH_PEAK_MS, REVEAL_TOTAL_MS, REVEAL_WATCHDOG_MS, RevealSurface, revealLedger } from './generationReveal';

type Props = {
  /** The photo being dressed: whole and still where nothing runs (a failed try-on, one waiting for a retry), dim in the small window; the scene does not show it. */
  photoUri: string | null;
  /** The finished look; when it arrives the try-on tab's light gives way to it. */
  resultUri: string | null;
  developing: boolean;
  isDark: boolean;
  /** The sharp result once revealed (e.g. a zoomable image). */
  children?: React.ReactNode;
  /** The view is the one on screen: the stage stands still otherwise, and a look that finished meanwhile waits to be revealed until it is seen. */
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
  /** 'mini': the small window, the person's photo dim until the look comes. */
  surface?: RevealSurface;
  /** When the try-on began and its server stage, for the percent. */
  startedAt?: number;
  stage?: string | null;
  /** The look's garments: the scene is made of them. */
  garments?: (WardrobeItem | undefined | null)[];
  /** What the try-on is doing, said in the scene with its percent; without it the screen around says it. */
  label?: string;
  /** The scene is drawn by the caller over a larger place (GenerationView, the try-on tab): here only the look and its reveal. */
  stageless?: boolean;
  /** The look settles into its frame as it is revealed: only where this view stays after the reveal. */
  settle?: boolean;
  /**
   * The screen fires a camera flash as the reveal starts: the stage then leaves at once at the flash's peak, and the look
   * appears as the flash fades (without it the stage fades off the look over REVEAL_TOTAL_MS).
   */
  flashCut?: boolean;
};

const NATIVE = Platform.OS !== 'web';

/**
 * The one picture of a try-on being made, in every window: the scene (DressingStage), the look's garments in the light.
 * It holds until the finished picture has been decoded (nothing else ever stands in its place: not the person's own
 * photo), then gives way to the look (under the screen's flash: at once, at its peak). The source photo is shown only
 * when the user asks for it (`showBefore`), never on its own. With reduced motion the scene stands still.
 */
export function DevelopingImage({ photoUri, resultUri, developing, isDark, children, active = true, beforeUri, showBefore = false, onRevealStart, onRevealEnd, revealKey, surface = 'full', startedAt, stage, garments, label, stageless = false, settle = false, flashCut = false }: Props) {
  const reduced = useReducedMotion();
  const done = Boolean(resultUri) && !developing;
  // Seen running: its reveal is owed here, even if it finishes while nobody is looking.
  if (revealKey && !done) revealLedger.track(revealKey);
  const owedAtMount = useRef(done && Boolean(revealKey) && revealLedger.owes(revealKey!, surface)).current;
  const haze = useRef(new Animated.Value(0)).current;
  const wipe = useRef(new Animated.Value(showBefore ? 1 : 0)).current;
  const near = useRef(new Animated.Value(0)).current;
  const [tall, setTall] = useState(0);
  const [wide, setWide] = useState(0);
  const revealStart = useRef(onRevealStart);
  revealStart.current = onRevealStart;
  const revealEnd = useRef(onRevealEnd);
  revealEnd.current = onRevealEnd;
  const [revealed, setRevealed] = useState(done && !owedAtMount);
  // The finished picture has been decoded (its probe below has loaded): only then may the stage leave.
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
    // The stage holds (its status, its light) until the picture is ready to be seen.
    if (!decoded) return;
    if (revealKey) revealLedger.settle(revealKey, surface);
    revealStart.current?.();
    playing.current = true;
    if (settle && !reduced) {
      near.setValue(1);
      Animated.timing(near, { toValue: 0, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
    }
    // Once begun the reveal plays on even if the screen is left.
    if (flashCut && !reduced) { setTimeout(() => { haze.stopAnimation(); haze.setValue(1); setRevealed(true); }, FLASH_PEAK_MS); return; }
    // The house light gives way: the stage fades off the look lying sharp under it.
    Animated.timing(haze, { toValue: 1, duration: reduced ? 300 : REVEAL_TOTAL_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(({ finished }) => { if (finished) setRevealed(true); });
  }, [done, active, decoded]);

  // A picture that never loads (a broken link) does not keep the stage up for ever.
  useEffect(() => {
    if (!done || decoded || revealed) return;
    const limit = setTimeout(() => { decodedUri.current = resultUri; setDecoded(true); }, DECODE_LIMIT_MS);
    return () => clearTimeout(limit);
  }, [done, decoded, revealed, resultUri]);

  // Whatever happens, a decoded look on screen does not stay behind the stage.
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
      {done ? <Animated.View pointerEvents={revealed ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, settle
        ? { transform: [{ scale: near.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] } : null]}>{children}</Animated.View> : null}
      {/* The probe: the finished picture decoded off screen, so the reveal never shows a frame still loading. */}
      {done && resultUri && !decoded && !revealed ? <Image key={resultUri} source={{ uri: resultUri }} fadeDuration={0} style={styles.probe}
        onLoad={() => markDecoded(resultUri)} onError={() => markDecoded(resultUri)} accessibilityElementsHidden importantForAccessibility="no" /> : null}
      {!inPlaceholder && photoUri ? <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
      {inPlaceholder && !revealed && !stageless ? (
        // One layer for the whole scene: the reveal fades it off the look as a whole.
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: haze.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
          {surface === 'mini' ? <MiniWait photoUri={photoUri} isDark={isDark} running={active && !reduced && developing} />
            : <DressingStage width={wide} height={tall} isDark={isDark} garments={garments} label={label} stage={stage} startedAt={startedAt} jobKey={revealKey}
              finished={done} running={active && developing} reduced={reduced} seed={seed} framed />}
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

/** The small window while it runs: the person's photo, dim and slowly breathing. Too small for the garments. */
function MiniWait({ photoUri, isDark, running }: { photoUri: string | null; isDark: boolean; running: boolean }) {
  const level = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (!running) { level.stopAnimation(); level.setValue(0.5); return; }
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(level, { toValue: 0.8, duration: 1300, easing: ease, useNativeDriver: NATIVE }),
      Animated.timing(level, { toValue: 0.45, duration: 1300, easing: ease, useNativeDriver: NATIVE })
    ]));
    loop.start();
    return () => loop.stop();
  }, [running]);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: paletteFor(isDark).raised }]}>
      {photoUri ? <Animated.Image source={{ uri: photoUri }} resizeMode="contain" fadeDuration={0} style={[StyleSheet.absoluteFill, { opacity: level }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  before: { position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' },
  probe: { position: 'absolute', left: 0, top: 0, width: 2, height: 2, opacity: 0 },
  wipeEdge: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: paletteFor(false).surface },
});
