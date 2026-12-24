import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { RADIUS } from '../../constants/theme';
import { usePalette } from './palette';

/** The place a garment's picture lies on: a softly lit card, the same everywhere clothes are shown in a grid. */
export function Tile({ children, radius = RADIUS.tile, tone, style }: { children?: ReactNode; radius?: number; tone?: 'dark' | 'light'; style?: StyleProp<ViewStyle> }) {
  const c = usePalette(tone);
  return (
    <View style={[styles.tile, { borderRadius: radius }, style]}>
      <LinearGradient pointerEvents="none" colors={c.tile} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ tile: { overflow: 'hidden', borderCurve: 'continuous' } });
