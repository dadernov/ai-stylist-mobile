import { memo } from 'react';
import { Image, ImageSourcePropType, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { AppPressable } from '../AppPressable';
import { fitBox } from '../studio/railMotion';
import { mono } from '../studio/studio';
import { useStageColors } from './tokens';

/** Film base and its edge print: the same in both lights (a contact sheet is film). */
const FILM = '#111113';
const HOLE = '#050506';
const EDGE_INK = '#6A6864';

export type FilmFrameProps = {
  uri?: string | null;
  source?: ImageSourcePropType;
  /** The photo's width ÷ height: it is fitted whole into the frame (never cropped). */
  aspect?: number | null;
  /** The frame's width; the photo window is width − 8 wide and `photoHeight` high. */
  width: number;
  photoHeight: number;
  /** The frame number printed on the film's edge: «▸15 … 15A». */
  number: number | string;
  /** The film stock printed on the top edge («TRYLOOK 400»); none by default. */
  edge?: string;
  /** The frame chosen: a red 1 px line around the photo (the tally colour, as light). */
  selected?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** The height of a FilmFrame with this photo height: sprocket rows and the edge print above and below. */
export const filmFrameHeight = (photoHeight: number) => photoHeight + 40;

/**
 * One frame of a contact sheet: the photo on film base, sprocket holes along both edges, the frame number on the edge
 * («▸15  15A»), the selected frame outlined in red. Lay several side by side for a strip. Tappable when `onPress`.
 */
export const FilmFrame = memo(function FilmFrame({ uri, source, aspect, width, photoHeight, number, edge, selected, onPress, accessibilityLabel, style }: FilmFrameProps) {
  const c = useStageColors();
  const picture = uri ? { uri } : source;
  const box = fitBox(aspect, width - 8, photoHeight);
  const n = typeof number === 'number' ? String(number).padStart(2, '0') : number;
  const body = (
    <View style={[{ width, height: filmFrameHeight(photoHeight), backgroundColor: FILM }, style]}>
      <Holes width={width} top />
      <Holes width={width} />
      {edge ? <Text style={[mono(500), styles.edge, { top: 10 }]} numberOfLines={1}>{edge}</Text> : null}
      <View style={[styles.window, { top: 20, left: 4, width: width - 8, height: photoHeight }]}>
        {picture ? <Image source={picture} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: box.width, height: box.height }} /> : null}
      </View>
      {selected ? <View pointerEvents="none" style={[styles.selected, { top: 19, left: 3, width: width - 6, height: photoHeight + 2, borderColor: c.tally }]} /> : null}
      <Text style={[mono(500), styles.edge, { bottom: 9, left: 4 }]} numberOfLines={1}>{`▸${n}`}</Text>
      <Text style={[mono(500), styles.edge, { bottom: 9, right: 4, textAlign: 'right' }]} numberOfLines={1}>{`${n}A`}</Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ selected: Boolean(selected) }} onPress={onPress}>
      {body}
    </AppPressable>
  );
});

/** A row of sprocket holes along one edge of the film. */
function Holes({ width, top }: { width: number; top?: boolean }) {
  const count = Math.max(1, Math.floor(width / 11));
  return (
    <View style={[styles.holes, top ? { top: 2 } : { bottom: 2 }]}>
      {Array.from({ length: count }, (_, i) => <View key={i} style={[styles.hole, { left: 3 + i * 11 }]} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  window: { position: 'absolute', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#0B0B0C' },
  selected: { position: 'absolute', borderWidth: 1 },
  edge: { position: 'absolute', left: 6, fontSize: 7, lineHeight: 9, letterSpacing: 0.9, color: EDGE_INK },
  holes: { position: 'absolute', left: 0, right: 0, height: 6 },
  hole: { position: 'absolute', top: 0, width: 6, height: 6, borderRadius: 1, backgroundColor: HOLE }
});
