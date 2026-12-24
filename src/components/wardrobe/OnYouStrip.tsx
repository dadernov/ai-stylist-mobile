import { memo } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { localeFor, useLanguage, useT } from '../../constants/i18n';
import { TryOnJob } from '../../services/tryOnJobs';
import { AppPressable } from '../AppPressable';
import { RADIUS } from '../../constants/theme';
import { usePalette } from '../kit/palette';
import { font } from '../kit/text';
import { lookDay } from '../looks/useShapes';

/** A thumbnail's size: a try-on's portrait, small enough for five across a phone. */
const THUMB_W = 62;
const THUMB_H = 82;
/** At most this many in the strip; «Все» leads to every one of them. */
const MAX = 12;

/** The finished try-ons with this garment, newest first: the journal's own (read-only). */
export const tryOnsWith = (jobs: TryOnJob[], itemId: string) =>
  jobs.filter(job => job.status === 'succeeded' && job.result?.imageUri && job.itemIds.includes(itemId)).sort((a, b) => b.createdAt - a.createdAt);

/**
 * «На тебе» (A): on a garment's card, the finished try-ons it was in, as small photographs in a row (scrolled sideways
 * when there are many), each opening that look; «Все» opens every try-on with this garment. Nothing when there are none.
 */
export const OnYouStrip = memo(function OnYouStrip({ jobs, onOpen, onAll }: { jobs: TryOnJob[]; onOpen: (job: TryOnJob) => void; onAll?: () => void }) {
  const t = useT();
  const { lang } = useLanguage();
  const c = usePalette();
  if (!jobs.length) return null;
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[font('semibold'), styles.title, { color: c.ink }]}>{t('На тебе')}</Text>
        {onAll && jobs.length > 1 ? <AppPressable accessibilityRole="button" accessibilityLabel={t('Все примерки с этой вещью')} hitSlop={12} onPress={onAll}>
          <Text style={[font('medium'), styles.all, { color: c.soft }]}>{t('Все {count}', { count: jobs.length })}</Text>
        </AppPressable> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {jobs.slice(0, MAX).map(job => (
          <AppPressable key={job.id} haptics="selection" accessibilityRole="imagebutton"
            accessibilityLabel={t('Открыть образ от {date}', { date: lookDay(job.result?.updatedAt ?? job.createdAt, localeFor(lang)) })}
            onPress={() => onOpen(job)} style={[styles.thumb, { backgroundColor: c.raised }]}>
            <Image source={{ uri: job.result!.imageUri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={styles.image} />
          </AppPressable>
        ))}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  block: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  title: { fontSize: 16, lineHeight: 21 },
  all: { fontSize: 15, lineHeight: 20 },
  row: { gap: 8 },
  thumb: { width: THUMB_W, height: THUMB_H, borderRadius: RADIUS.mark, overflow: 'hidden' },
  image: { width: THUMB_W, height: THUMB_H }
});
