import { Image, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import type { WardrobeItem } from '../../data/mock';
import { Tile } from './Tile';

export const STRIP_H = 64;
const GAP = 6;
const PAD = 6;
const MOST = 5;

/** The look's pieces in a short row of small tiles, no wider than `width`. */
export function PieceStrip({ items, width, style }: { items: WardrobeItem[]; width: number; style?: StyleProp<ViewStyle> }) {
  const cell = Math.floor(Math.min(STRIP_H, (width - GAP * (MOST - 1)) / MOST));
  return (
    <View pointerEvents="none" style={[styles.strip, style]}>
      {items.filter(item => item.imageUri).slice(0, MOST).map(item => (
        <Tile key={item.id} style={[styles.cell, { width: cell }]}>
          <Image source={{ uri: item.imageUri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: cell - PAD * 2, height: STRIP_H - PAD * 2 }} />
        </Tile>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { height: STRIP_H, flexDirection: 'row', gap: GAP },
  cell: { height: STRIP_H, alignItems: 'center', justifyContent: 'center' }
});
