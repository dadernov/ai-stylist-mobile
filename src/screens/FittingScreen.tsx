import { StyleSheet, View } from 'react-native';
import { FittingRoom } from '../components/FittingRoom';
import { WardrobeItem } from '../data/mock';
import { OnSupport } from '../components/tryon/support';
import { Gender } from '../types/profile';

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
  /** «Написать в поддержку» in the try-on's error states (beta-app wires it in App.tsx). */
  onSupport?: OnSupport;
  gender?: Gender;
};

/**
 * The «Примерка» tab: the stage. One screen, no scroll: the photo on the stage, the chosen garments down its edge, the bar
 * that sends them out as the next exit; a try-on takes the stage while it runs and when it lands. Every try-on is kept in
 * «Образы».
 */
export function FittingScreen({ items, modelUri, onProfile, onModelChange, onWardrobe, initialItemId, initialItemIds, onOpenHistory, onSupport, gender }: Props) {
  return (
    <View style={styles.container}>
      <FittingRoom items={items} modelUri={modelUri} initialItemId={initialItemId} initialItemIds={initialItemIds} onProfile={onProfile}
        onModelChange={onModelChange} onWardrobe={onWardrobe} onOpenHistory={onOpenHistory ? () => onOpenHistory() : undefined} onSupport={onSupport} gender={gender} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Transparent: the stage's backdrop shows through.
  container: { flex: 1, paddingBottom: 6 }
});
