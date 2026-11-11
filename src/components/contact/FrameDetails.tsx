import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useT } from '../../constants/i18n';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { useStageColors } from '../stage/tokens';
import { GarmentImage } from '../studio/Garment';
import { font } from '../studio/studio';

/** A piece of a frame's look: the garment if it is still in the wardrobe, else only its name. */
export type FramePiece = { id: string; name: string; item?: WardrobeItem };

/**
 * What a frame holds, in its sheet: a mono note of facts, the pieces (one opens in the wardrobe where that is offered),
 * the try-on's warnings, errors said in words with the red dot, the makeup and hair advice, and any actions given.
 */
export function FrameDetails({ facts, pieces, onOpenItem, warnings, error, beauty, children }: {
  facts: string; pieces: FramePiece[]; onOpenItem?: (id: string) => void; warnings?: string[]; error?: string | null;
  beauty?: { makeup?: string; hair?: string } | null; children?: ReactNode;
}) {
  const t = useT();
  const c = useStageColors();
  return <>
    {facts ? <Text style={[font('regular'), styles.facts, { color: c.soft }]}>{facts}</Text> : null}
    {error ? <View style={styles.said}><View style={[styles.dot, { backgroundColor: c.tally }]} /><Text accessibilityRole="alert" style={[font('regular'), styles.text, { color: c.ink }]}>{error}</Text></View> : null}
    {children}
    {pieces.length ? <View>
      <Text accessibilityRole="header" style={[font('semibold'), styles.heading, { color: c.ink }]}>{t('Вещи в образе')}</Text>
      {pieces.map((piece, n) => {
        const opens = Boolean(piece.item && onOpenItem);
        return (
          <AppPressable key={piece.id} disabled={!opens} accessibilityRole={opens ? 'button' : undefined} accessibilityLabel={opens ? t('Открыть вещь: {name}', { name: piece.name }) : undefined}
            onPress={() => onOpenItem?.(piece.id)} style={[styles.piece, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
            <View style={[styles.tile, { backgroundColor: c.raised }]}>
              <GarmentImage item={piece.item} print printRadius={1} style={styles.tileImage} />
            </View>
            <View style={styles.pieceText}>
              <Text style={[font('medium'), styles.name, { color: c.ink }]}>{piece.name}</Text>
              <Text style={[font('regular'), styles.muted, { color: c.soft }]}>{piece.item ? t(piece.item.category) : t('Удалена из гардероба')}</Text>
            </View>
            {opens ? <ChevronRight size={18} strokeWidth={1.6} color={c.soft} /> : null}
          </AppPressable>
        );
      })}
    </View> : null}
    {warnings?.length ? <View style={styles.block}>{warnings.map(warning => (
      <View key={warning} style={styles.said}><View style={[styles.dot, { backgroundColor: c.faint }]} /><Text style={[font('regular'), styles.text, { color: c.ink }]}>{warning}</Text></View>
    ))}</View> : null}
    {beauty && (beauty.makeup || beauty.hair) ? <View style={styles.block}>
      {beauty.makeup ? <View style={styles.advice}><Text accessibilityRole="header" style={[font('semibold'), styles.heading, { color: c.ink }]}>{t('Макияж')}</Text><Text style={[font('regular'), styles.text, { color: c.ink }]}>{t(beauty.makeup)}</Text></View> : null}
      {beauty.hair ? <View style={styles.advice}><Text accessibilityRole="header" style={[font('semibold'), styles.heading, { color: c.ink }]}>{t('Укладка')}</Text><Text style={[font('regular'), styles.text, { color: c.ink }]}>{t(beauty.hair)}</Text></View> : null}
    </View> : null}
  </>;
}

const styles = StyleSheet.create({
  facts: { fontSize: 14, lineHeight: 20 },
  heading: { fontSize: 16, lineHeight: 21, marginBottom: 2 },
  said: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  text: { flexShrink: 1, fontSize: 15, lineHeight: 22 },
  block: { gap: 10 },
  advice: { gap: 4 },
  piece: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  tile: { width: 52, height: 64, borderRadius: 2, overflow: 'hidden' },
  tileImage: { position: 'absolute', left: 5, top: 6, width: 42, height: 52 },
  pieceText: { flex: 1, gap: 2 },
  name: { fontSize: 15, lineHeight: 20 },
  muted: { fontSize: 13, lineHeight: 18 }
});
