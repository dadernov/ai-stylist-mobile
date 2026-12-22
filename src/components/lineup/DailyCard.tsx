import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { StageButton } from '../stage/StageButton';
import { useStageColors } from '../stage/tokens';
import { font } from '../studio/studio';
import { Board } from './Board';
import { boardPieces } from './board';

export const DAILY_CARD_HEIGHT = 60;
const THUMB = { width: 46, height: 52 };

/**
 * The look of the day in a small window above the line-up: its board as a thumbnail (its first four pieces, 2 × 2), «Образ дня» and its name, a small
 * «Примерить» (on a phone of 360 pt and wider). The whole row opens its card. While the day's look is still chosen, the same row says so (nothing jumps).
 * With `miss`, no look fits well enough today: the row says why in one line and offers the closest fix («Добавь тёплую верхнюю одежду» → «Добавить»).
 */
export function DailyCard({ items, title, waiting, onOpen, onTryOn, miss }: {
  items: WardrobeItem[] | null; title: string; waiting?: boolean; onOpen: () => void; onTryOn: () => void;
  miss?: { label: string; line: string; actionLabel?: string; onAction: () => void };
}) {
  const t = useT();
  const c = useStageColors();
  const ready = Boolean(items?.length) && !waiting && !miss;
  // On a narrow phone the name needs the room: the row itself opens the card, whose «Примерить» is a tap away.
  const roomy = useWindowDimensions().width >= 360;
  if (miss) return (
    <View style={[styles.row, { borderColor: c.line, backgroundColor: c.surface }]}>
      <View accessible accessibilityLabel={`${miss.label}. ${miss.line}`} style={styles.open}>
        <View style={[styles.thumb, styles.emptyThumb, { backgroundColor: c.show ? c.raised : c.surface, borderColor: c.line }]}>
          <View style={[styles.dash, { backgroundColor: c.faint }]} />
        </View>
        <View style={styles.text}>
          <Text style={[font('regular'), styles.label, { color: c.soft }]} numberOfLines={1}>{miss.label}</Text>
          <Text style={[font('semibold'), styles.title, { color: c.ink }]} numberOfLines={2}>{miss.line}</Text>
        </View>
      </View>
      {miss.actionLabel ? <StageButton variant="secondary" size="sm" compact label={miss.actionLabel} onPress={miss.onAction} style={styles.try} /> : null}
    </View>
  );
  return (
    <View style={[styles.row, { borderColor: c.line, backgroundColor: c.surface }]}>
      <AppPressable haptics="selection" accessibilityRole="button" disabled={!ready} accessibilityLabel={ready ? `${t('Образ дня')}: ${title}` : t('Образ дня')}
        accessibilityHint={ready ? t('Открыть образ') : undefined} onPress={onOpen} style={styles.open}>
        <View style={[styles.thumb, { backgroundColor: c.show ? c.raised : c.surface, borderColor: c.line }]}>
          {ready ? <Board items={boardPieces(items!).slice(0, 4)} width={THUMB.width} height={THUMB.height} mini /> : null}
        </View>
        <View style={styles.text}>
          <Text style={[font('regular'), styles.label, { color: c.soft }]} numberOfLines={1}>{t('Образ дня')}</Text>
          <Text style={[font('semibold'), styles.title, { color: ready ? c.ink : c.soft }]} numberOfLines={1}>{ready ? title : t('Смотрим, что у тебя есть…')}</Text>
        </View>
        {ready ? <ChevronRight size={18} strokeWidth={1.6} color={c.soft} /> : null}
      </AppPressable>
      {ready && roomy ? <StageButton variant="secondary" size="sm" compact label={t('Примерить')} onPress={onTryOn} style={styles.try} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: DAILY_CARD_HEIGHT, flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 2, paddingLeft: 6, paddingRight: 8, gap: 8 },
  open: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  thumb: { width: THUMB.width + 2, height: THUMB.height + 2, borderRadius: 2, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  text: { flex: 1, minWidth: 0, gap: 1 },
  label: { fontSize: 13, lineHeight: 17, flexShrink: 1 },
  title: { fontSize: 15, lineHeight: 20, flexShrink: 1 },
  try: { flexShrink: 0 },
  emptyThumb: { alignItems: 'center', justifyContent: 'center' },
  dash: { width: 14, height: 1.5, borderRadius: 1 }
});
