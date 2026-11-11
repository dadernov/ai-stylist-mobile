import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { STAGE } from '../../constants/theme';
import { useT } from '../../constants/i18n';
import { font } from './studio';
import { progressTarget } from './generationProgress';
import { arrivalPulse, isStageStep, LINE_MS, lineAt, lineGroup, loopMs, NO_STAGE_DRESSING_AT, nextStageStep, RunwayPhase, runwayPhase, thumbLayout, travelRange, VEIL } from './generationLines';

const NATIVE = Platform.OS !== 'web';
// The veil is three frames tall with the follow spot's hole at its middle; the floor shade lies under the line.
const VEIL_IMAGE = { dark: require('../../../assets/stage/runway-veil-dark.png'), light: require('../../../assets/stage/runway-veil-light.png') };
const FLOOR_IMAGE = { dark: require('../../../assets/stage/runway-floor-dark.png'), light: require('../../../assets/stage/runway-floor-light.png') };
/** The room the line takes at the bottom of the picture: two short lines at most. */
export const LINE_BLOCK = 60;
/** Where the figure's middle is, as a share of the picture's height: the spot rests there, the garments go there. */
const FIGURE_Y = 0.42;
/** The light opening as each garment reaches the figure, as an interpolation of the dressing clock. */
const pulseRange = (count: number) => { const pulse = arrivalPulse(count); return { inputRange: pulse.input, outputRange: pulse.output }; };

type Props = {
  width: number;
  height: number;
  isDark: boolean;
  /** The photo being dressed: it stands dim in the frame while the light works over it. */
  photoUri: string | null;
  /** The chosen garments' pictures: they wait lit under the figure and go onto it. */
  garments?: (string | undefined | null)[];
  stage?: string | null;
  startedAt?: number;
  /** Moving; otherwise one still frame (reduced motion, a page or screen out of sight). */
  running: boolean;
  reduced: boolean;
  /** 'mini': the small window, only the photo and the spot. */
  surface: 'full' | 'mini';
  seed: number;
};

/**
 * The picture's place while a try-on is made, as a show: the photo dim in the frame, a hard spot sweeping it while the
 * garments are read, the garments travelling onto the figure while they are put on, the light breathing while the picture
 * develops. Its phase is the server's real stage. Every motion is a native-driver loop: no JS per frame.
 */
export function RunwayStage({ width, height, isDark, photoUri, garments = [], stage, startedAt, running, reduced, surface, seed }: Props) {
  const late = useNoStageLate(stage, startedAt, running);
  const phase = runwayPhase(stage, late ? NO_STAGE_DRESSING_AT : 0);
  const full = surface === 'full';
  const ground = isDark ? STAGE.black : STAGE.cyclorama;
  const pictures = useMemo(() => garments.filter((uri): uri is string => Boolean(uri)), [garments.join('|')]);
  const moving = running && !reduced;

  // The spot: its middle on the frame (px), its size, and how much the veil around it hides.
  const spotY = useRef(new Animated.Value(height * FIGURE_Y)).current;
  const spotScale = useRef(new Animated.Value(1)).current;
  const level = useRef(new Animated.Value(VEIL[phase])).current;
  // One clock for the garments (a loop from 0 to 1).
  const clock = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!height) return;
    const centre = height * (phase === 'finishing' ? FIGURE_Y - 0.06 : FIGURE_Y);
    const scale = phase === 'finishing' ? 1.45 : phase === 'dressing' ? 1.15 : 1;
    if (!moving) {
      spotY.stopAnimation(); spotScale.stopAnimation(); level.stopAnimation(); clock.stopAnimation();
      spotY.setValue(centre); spotScale.setValue(scale); level.setValue(VEIL[phase]); clock.setValue(phase === 'dressing' ? 0.45 : 0.5);
      return;
    }
    const ease = Easing.inOut(Easing.sin);
    const sweep = phase === 'reading'
      // Down over the photo and back up, the garments read meanwhile.
      ? Animated.loop(Animated.sequence([
        Animated.timing(spotY, { toValue: height * 0.72, duration: 2600, easing: ease, useNativeDriver: NATIVE }),
        Animated.timing(spotY, { toValue: height * 0.14, duration: 2600, easing: ease, useNativeDriver: NATIVE }),
      ]))
      : Animated.timing(spotY, { toValue: centre, duration: 900, easing: ease, useNativeDriver: NATIVE });
    const grow = Animated.timing(spotScale, { toValue: scale, duration: 900, easing: ease, useNativeDriver: NATIVE });
    const light = phase === 'finishing'
      // The picture develops: the light breathes.
      ? Animated.sequence([
        Animated.timing(level, { toValue: VEIL.finishing, duration: 700, useNativeDriver: NATIVE }),
        Animated.loop(Animated.sequence([
          Animated.timing(level, { toValue: VEIL.finishing - 0.14, duration: 1200, easing: ease, useNativeDriver: NATIVE }),
          Animated.timing(level, { toValue: VEIL.finishing + 0.06, duration: 1200, easing: ease, useNativeDriver: NATIVE }),
        ])),
      ])
      : Animated.timing(level, { toValue: VEIL[phase], duration: 900, useNativeDriver: NATIVE });
    clock.setValue(0);
    const tick = Animated.loop(Animated.timing(clock, { toValue: 1, duration: loopMs(phase, pictures.length), easing: Easing.linear, useNativeDriver: NATIVE }));
    const all = [sweep, grow, light, ...(full && pictures.length ? [tick] : [])];
    all.forEach(animation => animation.start());
    return () => all.forEach(animation => animation.stop());
  }, [phase, moving, height, full, pictures.length]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: ground }]}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {photoUri ? <Image source={{ uri: photoUri }} resizeMode="contain" fadeDuration={0} style={StyleSheet.absoluteFill} /> : null}
      {height ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: phase === 'dressing' && full && pictures.length && moving
          // Each garment reaching the figure opens the light a little.
          ? Animated.multiply(level, clock.interpolate(pulseRange(Math.min(5, pictures.length)))) : level }]}>
          <Animated.Image source={isDark ? VEIL_IMAGE.dark : VEIL_IMAGE.light} resizeMode="stretch" fadeDuration={0}
            style={{ position: 'absolute', left: 0, top: 0, width, height: height * 3,
              transform: [{ translateY: Animated.add(spotY, -height * 1.5) }, { scale: spotScale }] }} />
        </Animated.View>
      ) : null}
      {full && width && height ? <>
        {/* The floor the line stands on: a soft fall into the ground, then the ground itself under the words, whatever the spot lights. */}
        <Image source={isDark ? FLOOR_IMAGE.dark : FLOOR_IMAGE.light} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', left: 0, bottom: LINE_BLOCK, width, height: Math.min(height * 0.3, 96) }} />
        <View style={[styles.floor, { backgroundColor: ground }]} />
        {pictures.length ? <Garments pictures={pictures} width={width} height={height} phase={phase} clock={clock} /> : null}
      </> : null}
    </View>
  );
}

/** The chosen garments as small lit cards in a line under the figure: lit in turn while read, going onto the figure while put on. */
const Garments = memo(function Garments({ pictures, width, height, phase, clock }: { pictures: string[]; width: number; height: number; phase: RunwayPhase; clock: Animated.Value }) {
  const layout = thumbLayout(width, pictures.length);
  const top = height - LINE_BLOCK - layout.height - 6;
  const shown = pictures.slice(0, layout.shown);
  if (top < height * 0.45) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: phase === 'finishing' ? 0 : 1 }]}>
      {shown.map((uri, index) => {
        const x = layout.left + index * (layout.size + layout.gap);
        const toX = width / 2 - (x + layout.size / 2);
        const toY = height * FIGURE_Y - (top + layout.height / 2);
        let style;
        if (phase === 'dressing') {
          const range = travelRange(index, shown.length);
          const move = clock.interpolate({ inputRange: range.input, outputRange: range.move });
          style = {
            opacity: clock.interpolate({ inputRange: range.input, outputRange: range.opacity }),
            transform: [
              { translateX: Animated.multiply(move, toX) },
              { translateY: Animated.multiply(move, toY) },
              { scale: move.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) },
            ],
          };
        } else {
          // Read in turn: each card comes up into the light, then waits a little dimmer.
          const a = 0.05 + (0.9 * index) / shown.length;
          const step = 0.9 / shown.length;
          style = { opacity: clock.interpolate({ inputRange: [0, a, a + step / 2, a + step, 1], outputRange: [0.5, 0.5, 1, 0.5, 0.5] }) };
        }
        return (
          <Animated.View key={`${uri}-${index}`} style={[styles.card, { left: x, top, width: layout.size, height: layout.height }, style]}>
            <Image source={{ uri }} resizeMode="contain" fadeDuration={0} style={[styles.cardPicture, { width: layout.size - 6, height: layout.height - 6 }]} />
          </Animated.View>
        );
      })}
    </Animated.View>
  );
});

/** A try-on with no stage yet: past a few seconds the estimate says the look is going on. One timer, no ticking. */
function useNoStageLate(stage: string | null | undefined, startedAt: number | undefined, running: boolean) {
  const began = useRef(startedAt ?? Date.now());
  if (startedAt) began.current = startedAt;
  const reached = () => progressTarget((Date.now() - began.current) / 1000, null) >= NO_STAGE_DRESSING_AT;
  const [late, setLate] = useState(reached);
  useEffect(() => {
    if (stage || late) return;
    if (reached()) { setLate(true); return; }
    // The estimate's curve is known: wait until it crosses, checking every second at most.
    const timer = setInterval(() => { if (reached()) setLate(true); }, 1000);
    return () => clearInterval(timer);
  }, [stage, late, running]);
  return late;
}

/**
 * The one line under the picture: what is happening, then two of the stylist's remarks, every few seconds with a soft
 * cross-fade; a new stage is said at once. Still under reduced motion: only what is happening.
 */
export function RunwayLine({ stage, startedAt, isDark, running, reduced, seed }: { stage?: string | null; startedAt?: number; isDark: boolean; running: boolean; reduced: boolean; seed: number }) {
  const t = useT();
  const late = useNoStageLate(stage, startedAt, running);
  const group = lineGroup(stage, late ? NO_STAGE_DRESSING_AT : 0);
  const [step, setStep] = useState(0);
  const [shownStep, setShownStep] = useState(0);
  const [shownGroup, setShownGroup] = useState(group);
  const fade = useRef(new Animated.Value(1)).current;
  const cycling = running && !reduced;

  // A new stage: its line next, at once.
  const lastGroup = useRef(group);
  useEffect(() => {
    if (group === lastGroup.current) return;
    lastGroup.current = group;
    setStep(value => nextStageStep(value));
  }, [group]);
  useEffect(() => {
    if (!cycling) return;
    const timer = setInterval(() => setStep(value => value + 1), LINE_MS);
    return () => clearInterval(timer);
  }, [cycling]);
  // The words change calmly: out, then the new ones in. Under reduced motion only the stage's own line, without a fade.
  useEffect(() => {
    if (!cycling) { fade.stopAnimation(); fade.setValue(1); setShownStep(isStageStep(step) ? step : nextStageStep(step)); setShownGroup(group); return; }
    if (step === shownStep && group === shownGroup) return;
    const run = Animated.timing(fade, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE });
    run.start(({ finished }) => {
      if (!finished) return;
      setShownStep(step); setShownGroup(group);
      Animated.timing(fade, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
    });
    return () => run.stop();
  }, [step, group, cycling]);

  const line = t(lineAt(shownStep, shownGroup, seed));
  return (
    <View pointerEvents="none" style={styles.lineBox}>
      <Animated.Text accessibilityLiveRegion="polite" numberOfLines={2} maxFontSizeMultiplier={1.2}
        style={[styles.line, { color: isDark ? STAGE.text : STAGE.ink, opacity: fade }]}>{line}</Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  floor: { position: 'absolute', left: 0, right: 0, bottom: 0, height: LINE_BLOCK, opacity: 0.86 },
  card: { position: 'absolute', borderRadius: 2, backgroundColor: '#EDECE8', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(12,12,13,0.18)', overflow: 'hidden' },
  cardPicture: { position: 'absolute', left: 3, top: 3 },
  lineBox: { position: 'absolute', left: 16, right: 16, bottom: 0, height: LINE_BLOCK, justifyContent: 'center' },
  line: { ...font('medium'), fontSize: 14, lineHeight: 19, textAlign: 'center' },
});
