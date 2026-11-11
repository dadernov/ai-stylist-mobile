import { memo } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Plus, Shirt, X } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePieceAspect } from '../studio/Garment';
import { fitBox } from '../studio/railMotion';
import { font, isCutout } from '../studio/studio';
import { StageColors, useStageColors } from '../stage/tokens';

/** A chosen garment's tile: a square of this side, the whole of it a 44 pt target. */
export const ROW_TILE = 60;
/** A tile is touched, not tabbed to: no focus ring round it on the web (it stays focusable for a keyboard). */
const NO_RING = Platform.OS === 'web' ? ({ outlineWidth: 0, outlineStyle: 'none' } as unknown as ViewStyle) : null;
/** The light a tile is lit with from above: graphite catching the light in the show, a white card in the studio. */
const tileLight = (c: StageColors) => (c.show ? ['#2A2A2E', '#141416'] as const : ['#FFFFFF', '#ECEBE7'] as const);

/** One chosen garment: a small lit tile with a clear ✕ in its corner; a tap anywhere on it takes the garment off. */
const Tile = memo(function Tile({ item, onRemove }: { item: WardrobeItem; onRemove: (item: WardrobeItem) => void }) {
  const t = useT();
  const c = useStageColors();
  const aspect = usePieceAspect(item);
  const cutout = isCutout(item.imageUri);
  const box = cutout ? fitBox(aspect, ROW_TILE - 14, ROW_TILE - 14) : fitBox(aspect, ROW_TILE - 20, ROW_TILE - 20);
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Убрать {name}', { name: item.name })}
      onPress={() => onRemove(item)} style={[styles.tile, NO_RING, { borderColor: c.line }]}>
      <LinearGradient colors={tileLight(c)} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={styles.picture} pointerEvents="none">
        {item.imageUri ? (cutout
          ? <Image source={{ uri: item.imageUri }} resizeMode="contain" fadeDuration={0} style={{ width: box.width, height: box.height }} />
          : <View style={[styles.print, { width: box.width + 4, height: box.height + 4 }]}>
              <Image source={{ uri: item.imageUri }} resizeMode="contain" fadeDuration={0} style={{ width: box.width, height: box.height }} />
            </View>)
          : <Shirt size={22} strokeWidth={1.3} color={c.soft} />}
      </View>
      <View pointerEvents="none" style={[styles.off, { backgroundColor: c.primaryFill }]}>
        <X size={11} strokeWidth={2.2} color={c.primaryInk} />
      </View>
    </AppPressable>
  );
});

/**
 * The chosen garments under the photo: a row of small lit tiles, each with its ✕, and «＋ Добавить» at the end, which
 * opens the picker. Longer than the screen, it scrolls sideways.
 */
export function GarmentRow({ items, onRemove, onAdd }: { items: WardrobeItem[]; onRemove: (item: WardrobeItem) => void; onAdd: () => void }) {
  const t = useT();
  const c = useStageColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroller} contentContainerStyle={styles.row}>
      {items.map(item => <Tile key={item.id} item={item} onRemove={onRemove} />)}
      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Добавить вещи')} onPress={onAdd}
        style={[styles.add, NO_RING, { borderColor: c.edge }]}>
        <Plus size={18} strokeWidth={1.6} color={c.ink} />
        <Text style={[font('medium'), styles.addLabel, { color: c.ink }]} numberOfLines={1}>{t('Добавить')}</Text>
      </AppPressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroller: { flexGrow: 0 },
  row: { gap: 8, alignItems: 'center' },
  tile: { width: ROW_TILE, height: ROW_TILE, borderRadius: 2, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  picture: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  print: { backgroundColor: '#F2F0EB', padding: 2, borderRadius: 1 },
  // The ✕: a small solid square in the corner, the primary's colours, so it reads on any garment.
  off: { position: 'absolute', right: 3, top: 3, width: 18, height: 18, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  add: { minWidth: 76, height: ROW_TILE, borderRadius: 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 8 },
  addLabel: { fontSize: 12, lineHeight: 15 }
});
