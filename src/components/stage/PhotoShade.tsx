import { StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useStageColors } from './tokens';

/** The ground's colour as rgb numbers, for a shade that ends exactly in it. */
const GROUND = { show: '8,8,10', studio: '243,242,239' };

/**
 * The soft shade a photograph's caption stands on (no blur, no wash of colour): the stage's own ground fading in over
 * the photo's foot (`edge: 'bottom'`, dense at the bottom, so the photo runs into the ground with no seam) or under the
 * status bar (`'top'`, light). Black in the show, the cyclorama in the studio; `show` forces the show's black.
 */
export function PhotoShade({ edge = 'bottom', show, strength = 1, rgb: own, style }: {
  edge?: 'top' | 'bottom'; show?: boolean; strength?: number;
  /** The colour it ends in when that is not the ground (a sheet's fill), as «r,g,b». */
  rgb?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useStageColors();
  const rgb = own || ((show ?? c.show) ? GROUND.show : GROUND.studio);
  const a = (alpha: number) => `rgba(${rgb},${Math.min(1, alpha * strength).toFixed(3)})`;
  const colors = edge === 'bottom' ? [a(0), a(0.5), a(0.86), a(1)] as const : [a(0.55), a(0.22), a(0)] as const;
  const locations = edge === 'bottom' ? [0, 0.38, 0.72, 1] as const : [0, 0.55, 1] as const;
  return <LinearGradient pointerEvents="none" colors={colors} locations={locations} style={[{ position: 'absolute', left: 0, right: 0 }, style]} />;
}
