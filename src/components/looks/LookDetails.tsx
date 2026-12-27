import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertCircle, ChevronRight } from 'lucide-react-native';
import { useT } from '../../constants/i18n';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { usePalette } from '../kit/palette';
import { font } from '../kit/text';
import { Tile } from '../kit/Tile';
import { GarmentImage } from '../studio/Garment';
import { SupportLink } from '../beta/SupportLink';

/** A piece of a frame's look: the garment if it is still in the wardrobe, else only its name. */
export type LookPiece = { id: string; name: string; item?: WardrobeItem };

/**
 * What a frame holds, in its sheet: the facts, the pieces (one opens in the wardrobe where that is offered),
 * the try-on's warnings, errors said in words with the alert mark, the makeup and hair advice, and any actions given.
 */
export function LookDetails({ facts, pieces, onOpenItem, warnings, error, beauty, children }: {
  facts: string; pieces: LookPiece[]; onOpenItem?: (id: string) => void; warnings?: string[]; error?: string | null;
  beauty?: { makeup?: string; hair?: string } | null; children?: ReactNode;
}) {
  const t = useT();
  const c = usePalette();
  return <>
    {facts ? <Text style={[font('regular'), styles.facts, { color: c.soft }]}>{facts}</Text> : null}
    {error ? <View style={styles.said}><AlertCircle size={15} strokeWidth={1.75} color={c.accent} /><Text accessibilityRole="alert" style={[font('regular'), styles.text, { color: c.ink }]}>{error}</Text></View> : null}
    {error ? <SupportLink error={error} screen="favorites" /> : null}
    {children}
    {pieces.length ? <View>
      <Text accessibilityRole="header" style={[font('semibold'), styles.heading, { color: c.ink }]}>{t('Вещи в образе')}</Text>
      {pieces.map((piece, n) => {
        const opens = Boolean(piece.item && onOpenItem);
        return (
          <AppPressable key={piece.id} disabled={!opens} accessibilityRole={opens ? 'button' : undefined} accessibilityLabel={opens ? t('Открыть вещь: {name}', { name: piece.name }) : undefined}
            onPress={() => onOpenItem?.(piece.id)} style={[styles.piece, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
            <Tile style={styles.tile}><GarmentImage item={piece.item} print style={styles.tileImage} /></Tile>
            <View style={styles.pieceText}>
              <Text style={[font('medium'), styles.name, { color: c.ink }]}>{piece.name}</Text>
              <Text style={[font('regular'), styles.muted, { color: c.soft }]}>{piece.item ? t(piece.item.category) : t('Удалена из гардероба')}</Text>
            </View>
            {opens ? <ChevronRight size={18} strokeWidth={1.75} color={c.soft} /> : null}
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
  facts: { fontSize: 15, lineHeight: 22 },
  heading: { fontSize: 16, lineHeight: 21, marginBottom: 2 },
  said: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  text: { flexShrink: 1, fontSize: 15, lineHeight: 22 },
  block: { gap: 10 },
  advice: { gap: 4 },
  piece: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  tile: { width: 52, height: 64 },
  tileImage: { position: 'absolute', left: 5, top: 6, width: 42, height: 52 },
  pieceText: { flex: 1, gap: 2 },
  name: { fontSize: 15, lineHeight: 20 },
  muted: { fontSize: 13, lineHeight: 18 }
});
