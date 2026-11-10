import { Image, StyleSheet, View } from 'react-native';

// 256×256 seamless noise, near-black with the noise in its alpha: drawn over a paper it only darkens it, as a multiply would.
const GRAIN = require('../../../assets/redesign/grain.png');

/** The fine grain of a paper: one tiling image over the whole surface (never one per tile). */
export function Grain({ opacity = 1 }: { opacity?: number }) {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { opacity }]}>
      {/* A bundled image is sized to its own 256 × 256 unless told otherwise: the explicit size makes it tile the whole paper. */}
      <Image source={GRAIN} resizeMode="repeat" style={styles.tile} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }
});
