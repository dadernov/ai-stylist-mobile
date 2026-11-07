import type { ScrollViewInstance } from 'react-native';
import { StyleSheet, View } from 'react-native';
import { useRef, useState } from 'react';
import { FittingRoom } from '../components/FittingRoom';
import { FormScrollView } from '../components/ui/FormScrollView';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { SPACING } from '../constants/theme';
import { Pill } from '../components/studio/Glass';
import { useT } from '../constants/i18n';
import { WardrobeItem } from '../data/mock';
import { PersonStanding } from 'lucide-react-native';

// The floating «К примерке» and the air around it.
const FLOATING_CTA_ROOM = 50 + 12 + 8;

type Props = {
  items: WardrobeItem[];
  modelUri?: string;
  onProfile: () => void;
  onModelChange?: (uri: string) => void;
  onWardrobe: () => void;
  initialItemId?: string;
  initialItemIds?: string[];
  /** @deprecated The journal of try-ons lives in «Образы» now (FavoritesScreen): kept so older callers compile, unused. */
  initialTab?: 'fitting' | 'history';
  /** @deprecated As `initialTab`: the garment filter goes to FavoritesScreen's `historyItemId`. */
  initialHistoryItemId?: string;
  /** @deprecated Opened garments from the journal, which is no longer here. */
  onOpenItem?: (id: string) => void;
  /** «Все» beside «Недавние примерки»: every try-on, in «Образы», filtered by a garment when one is given. */
  onOpenHistory?: (itemId?: string) => void;
};

/** The «Примерка» tab: the photo, picking garments for it, and the last try-ons. Every try-on is kept in «Образы». */
export function FittingScreen({ items, modelUri, onProfile, onModelChange, onWardrobe, initialItemId, initialItemIds, onOpenHistory }: Props) {
  const t = useT();
  const scroll = useRef<ScrollViewInstance>(null);
  // "Try on" for the garments picked in the fitting room, pinned above the tab bar.
  const [fittingCta, setFittingCta] = useState<{ count: number; open: () => void } | null>(null);
  // The list's own height, measured: a result, its thumbnails and its buttons fit it whole.
  const [viewport, setViewport] = useState(0);

  return (
    <View style={styles.container}>
      <View style={styles.pageHeader}>
        <ScreenHeader title={t('Примерка')} />
      </View>
      <FormScrollView ref={scroll} onLayout={event => setViewport(event.nativeEvent.layout.height)}
        contentContainerStyle={[styles.pageContent, fittingCta ? { paddingBottom: 96 } : null]}>
        <FittingRoom viewport={viewport ? viewport - (fittingCta ? FLOATING_CTA_ROOM : 0) : undefined} items={items} modelUri={modelUri}
          initialItemId={initialItemId} initialItemIds={initialItemIds} onProfile={onProfile} onModelChange={onModelChange} onWardrobe={onWardrobe}
          onOpenHistory={onOpenHistory ? () => onOpenHistory() : undefined}
          onShowStage={() => scroll.current?.scrollTo({ y: 0, animated: true })}
          onSelectionCta={setFittingCta} />
      </FormScrollView>
      {fittingCta ? (
        <View style={styles.floatingCta} pointerEvents="box-none">
          <Pill variant="primary" title={t('Примерить ({count})', { count: fittingCta.count })} icon={PersonStanding} onPress={fittingCta.open} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Transparent: the studio backdrop shows through.
  container: { flex: 1 },
  floatingCta: { position: 'absolute', left: SPACING.lg, right: SPACING.lg, bottom: SPACING.md },
  pageContent: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: SPACING.xl },
  pageHeader: { width: '100%', maxWidth: 760, alignSelf: 'center' },
});
