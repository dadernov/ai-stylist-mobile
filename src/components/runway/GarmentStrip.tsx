import { memo } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Plus, Shirt, X } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePieceAspect } from '../studio/Garment';
import { fitBox } from '../studio/railMotion';
import { isCutout, mono } from '../studio/studio';
import { StageColors, useStageColors } from '../stage/tokens';

export const STRIP_TILE = { width: 60, height: 72 };
const ADD_HEIGHT = 48;
const GAP = 8;
/** A tile is touched, not tabbed to: no focus ring round it on the web (it stays focusable for a keyboard). */
const NO_RING = Platform.OS === 'web' ? ({ outlineWidth: 0, outlineStyle: 'none' } as unknown as ViewStyle) : null;

/** The light a tile is lit with from above: graphite catching the key light in the show, a white card in the studio. */
const tileLight = (c: StageColors) => (c.show ? ['#2A2A2E', '#141416', '#0E0E10'] as const : ['#FFFFFF', '#F7F6F3', '#ECEBE7'] as const);

/** One chosen garment: a small lit tile, its collection number in mono, a ✕ in its corner; the whole tile takes it off. */
const Tile = memo(function Tile({ item, number, onRemove }: { item: WardrobeItem; number: string; onRemove: (item: WardrobeItem) => void }) {
  const t = useT();
  const c = useStageColors();
  const aspect = usePieceAspect(item);
  const cutout = isCutout(item.imageUri);
  const box = cutout ? fitBox(aspect, 46, 54) : fitBox(aspect, 40, 50);
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Убрать {name}', { name: item.name })}
      onPress={() => onRemove(item)} style={[styles.tile, NO_RING, { borderColor: c.show ? 'rgba(242,240,235,0.08)' : c.line }]}>
      <LinearGradient colors={tileLight(c)} locations={[0, 0.62, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={styles.picture} pointerEvents="none">
        {item.imageUri ? (cutout
          ? <Image source={{ uri: item.imageUri }} resizeMode="contain" fadeDuration={0} style={{ width: box.width, height: box.height }} />
          : <View style={[styles.print, { width: box.width + 4, height: box.height + 4 }]}>
              <Image source={{ uri: item.imageUri }} resizeMode="contain" fadeDuration={0} style={{ width: box.width, height: box.height }} />
            </View>)
          : <Shirt size={22} strokeWidth={1.3} color={c.soft} />}
      </View>
      <Text style={[mono(500), styles.number, { color: c.soft }]} allowFontScaling={false}>{number}</Text>
      <View style={styles.off} pointerEvents="none"><X size={10} strokeWidth={1.8} color={c.soft} /></View>
    </AppPressable>
  );
});

/**
 * The chosen garments down the right edge of the runway: small lit tiles with their collection numbers, then the ＋ slot
 * that opens the line-up. Taller than its room, it scrolls. Every target is at least 44 pt.
 */
export function GarmentStrip({ items, numberOf, onRemove, onAdd, maxHeight }: {
  items: WardrobeItem[]; numberOf: (item: WardrobeItem) => string; onRemove: (item: WardrobeItem) => void; onAdd: () => void; maxHeight: number;
}) {
  const t = useT();
  const c = useStageColors();
  const content = items.length * (STRIP_TILE.height + GAP) + ADD_HEIGHT;
  return (
    <ScrollView style={{ maxHeight: Math.max(ADD_HEIGHT, maxHeight), flexGrow: 0 }} scrollEnabled={content > maxHeight}
      showsVerticalScrollIndicator={false} contentContainerStyle={styles.column}>
      {items.map(item => <Tile key={item.id} item={item} number={numberOf(item)} onRemove={onRemove} />)}
      <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Выбрать вещи')} onPress={onAdd}
        style={[styles.add, NO_RING, { borderColor: c.edge, backgroundColor: c.show ? 'rgba(8,8,10,0.55)' : 'rgba(243,242,239,0.7)' }]}>
        <Plus size={20} strokeWidth={1.4} color={c.ink} />
      </AppPressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  column: { gap: GAP, alignItems: 'flex-end' },
  tile: { width: STRIP_TILE.width, height: STRIP_TILE.height, borderRadius: 2, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  picture: { position: 'absolute', left: 0, right: 0, top: 10, bottom: 4, alignItems: 'center', justifyContent: 'center' },
  print: { backgroundColor: '#F2F0EB', padding: 2, borderRadius: 1 },
  number: { position: 'absolute', left: 5, top: 4, fontSize: 8, lineHeight: 10, letterSpacing: 0.8 },
  off: { position: 'absolute', right: 4, top: 4 },
  add: { width: STRIP_TILE.width, height: ADD_HEIGHT, borderRadius: 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }
});
