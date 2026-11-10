import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ROOM } from '../../constants/theme';

export type ArchProps = {
  /** The outer size of the frame, brass edge included. Height ≥ width: the top is a semicircle of the width. */
  width: number;
  height: number;
  /** The brass edge's thickness (0: none). */
  edge?: number;
  /** A faint diagonal sheen and a darker rim over the child, as on glass. On by default. */
  glass?: boolean;
  /** Whatever shows in the mirror: a photo (cover-fit, give it width and height), a try-on, the curtain. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * The arched mirror: a tall rectangle with a semicircular top, framed in brass, its child clipped to the arch.
 * Only things that show *you* sit in an arch (your photo, a try-on result). The clip is a View with the top corners
 * rounded by half its width and overflow hidden, which iOS and Android both clip to.
 */
export function Arch({ width, height, edge = 3, glass = true, children, style }: ArchProps) {
  const inner = { width: width - edge * 2, height: height - edge * 2 };
  const outerRadius = width / 2;
  const innerRadius = inner.width / 2;
  return (
    <View style={[{ width, height }, style]}>
      {/* The brass frame: a lighter top edge and a deeper foot, as lit from above. */}
      {edge > 0 ? (
        <LinearGradient colors={['#D9B676', ROOM.brass, ROOM.brassDeep]} locations={[0, 0.45, 1]}
          style={[StyleSheet.absoluteFill, { borderTopLeftRadius: outerRadius, borderTopRightRadius: outerRadius, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 }]} />
      ) : null}
      <View style={{ position: 'absolute', left: edge, top: edge, width: inner.width, height: inner.height, overflow: 'hidden',
        borderTopLeftRadius: innerRadius, borderTopRightRadius: innerRadius, borderBottomLeftRadius: 1, borderBottomRightRadius: 1, backgroundColor: '#2A2421' }}>
        {children}
        {glass ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0)']} locations={[0.25, 0.42, 0.6]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, { borderTopLeftRadius: innerRadius, borderTopRightRadius: innerRadius, borderWidth: 2, borderColor: 'rgba(0,0,0,0.14)' }]} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
