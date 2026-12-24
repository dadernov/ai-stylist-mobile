import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AlertCircle, Check, CircleHelp, RefreshCw, X } from 'lucide-react-native';
import { useT } from '../../constants/i18n';
import { AddEntry, queueSummary, canRetry } from '../../domain/addQueue';
import { AppPressable } from '../AppPressable';
import { RADIUS, shadow } from '../../constants/theme';
import { Button } from '../kit/Button';
import { IconButton } from '../kit/IconButton';
import { font } from '../kit/text';
import { isCutout } from '../../domain/cutout';
import { paletteFor, usePalette } from '../kit/palette';
import { WardrobeItem } from '../../data/mock';
import { useHelpRoom } from '../beta/HelpPill';

/** A garment the batch has just put in the wardrobe, shown for a look before the strip lets it go. */
export type LandedReview = { item: WardrobeItem; index: number; count: number; onDone: (name: string) => void; onEdit: () => void };

const TILE = 56;

/**
 * The batch as a strip of little prints on a white card above the wardrobe, each with its state. Tap: a failed photo
 * tries again, a finished one opens its item.
 */
export function AddQueueStrip({ queue, onCancel, onRetry, onOpen, onClose, onConsent, review }: {
  queue: AddEntry[]; onCancel: () => void; onRetry: (id: string) => void; onOpen: (itemId: string) => void; onClose: () => void; onConsent: () => void;
  /** The first landed garment not yet looked at: its recognised name and category, «Готово» / «Изменить». */
  review?: LandedReview;
}) {
  const t = useT();
  const c = usePalette();
  // The «Поддержка» tag stands over the screen's top right: the strip's own button keeps clear of it.
  const helpRoom = useHelpRoom();
    const visible = queue.filter(entry => entry.stage !== 'cancelled');
  if (!visible.length) return null;
  const summary = queueSummary(queue);
  const consent = visible.some(entry => entry.error === 'consent');
  const head = summary.active ? t('Добавляем вещи: {n} из {count}', { n: summary.landed, count: summary.total })
    : summary.retryable ? t('Добавлено {n} из {count}, остальное можно повторить', { n: summary.landed, count: summary.total })
    : summary.failed ? t('Добавлено {n} из {count}', { n: summary.landed, count: summary.total })
    : review ? t('Проверь, что получилось')
    : t('Готово, новых вещей в гардеробе: {n}', { n: summary.landed });
  const note = consent ? t('Нужно согласие на обработку фото.')
    : visible.some(entry => entry.error === 'tooLarge') ? t('Фото слишком большое, выбери другое.')
    : summary.review && !review ? t('Проверь отмеченные вещи: в них мы не уверены.') : '';
  const stateLabel = (entry: AddEntry) => entry.stage === 'waiting' ? t('В очереди') : entry.stage === 'analyzing' ? t('Распознаём') : entry.stage === 'flat' ? t('Выравниваем фото…')
    : entry.error === 'tooLarge' ? t('Фото слишком большое, выбери другое.')
    : entry.stage === 'failed' ? t('Не вышло, нажми, чтобы повторить') : entry.review ? t('Проверь вещь') : t('Готово');
  return <View style={[styles.wrap, { backgroundColor: c.surface }, shadow(c.isDark)]}>
    <View style={styles.inner}>
      <View style={[styles.head, { paddingRight: helpRoom }]}>
        <Text style={[font('medium'), styles.title, { color: c.ink }]} numberOfLines={2}>{head}</Text>
        {summary.active ? <Button size="sm" variant="secondary" label={t('Отменить')} onPress={onCancel} />
          : review ? null : <IconButton icon={X} label={t('Закрыть')} onPress={onClose} />}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {visible.map((entry, index) => {
          const press = canRetry(entry) ? () => (entry.error === 'consent' ? onConsent() : onRetry(entry.id)) : entry.itemId ? () => onOpen(entry.itemId as string) : undefined;
          return <AppPressable key={entry.id} disabled={!press} onPress={press} accessibilityRole={press ? 'button' : undefined}
            accessibilityLabel={`${t('Фото {n} из {count}', { n: index + 1, count: visible.length })}: ${stateLabel(entry)}`} style={styles.tile}>
            <Image source={{ uri: entry.uri }} style={[styles.photo, entry.stage === 'waiting' && { opacity: 0.45 }]} />
            <View style={[styles.badge, { backgroundColor: entry.stage === 'failed' ? c.accent : paletteFor(true).veil }]}>
              {entry.stage === 'analyzing' || entry.stage === 'flat' ? <ActivityIndicator size="small" color={paletteFor(true).ink} style={{ transform: [{ scale: 0.6 }] }} />
                : entry.stage === 'failed' ? (entry.error === 'consent' || entry.error === 'tooLarge' ? <AlertCircle size={12} color={paletteFor(true).ink} /> : <RefreshCw size={12} color={paletteFor(true).ink} />)
                : entry.stage === 'done' ? (entry.review ? <CircleHelp size={12} color={paletteFor(true).ink} /> : <Check size={12} color={paletteFor(true).ink} />) : null}
            </View>
          </AppPressable>;
        })}
      </ScrollView>
      {note ? <Text style={[font('regular'), styles.note, { color: c.soft }]}>{note}</Text> : null}
      {review ? <ReviewCard key={review.item.id} review={review} /> : null}
    </View>
  </View>;
}

/**
 * The draft of a garment the batch read: its picture, the name we gave it (editable right here) and what we took it for,
 * then «Изменить» (the whole card's fields) and «Готово». Unsure readings say so.
 */
function ReviewCard({ review }: { review: LandedReview }) {
  const t = useT();
  const c = usePalette();
  const { item, index, count } = review;
  const [name, setName] = useState(item.name);
  useEffect(() => { setName(item.name); }, [item.id]);
  // As the card says it: «Юбка · синий».
  const known = (value?: string) => (value && value !== 'Не определено' && !value.startsWith('#') ? t(value) : '');
  const facts = [known(item.category), known(item.color).toLocaleLowerCase()].filter(Boolean).join(', ');
  return (
    <View style={[styles.review, { borderTopColor: c.line }]}>
      <View style={styles.reviewRow}>
        <View style={[styles.reviewPicture, { backgroundColor: c.raised }]}>
          {item.imageUri ? <Image source={{ uri: item.imageUri }} resizeMode="contain" style={isCutout(item.imageUri) ? styles.reviewCutout : styles.reviewPhoto} /> : null}
        </View>
        <View style={styles.reviewText}>
          <Text style={[font('regular'), styles.reviewLabel, { color: c.soft }]} numberOfLines={1}>
            {count > 1 ? t('Вещь {n} из {count}', { n: index + 1, count }) : t('Распознали так')}</Text>
          <TextInput value={name} onChangeText={setName} accessibilityLabel={t('Название')} returnKeyType="done" maxLength={60}
            onSubmitEditing={() => review.onDone(name)} selectionColor={c.ink} cursorColor={c.ink}
            style={[font('semibold'), styles.reviewName, { color: c.ink, borderBottomColor: c.edge }]} />
          {facts ? <Text style={[font('regular'), styles.reviewFacts, { color: c.soft }]} numberOfLines={1}>{facts}</Text> : null}
        </View>
      </View>
      {item.needsReview ? (
        <View style={styles.reviewWarn}>
          <AlertCircle size={15} strokeWidth={1.75} color={c.accent} />
          <Text style={[font('regular'), styles.reviewFacts, { color: c.ink, flexShrink: 1 }]}>{t('Не уверены, что это {category}. Проверь в «Изменить».', { category: t(item.category).toLocaleLowerCase() })}</Text>
        </View>
      ) : null}
      <View style={styles.reviewActions}>
        <Button variant="secondary" label={t('Изменить')} onPress={review.onEdit} style={styles.reviewButton} />
        <Button label={t('Готово')} onPress={() => review.onDone(name)} style={styles.reviewButton} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 12, borderRadius: RADIUS.card, borderCurve: 'continuous' },
  inner: { padding: 12, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 15, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 8 },
  tile: { width: TILE, height: TILE, borderRadius: RADIUS.tile, borderCurve: 'continuous', overflow: 'hidden' },
  photo: { width: TILE, height: TILE },
  badge: { position: 'absolute', right: 3, bottom: 3, width: 20, height: 20, borderRadius: RADIUS.mark, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 13, lineHeight: 18 },
  review: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 12 },
  reviewRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  reviewPicture: { width: 64, height: 80, borderRadius: RADIUS.tile, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  reviewCutout: { width: 58, height: 74 },
  reviewPhoto: { width: 64, height: 80 },
  reviewText: { flex: 1, minWidth: 0, gap: 2 },
  reviewLabel: { fontSize: 13, lineHeight: 18 },
  reviewName: { fontSize: 16, lineHeight: 21, paddingVertical: 4, borderBottomWidth: 1, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : {}) },
  reviewFacts: { fontSize: 13, lineHeight: 18 },
  reviewWarn: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reviewActions: { flexDirection: 'row', gap: 10 },
  reviewButton: { flex: 1 }
});
