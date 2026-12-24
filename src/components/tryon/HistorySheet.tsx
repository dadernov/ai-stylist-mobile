import { memo } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, ChevronRight, RefreshCw } from 'lucide-react-native';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { RADIUS } from '../../constants/theme';
import { fitBox } from '../studio/railMotion';
import { font } from '../kit/text';
import { Button } from '../kit/Button';
import { Sheet } from '../kit/Sheet';
import { usePalette } from '../kit/palette';
import { useImageAspect } from '../studio/useImageAspect';
import { SheetFlatList } from '../ui/FormScrollView';

const THUMB = { width: 52, height: 64 };

export type HistoryRow = {
  id: string;
  title: string;
  /** The plain line under it: its date, and what it is doing when it is not done. */
  note: string;
  state: 'running' | 'done' | 'failed';
  pictureUri?: string;
  /** In the stage now. */
  current: boolean;
};

/** One try-on of the journal: its picture (or what it is doing), its name and a plain line. */
const HistoryRowView = memo(function HistoryRowView({ row, onPick }: { row: HistoryRow; onPick: (id: string) => void }) {
  const t = useT();
  const c = usePalette();
  const aspect = useImageAspect(row.pictureUri);
  const box = fitBox(aspect || 3 / 4, THUMB.width, THUMB.height);
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Открыть примерку: {name}', { name: row.title })}
      accessibilityState={{ selected: row.current }} onPress={() => onPick(row.id)} style={[styles.row, { borderBottomColor: c.line }]}>
      <View style={[styles.thumb, { backgroundColor: c.raised }]}>
        {row.pictureUri ? (
          <Image source={{ uri: row.pictureUri }} resizeMode="contain" fadeDuration={0} style={{ width: box.width, height: box.height }} />
        ) : row.state === 'running' ? <ActivityIndicator size="small" color={c.soft} />
          : <RefreshCw size={18} strokeWidth={1.5} color={c.soft} />}
        {row.current ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frame, { borderColor: c.ink }]} /> : null}
      </View>
      <View style={styles.text}>
        <Text style={[font('medium'), styles.name, { color: c.ink }]} numberOfLines={2}>{row.title}</Text>
        <View style={styles.noteRow}>
          {row.state === 'failed' ? <AlertCircle size={15} strokeWidth={1.75} color={c.accent} /> : null}
          <Text style={[font('regular'), styles.note, { color: c.soft }]} numberOfLines={2}>{row.note}</Text>
        </View>
      </View>
    </AppPressable>
  );
});

/**
 * «История» = «Недавние примерки»: the last try-ons, newest first, a picture, a name and a plain line each; a tap brings
 * one up. «Все примерки» goes to the whole journal in «Образы».
 */
export function HistorySheet({ visible, title, rows, more = 0, onPick, onClose, onAll }: {
  visible: boolean; title: string; rows: HistoryRow[];
  /** How many older try-ons the sheet does not list: its last row then leads to all of them. */
  more?: number;
  onPick: (id: string) => void; onClose: () => void; onAll?: () => void;
}) {
  const t = useT();
  const c = usePalette();
  return (
    <Sheet visible={visible} title={title} onClose={onClose} height="80%" scroll={false}>
      <SheetFlatList data={rows} keyExtractor={row => row.id} showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}
        renderItem={({ item }) => <HistoryRowView row={item} onPick={onPick} />}
        ListFooterComponent={more > 0 && onAll ? (
          // Older try-ons than the last twelve: the last row leads to all of them.
          <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Вся история')} onPress={onAll} style={[styles.row, styles.moreRow, { borderBottomColor: c.line }]}>
            <Text style={[font('medium'), styles.name, styles.moreText, { color: c.ink }]} numberOfLines={2}>{t('Ещё {count}: все примерки', { count: more })}</Text>
            <ChevronRight size={18} strokeWidth={1.75} color={c.faint} />
          </AppPressable>
        ) : undefined} />
      {onAll ? <Button variant="secondary" label={t('Все примерки')} accessibilityLabel={t('Вся история')} onPress={onAll} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  thumb: { width: THUMB.width, height: THUMB.height, borderRadius: RADIUS.mark, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  frame: { borderWidth: 2, borderRadius: RADIUS.mark },
  text: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontSize: 15, lineHeight: 20, flexShrink: 1 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  note: { fontSize: 13, lineHeight: 18, flexShrink: 1 },
  moreRow: { minHeight: 56 },
  moreText: { flex: 1 }
});
