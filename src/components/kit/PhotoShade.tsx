import { StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha, usePalette } from './palette';

/**
 * The shade a photograph's caption stands on: the page's own colour rising over the photo's foot, so the picture runs
 * into the page with no seam (`edge: 'bottom'`), or lightly under the status bar (`'top'`).
 */
export function PhotoShade({ edge = 'bottom', tone, strength = 1, color, style }: {
  edge?: 'top' | 'bottom'; tone?: 'dark' | 'light'; strength?: number;
  /** The colour it ends in when that is not the page (a sheet's surface), as a hex. */
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = usePalette(tone);
  const a = (level: number) => alpha(color || c.ground, Math.min(1, level * strength));
  const colors = edge === 'bottom' ? [a(0), a(0.5), a(0.86), a(1)] as const : [a(0.6), a(0.24), a(0)] as const;
  const locations = edge === 'bottom' ? [0, 0.38, 0.72, 1] as const : [0, 0.55, 1] as const;
  return <LinearGradient pointerEvents="none" colors={colors} locations={locations} style={[{ position: 'absolute', left: 0, right: 0 }, style]} />;
}
