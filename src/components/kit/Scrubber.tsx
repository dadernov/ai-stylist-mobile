import { memo, useMemo, useRef } from 'react';
import { Animated, PanResponder, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { scaleX } from './numbers';
import { usePalette } from './palette';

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
  style?: StyleProp<ViewStyle>;
};

/**
 * The wardrobe's ruler: thin ticks, taller where a section starts, and the current garment's mark. Tap or drag along it
 * to go to a garment (44 pt high, the nearest reachable one); with `position` the mark glides with a swipe on the native
 * side. Adjustable for VoiceOver.
 */
export const Scrubber = memo(function Scrubber({ count, current, stops, position, marks, onSeek, onSeekEnd, interactive = true, width, accessibilityLabel, accessibilityValueText, style }: ScrubberProps) {
  const c = usePalette();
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
          return <View key={i} style={[styles.tick, { left: scaleX(i, count, width), height: section ? 14 : 7, backgroundColor: reachable.has(i) ? c.faint : c.line }]} />;
        })}
        <Animated.View style={[styles.mark, { backgroundColor: c.accent, transform: [{ translateX: markX ?? currentX }] }]} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  // Ticks stand on one line in the 44 pt; the mark is taller than any of them.
  tick: { position: 'absolute', bottom: 14, width: 1, borderRadius: 1 },
  mark: { position: 'absolute', left: -1.5, bottom: 14, width: 3, height: 24, borderRadius: 2 }
});
