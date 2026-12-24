import { useEffect, useRef } from 'react';
import { Animated, DimensionValue, Easing, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { RADIUS } from '../../constants/theme';
import { NATIVE, useReducedMotion } from './motion';
import { usePalette } from './palette';

/** A loading place in the shape of what is coming: it breathes, and stands still under reduced motion. */
export function Skeleton({ width = '100%', height, radius = RADIUS.tile, style }: { width?: DimensionValue; height: DimensionValue; radius?: number; style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
  const reduced = useReducedMotion();
  const level = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) { level.setValue(1); return; }
    const step = (toValue: number) => Animated.timing(level, { toValue, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE });
    const run = Animated.loop(Animated.sequence([step(0.45), step(1)]));
    run.start();
    return () => run.stop();
  }, [reduced, level]);
  return <Animated.View style={[{ width, height, borderRadius: radius, borderCurve: 'continuous', backgroundColor: c.raised, opacity: level }, style]} />;
}

/** A screen on its way: the title's bar, a large card and a row of tiles, where they will be. */
export function ScreenSkeleton({ label }: { label: string }) {
  return (
    <View style={styles.screen} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <Skeleton width={148} height={30} radius={RADIUS.mark} />
      <Skeleton height={0} radius={RADIUS.card} style={styles.card} />
      <View style={styles.row}>{[0, 1, 2].map(n => <View key={n} style={styles.cell}><Skeleton height={104} /></View>)}</View>
    </View>
  );
}

/** Two columns of pictures on their way, a name's bar under each. */
export function GridSkeleton({ label }: { label: string }) {
  return (
    <View style={styles.row} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      {[0, 1].map(n => <View key={n} style={[styles.cell, styles.column]}>{[0, 1].map(m => <View key={m} style={styles.item}>
        <Skeleton height={210} radius={RADIUS.control} /><Skeleton width="70%" height={14} radius={RADIUS.mark} /></View>)}</View>)}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: 20, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24 },
  card: { flexGrow: 1 },
  row: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1 },
  column: { gap: 20 },
  item: { gap: 10 }
});
