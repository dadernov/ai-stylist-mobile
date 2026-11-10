import { StyleSheet, View } from 'react-native';
import { FittingRoom } from '../components/FittingRoom';
import { WardrobeItem } from '../data/mock';

type Props = {
  items: WardrobeItem[];
  modelUri?: string;
  onProfile: () => void;
  onModelChange?: (uri: string) => void;
  onWardrobe: () => void;
  initialItemId?: string;
  initialItemIds?: string[];
  /** «Все примерки» in «Недавние примерки»: every try-on, in «Образы», filtered by a garment when one is given. */
  onOpenHistory?: (itemId?: string) => void;
};

/**
 * The «Примерка» tab: the runway. One screen, no scroll: the photo on the stage, the chosen garments down its edge, the bar
 * that sends them out as the next exit; a try-on takes the stage while it runs and when it lands. Every try-on is kept in
 * «Образы».
 */
export function FittingScreen({ items, modelUri, onProfile, onModelChange, onWardrobe, initialItemId, initialItemIds, onOpenHistory }: Props) {
  return (
    <View style={styles.container}>
      <FittingRoom items={items} modelUri={modelUri} initialItemId={initialItemId} initialItemIds={initialItemIds} onProfile={onProfile}
        onModelChange={onModelChange} onWardrobe={onWardrobe} onOpenHistory={onOpenHistory ? () => onOpenHistory() : undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Transparent: the stage's backdrop shows through.
  container: { flex: 1, paddingBottom: 6 }
});
