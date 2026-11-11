import { memo, useMemo, useRef } from 'react';
import { Animated, PanResponder, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { mono } from '../studio/studio';
import { formatExit, scaleLabels, scaleX } from './numbers';
import { useStageColors } from './tokens';

/** The scale's height: 44 pt to touch. */
export const SCRUBBER_HEIGHT = 44;
/** The most ticks drawn: a longer collection draws every n-th. */
const MAX_TICKS = 96;

export type ScrubberProps = {
  /** How many numbers the scale has: 01…count. */
  count: number;
  /** The scale index (0-based) of the current item: its number is shown over the red mark. */
  current: number;
  /** The scale indices that can be reached, in browsing order (a filtered section); every index by default. */
  stops?: number[];
  /** The live position in `stops` (0…stops.length − 1): the red mark follows it on the native side while a swipe runs. */
  position?: Animated.Value | Animated.AnimatedInterpolation<number>;
  /** Section starts: taller ticks. */
  marks?: number[];
  /** A tap or a drag reached this stop (an index into `stops`). */
  onSeek?: (stop: number) => void;
  /** The finger let go on this stop. */
  onSeekEnd?: (stop: number) => void;
  /** false: a static scale (no touches). */
  interactive?: boolean;
  /** Its width (required: the ticks are placed in pt). */
  width: number;
  /** Read out with the value: «Вещь 7 из 24». */
  accessibilityLabel?: string;
  accessibilityValueText?: string;
  /**
   * The plain ruler (Гардероб): no numbers on the scale or over the mark, only thin ticks and the current mark with its
   * tally dot; the place is said in words beside it by the screen («3 из 12»).
   */
  plain?: boolean;
  style?: StyleProp<ViewStyle>;
};

export { scaleLabels, scaleX } from './numbers';

/**
 * The scrubber: a thin ruled scale 01…N with taller ticks where sections start and the current item's red mark with its
 * number over it. Tap or drag along it to go to an item (44 pt high, the nearest reachable one); with `position` the
 * mark glides with a swipe on the native side. `interactive={false}` is the static display. Adjustable for VoiceOver.
 */
export const Scrubber = memo(function Scrubber({ count, current, stops, position, marks, onSeek, onSeekEnd, interactive = true, width, accessibilityLabel, accessibilityValueText, plain = false, style }: ScrubberProps) {
  const c = useStageColors();
  const reach = useMemo(() => stops ?? Array.from({ length: count }, (_, i) => i), [stops, count]);
  const reachable = useMemo(() => new Set(reach), [reach]);
  const markSet = useMemo(() => new Set(marks ?? []), [marks]);
  const every = Math.max(1, Math.ceil(count / MAX_TICKS));
  const currentX = scaleX(current, count, width);
  // The mark: at the current item, or gliding along the reachable stops with the swipe.
  const markX = useMemo(() => {
    if (!position || reach.length < 2) return null;
    return (position as Animated.Value).interpolate({ inputRange: reach.map((_, k) => k), outputRange: reach.map(i => scaleX(i, count, width)), extrapolate: 'clamp' });
  }, [position, reach, count, width]);
  const labels = plain ? [] : scaleLabels(count, width, currentX);

  const live = useRef({ reach, count, width, onSeek, onSeekEnd, last: -1, origin: 0 }).current;
  live.reach = reach; live.count = count; live.width = width; live.onSeek = onSeek; live.onSeekEnd = onSeekEnd;
  const nearest = (x: number) => {
    let best = 0, bestD = Infinity;
    live.reach.forEach((i, k) => { const d = Math.abs(scaleX(i, live.count, live.width) - x); if (d < bestD) { bestD = d; best = k; } });
    return best;
  };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: event => {
      // The scale's left edge on the page: moves are read against it, wherever the finger wanders.
      live.origin = event.nativeEvent.pageX - event.nativeEvent.locationX;
      const k = nearest(event.nativeEvent.locationX);
      live.last = k;
      live.onSeek?.(k);
    },
    onPanResponderMove: (_, g) => {
      const k = nearest(g.moveX - live.origin);
      if (k !== live.last) { live.last = k; live.onSeek?.(k); }
    },
    onPanResponderRelease: () => { if (live.last >= 0) live.onSeekEnd?.(live.last); },
    onPanResponderTerminate: () => { if (live.last >= 0) live.onSeekEnd?.(live.last); }
  })).current;

  const currentStop = Math.max(0, reach.indexOf(current));
  return (
    <View style={[{ width, height: SCRUBBER_HEIGHT }, style]} {...(interactive ? pan.panHandlers : {})}
      accessible={interactive} accessibilityRole={interactive ? 'adjustable' : undefined} accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValueText ? { text: accessibilityValueText } : undefined}
      accessibilityActions={interactive ? [{ name: 'increment' }, { name: 'decrement' }] : undefined}
      onAccessibilityAction={event => {
        const k = event.nativeEvent.actionName === 'increment' ? Math.min(reach.length - 1, currentStop + 1) : Math.max(0, currentStop - 1);
        onSeek?.(k); onSeekEnd?.(k);
      }}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: count }, (_, i) => i).filter(i => i % every === 0 || markSet.has(i) || i === count - 1).map(i => {
          const section = markSet.has(i);
          return <View key={i} style={[styles.tick, plain && styles.tickPlain, { left: scaleX(i, count, width), height: section ? (plain ? 12 : 11) : plain ? 6 : 7, backgroundColor: reachable.has(i) ? c.faint : c.line }]} />;
        })}
        {plain ? <View style={[styles.baseline, { width, backgroundColor: c.line }]} /> : null}
        {labels.map(i => (
          <Text key={`n${i}`} style={[mono(500), styles.label, { left: scaleX(i, count, width) - 14, color: c.faint }]}>{formatExit(i + 1, count)}</Text>
        ))}
        {/* The current mark, its number and the tally dot. */}
        <Animated.View style={[styles.mark, { transform: [{ translateX: markX ?? currentX }] }]}>
          <View style={[styles.markLine, plain && styles.markLinePlain, { backgroundColor: c.ink }]} />
          <View style={[styles.dot, plain && styles.dotPlain, { backgroundColor: c.tally, shadowColor: c.tally }]} />
          {plain ? null : <Text style={[mono(500), styles.markLabel, { color: c.ink }]}>{formatExit(current + 1, count)}</Text>}
        </Animated.View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  // Ticks stand on a baseline 14 pt above the bottom; numbers under them.
  tick: { position: 'absolute', bottom: 14, width: 1 },
  label: { position: 'absolute', bottom: 0, width: 28, textAlign: 'center', fontSize: 9, lineHeight: 12, letterSpacing: 0.7 },
  mark: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 1 },
  markLine: { position: 'absolute', left: -1, bottom: 14, width: 2, height: 16 },
  dot: { position: 'absolute', left: -2.5, top: 4, width: 5, height: 5, borderRadius: 2.5, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  // The plain ruler: ticks hang from a hairline in the middle of the 44 pt, the mark crosses it, the dot over it.
  tickPlain: { bottom: undefined, top: 22 },
  baseline: { position: 'absolute', left: 0, top: 22, height: StyleSheet.hairlineWidth },
  markLinePlain: { bottom: undefined, top: 13, height: 20 },
  dotPlain: { top: 5 },
  markLabel: { position: 'absolute', left: 8, top: 0, fontSize: 9, lineHeight: 12, letterSpacing: 0.7, width: 32 }
});
