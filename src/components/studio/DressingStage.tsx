import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { PRINT, RADIUS, shadow } from '../../constants/theme';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { isCutout } from '../../domain/cutout';
import { boardPieces, garmentFit, garmentRect, pieceShape, printRect } from '../board/board';
import { STAGE_IMAGES } from '../kit/images';
import { selectionHaptic } from '../../services/haptics';
import { alpha, paletteFor } from '../kit/palette';
import { display, font } from '../kit/text';
import { DressingPhase, dressingPhase, lineAt, NO_STAGE_DRESSING_AT } from './generationLines';
import { progressLedger, progressTarget, progressText } from './generationProgress';
import { BEAT_MS, depthOf, frontAt, LIGHT_WEIGHT, lightBox, ringTable, standGrid, TURN_MS } from './showcase';
import { useAspects } from './useAspects';

const NATIVE = Platform.OS !== 'web';
const PERCENT_TICK_MS = 250;
/** Two lines of the phrase and the air under them. */
const PHRASE = { large: 78, small: 58 };
const SMOOTH = Easing.bezier(0.6, 0, 0.16, 1);

type Props = {
  width: number;
  height: number;
  isDark: boolean;
  /** The look's garments: the scene is made of them. */
  garments?: (WardrobeItem | undefined | null)[];
  /** What the try-on is doing, in words (tryon/statusLine). Without it the scene says nothing: the screen around it does. */
  label?: string;
  /** The one thing worth knowing while it runs, under the status for its first seconds. */
  note?: string;
  stage?: string | null;
  startedAt?: number;
  /** The try-on's id: every window shows the same percent. */
  jobKey?: string;
  finished?: boolean;
  /** On screen and at work: the percent goes on. A page or a screen out of sight stands still. */
  running: boolean;
  /** Reduced motion: one still frame of the whole look, only the hairline and the words go on. */
  reduced: boolean;
  seed: number;
  /** Standing in a frame narrower than the screen: the light and the neighbours melt into the page at its sides, never cut. */
  framed?: boolean;
  /** The page's own gutter, for a scene that runs to the screen's edges. */
  gutter?: number;
};

/**
 * The picture's place while a try-on is made: the look's own garments in a studio's light. They stand as one even grid
 * while the photo is on its way, then turn through the light one at a time while the look is put on, and gather again for
 * the last touches (the server's real stage). The person is not here: they come with the finished picture. Under them one
 * large phrase of the stylist's, a hairline that fills, and one line: what is happening and how far.
 */
export function DressingStage({ width, height, isDark, garments = [], label, note, stage, startedAt, jobKey, finished = false, running, reduced, seed, framed = false, gutter: pageGutter }: Props) {
  const c = paletteFor(isDark);
  const late = useNoStageLate(stage, startedAt, running);
  const phase = dressingPhase(stage, late ? NO_STAGE_DRESSING_AT : 0);
  const pieces = useMemo(() => boardPieces(garments.filter((item): item is WardrobeItem => Boolean(item?.imageUri))), [garments.map(item => item?.id).join('|')]);
  const moving = running && !reduced;
  // One beat for the whole scene: the next garment and the next phrase come together.
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => setBeat(value => value + 1), BEAT_MS);
    return () => clearInterval(timer);
  }, [moving]);

  const words = Boolean(label);
  const wide = width >= 330;
  const gutter = pageGutter ?? (wide ? 20 : 14);
  const phrase = words && height >= 380 && width >= 220;
  const foot = words ? (phrase ? (wide ? PHRASE.large : PHRASE.small) : 0) + 46 + (note ? 26 : 0) : 0;
  const room = height - foot;
  if (!width || !height) return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.ground }]} />;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: c.ground }]}>
      <Light width={width} height={room} framed={framed} isDark={isDark} phase={phase} moving={moving} />
      <View style={{ width, height: room }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Turntable pieces={pieces} width={width} height={room} isDark={isDark} phase={phase} beat={beat} moving={moving} />
      </View>
      {framed ? <>
        <LinearGradient colors={[c.ground, alpha(c.ground, 0)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.side, { left: 0 }]} />
        <LinearGradient colors={[alpha(c.ground, 0), c.ground]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.side, { right: 0 }]} />
      </> : null}
      {words ? (
        <View style={[styles.foot, { left: gutter, right: gutter, height: foot }]}>
          {phrase ? <Phrase text={lineAt(beat, seed)} moving={moving} large={wide} color={c.ink} /> : null}
          <Progress label={label!} width={width - gutter * 2} isDark={isDark} jobKey={jobKey} stage={stage} startedAt={startedAt} finished={finished} running={running} />
          {note ? <Note text={note} color={c.soft} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** A pool of light on the studio's paper: black clothes and white ones both stand out in it. It breathes, and opens for the last touches. */
const Light = memo(function Light({ width, height, framed, isDark, phase, moving }: { width: number; height: number; framed: boolean; isDark: boolean; phase: DressingPhase; moving: boolean }) {
  const c = paletteFor(isDark);
  const id = `light${useId().replace(/[^a-z0-9]/gi, '')}`;
  const breath = useRef(new Animated.Value(0)).current;
  const open = useRef(new Animated.Value(phase === 'finishing' ? 1 : 0)).current;
  useEffect(() => {
    if (!moving) { breath.stopAnimation(); breath.setValue(0.5); return; }
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: 3600, easing: ease, useNativeDriver: NATIVE }),
      Animated.timing(breath, { toValue: 0, duration: 3600, easing: ease, useNativeDriver: NATIVE })
    ]));
    loop.start();
    return () => loop.stop();
  }, [moving]);
  useEffect(() => {
    Animated.timing(open, { toValue: phase === 'finishing' ? 1 : 0, duration: moving ? 1600 : 0, easing: SMOOTH, useNativeDriver: NATIVE }).start();
  }, [phase, moving]);
  // Past the screen's sides (inside a frame's), and gone before the top and the words: its edge is never seen, whatever the scale.
  const side = width * (framed ? 0.94 : 1.6), tall = Math.min(height * 0.84, width * 1.7);
  return (
    <Animated.View style={{ position: 'absolute', left: (width - side) / 2, top: (height - tall) / 2, width: side, height: tall,
      opacity: breath.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }),
      transform: [{ scale: Animated.add(breath.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.02] }), open.interpolate({ inputRange: [0, 1], outputRange: [0, 0.16] })) }] }}>
      <Svg width={side} height={tall}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={c.tile[0]} stopOpacity={1} />
            <Stop offset="0.34" stopColor={isDark ? c.tile[1] : c.tile[0]} stopOpacity={isDark ? 0.86 : 0.9} />
            <Stop offset="0.7" stopColor={isDark ? c.tile[1] : c.tile[0]} stopOpacity={isDark ? 0.24 : 0.36} />
            <Stop offset="1" stopColor={isDark ? c.tile[1] : c.tile[0]} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={side} height={tall} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
});

/** The garments: the even grid before and after, the turntable between. The turn is one native timing a beat; nothing runs per frame in JS. */
const Turntable = memo(function Turntable({ pieces, width, height, isDark, phase, beat, moving }: { pieces: WardrobeItem[]; width: number; height: number; isDark: boolean; phase: DressingPhase; beat: number; moving: boolean }) {
  const count = pieces.length;
  const aspects = useAspects(pieces);
  const turning = phase === 'dressing' && count > 1;
  const clock = useRef(new Animated.Value(0)).current;
  const grid = useRef(new Animated.Value(turning && moving ? 0 : 1)).current;
  const enter = useRef(new Animated.Value(moving ? 0 : 1)).current;
  const float = useRef(new Animated.Value(0.5)).current;
  const [front, setFront] = useState(0);
  const at = useRef(0);

  useEffect(() => {
    if (!moving) { enter.stopAnimation(); enter.setValue(1); float.stopAnimation(); float.setValue(0.5); return; }
    Animated.timing(enter, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 2600, easing: ease, useNativeDriver: NATIVE }),
      Animated.timing(float, { toValue: 0, duration: 2600, easing: ease, useNativeDriver: NATIVE })
    ]));
    loop.start();
    return () => loop.stop();
  }, [moving]);

  // The grid gives way to the turntable and comes back; standing still, the look is shown whole.
  useEffect(() => {
    const to = turning && moving ? 0 : 1;
    if (!moving) { grid.stopAnimation(); grid.setValue(1); return; }
    Animated.timing(grid, { toValue: to, duration: 1500, easing: SMOOTH, useNativeDriver: NATIVE }).start();
  }, [turning, moving]);

  // Each beat turns the table by one garment.
  const lastBeat = useRef(beat);
  useEffect(() => {
    if (beat === lastBeat.current) return;
    lastBeat.current = beat;
    if (!turning || !moving) return;
    const from = at.current;
    at.current = frontAt(from + 1, count);
    clock.setValue(from);
    Animated.timing(clock, { toValue: from + 1, duration: TURN_MS, easing: SMOOTH, useNativeDriver: NATIVE }).start();
    // Half way round the next one is the nearer: it comes over the one that leaves.
    const swap = setTimeout(() => setFront(at.current), TURN_MS * 0.46);
    return () => clearTimeout(swap);
  }, [beat, turning, moving, count]);

  const box = lightBox(width, height);
  const { cells, top } = useMemo(() => standGrid(count, width, height), [count, width, height]);
  const away = grid.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: enter, transform: [{ translateY: Animated.add(
      enter.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }), float.interpolate({ inputRange: [0, 1], outputRange: [4, -4] })) }] }]}>
      {pieces.map((item, index) => {
        const uri = item.imageUri!;
        const cutout = isCutout(uri) || Boolean(item.cutoutMeta);
        const shape = pieceShape(item.cutoutMeta, aspects[item.id]);
        const cell = cells[index];
        const inLight = cutout ? garmentFit(shape.aspect, shape.fill, box.width, box.height, LIGHT_WEIGHT)
          : printRect({ x: 0, y: 0, w: box.width, h: box.height }, aspects[item.id]);
        const inCell = cutout ? garmentRect(cell.box, shape.aspect, shape.fill) : printRect(cell.box, aspects[item.id]);
        const ring = ringTable(index, count, width * 0.46);
        const turn = (values: number[]) => clock.interpolate({ inputRange: ring.input, outputRange: values });
        const mix = (values: number[], still: number) => count < 2 ? still : Animated.add(Animated.multiply(turn(values), away), grid.interpolate({ inputRange: [0, 1], outputRange: [0, still] }));
        const alone = count < 2;
        const gridX = alone ? 0 : 20 + inCell.x + inCell.w / 2 - width / 2;
        const gridY = alone ? 0 : top + inCell.y + inCell.h / 2 - height / 2;
        const gridScale = alone ? 1 : inCell.h / Math.max(1, inLight.h);
        return (
          <Animated.View key={item.id} style={{ position: 'absolute', left: (width - inLight.w) / 2, top: (height - inLight.h) / 2, width: inLight.w, height: inLight.h,
            zIndex: depthOf(index, front, count), opacity: shape.known || !cutout ? mix(ring.opacity, 1) : 0,
            transform: [{ translateX: mix(ring.x, gridX) }, { translateY: mix(ring.y, gridY) }, { scale: mix(ring.scale, gridScale) }] }}>
            {cutout ? <Image source={STAGE_IMAGES.contactShadow.source} resizeMode="stretch" fadeDuration={0}
              style={{ position: 'absolute', left: inLight.w * 0.06, bottom: -26, width: inLight.w * 0.88, height: 26, opacity: isDark ? 0.9 : 0.5 }} /> : null}
            <View style={cutout ? null : [styles.print, shadow(isDark, 'lift')]}>
              <Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: inLight.w, height: inLight.h, borderRadius: cutout ? 0 : RADIUS.tile }} />
            </View>
          </Animated.View>
        );
      })}
    </Animated.View>
  );
});

/** The stylist's phrase, large: the old one leaves upwards, the new one rises into its place. */
const Phrase = memo(function Phrase({ text, moving, large, color }: { text: string; moving: boolean; large: boolean; color: string }) {
  const t = useT();
  const [shown, setShown] = useState(text);
  const place = useRef(new Animated.Value(moving ? -1 : 0)).current;
  useEffect(() => {
    if (!moving) { place.stopAnimation(); place.setValue(0); setShown(text); return; }
    const rise = () => { place.setValue(-1); Animated.timing(place, { toValue: 0, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start(); };
    if (text === shown) { rise(); return; }
    Animated.timing(place, { toValue: 1, duration: 300, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }).start(({ finished }) => {
      if (!finished) return;
      setShown(text); rise();
    });
  }, [text, moving]);
  const line = t(shown);
  return (
    <View style={[styles.phraseBox, { height: large ? PHRASE.large : PHRASE.small }]}>
      <Animated.Text numberOfLines={2} maxFontSizeMultiplier={1.05} style={[display(line), large ? styles.phrase : styles.phraseSmall, { color,
        opacity: place.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
        transform: [{ translateY: place.interpolate({ inputRange: [-1, 0, 1], outputRange: [30, 0, -14] }) }] }]}>{line}</Animated.Text>
    </View>
  );
});

/** What is happening and how far: a hairline that fills smoothly, the words under it. It ticks on its own, so the scene never re-renders for it. */
function Progress({ label, width, isDark, jobKey, stage, startedAt, finished, running }: { label: string; width: number; isDark: boolean; jobKey?: string; stage?: string | null; startedAt?: number; finished: boolean; running: boolean }) {
  const c = paletteFor(isDark);
  const began = useRef(startedAt ?? Date.now());
  if (startedAt) began.current = startedAt;
  const own = useRef(`scene-${Math.random()}`).current;
  const read = () => progressLedger.advance(jobKey || own, progressTarget((Date.now() - began.current) / 1000, stage), Date.now());
  const [shown, setShown] = useState(read);
  useEffect(() => {
    if (!running || finished) return;
    setShown(read());
    const timer = setInterval(() => setShown(read()), PERCENT_TICK_MS);
    return () => clearInterval(timer);
  }, [running, finished, stage, jobKey]);
  // Each new stage of the try-on on screen is a small tick under the thumb.
  const lastStage = useRef(stage);
  useEffect(() => {
    if (stage === lastStage.current) return;
    lastStage.current = stage;
    if (stage && running) selectionHaptic();
  }, [stage, running]);
  const percent = progressText(shown, finished);
  const fill = useRef(new Animated.Value(shown / 100)).current;
  useEffect(() => {
    Animated.timing(fill, { toValue: finished ? 1 : shown / 100, duration: finished ? 240 : PERCENT_TICK_MS + 60, easing: Easing.linear, useNativeDriver: NATIVE }).start();
  }, [shown, finished]);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={`${label}, ${percent} %`} accessibilityLiveRegion="polite" style={styles.progress}>
      <View style={[styles.track, { backgroundColor: c.edge }]}>
        <Animated.View style={{ width, height: 2, backgroundColor: c.ink, transform: [{ translateX: fill.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }] }} />
      </View>
      <View style={styles.statusRow}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.status, { color: c.ink }]}>{label}</Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.percent, { color: c.soft }]}>{`${percent} %`}</Text>
      </View>
    </View>
  );
}

/** Said once, then it leaves the scene to the clothes; its place stays, so nothing moves. */
function Note({ text, color }: { text: string; color: string }) {
  const seen = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const timer = setTimeout(() => Animated.timing(seen, { toValue: 0, duration: 600, useNativeDriver: NATIVE }).start(), 7000);
    return () => clearTimeout(timer);
  }, []);
  return <Animated.Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={[styles.note, { color, opacity: seen }]}>{text}</Animated.Text>;
}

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

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  side: { position: 'absolute', top: 0, bottom: 0, width: 36 },
  foot: { position: 'absolute', bottom: 0, justifyContent: 'flex-start' },
  // Its own window: the new phrase comes up from behind the hairline, never over it.
  phraseBox: { justifyContent: 'flex-end', paddingBottom: 10, overflow: 'hidden' },
  phrase: { fontSize: 26, lineHeight: 33, letterSpacing: -0.5 },
  phraseSmall: { fontSize: 17, lineHeight: 23, letterSpacing: -0.2 },
  progress: { height: 46 },
  track: { height: 2, borderRadius: 1, overflow: 'hidden' },
  statusRow: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: 10 },
  status: { ...font('medium'), fontSize: 15, lineHeight: 20, flex: 1, minWidth: 0 },
  percent: { ...font('regular'), fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
  note: { ...font('regular'), fontSize: 13, lineHeight: 18, height: 26 },
  print: { backgroundColor: PRINT, borderRadius: RADIUS.tile }
});
