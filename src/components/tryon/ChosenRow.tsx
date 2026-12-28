import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Shirt } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { RADIUS } from '../../constants/theme';
import { AppPressable } from '../AppPressable';
import { Button } from '../kit/Button';
import { Tile } from '../kit/Tile';
import { font } from '../kit/text';
import { usePalette } from '../kit/palette';

const SIDE = 44;

/**
 * What is chosen for the try-on, over the bar's button: small tiles in the order they were tapped, one tap takes a garment
 * out; at the right what the app can do for the choice. On a short phone (`thumbs` off) the bar's
 * one line (`note`) stands in their place: the grid needs the room.
 */
export function ChosenRow({ items, thumbs, note, onRemove, action }: {
  items: WardrobeItem[]; thumbs: boolean; note?: string; onRemove: (item: WardrobeItem) => void; action?: { label: string; onPress: () => void };
}) {
  const t = useT();
  const c = usePalette();
  return (
    <View style={[styles.row, thumbs && styles.rowTall]}>
      {thumbs ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.tiles}>
          {items.map(item => (
            <AppPressable key={item.id} haptics="selection" accessibilityRole="button" accessibilityLabel={t('Убрать из примерки: {name}', { name: item.name })} onPress={() => onRemove(item)}>
              <Tile radius={RADIUS.tile} style={styles.tile}>
                {item.imageUri ? <Image source={{ uri: item.imageUri }} resizeMode="contain" fadeDuration={0} style={styles.picture} /> : <Shirt size={18} strokeWidth={1.4} color={c.soft} />}
              </Tile>
            </AppPressable>
          ))}
        </ScrollView>
      ) : <Text style={[font('regular'), styles.note, { color: c.soft }]} numberOfLines={2}>{note}</Text>}
      {action ? <Button variant="link" label={action.label} onPress={action.onPress} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  rowTall: { minHeight: SIDE, marginBottom: 8 },
  note: { flex: 1, fontSize: 13, lineHeight: 18 },
  scroll: { flex: 1 },
  tiles: { gap: 6 },
  tile: { width: SIDE, height: SIDE, alignItems: 'center', justifyContent: 'center' },
  picture: { width: 36, height: 36 }
});
