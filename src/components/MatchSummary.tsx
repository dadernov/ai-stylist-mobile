import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../constants/i18n';
import { Criterion, CRITERION_LABELS, VERDICT_TEXT, verdictOf } from '../domain/outfits';
import { useStageColors } from './stage/tokens';
import { font } from './studio/studio';

// Процент совпадения и пять проверок одним взглядом; в развёрнутом виде — объяснение по каждой проверке. Та же оценка,
// по которой отсортированы образы. Calm: the percent and the verdict in one line, the checks as plain words with a mark.
const MARK: Record<Criterion['status'], string> = { good: '✓', ok: '–', bad: '✕', unknown: '?' };

export function MatchSummary({ percent, criteria, detailed = false }: { percent: number; criteria: Criterion[]; detailed?: boolean }) {
  const c = useStageColors();
  const t = useT();
  // The same words as the card's headline: one scale (domain/outfits verdictOf).
  const verdict = VERDICT_TEXT[verdictOf(percent)];
  const tone = (status: Criterion['status']) => (status === 'good' ? c.ink : c.soft);
  return (
    <View style={styles.wrap} accessibilityLabel={t('Совпадение {percent}%', { percent })}>
      <View style={styles.head}>
        {percent < 55 ? <View style={[styles.dot, { backgroundColor: c.tally }]} /> : null}
        <Text style={[font('semibold'), styles.percent, { color: c.ink }]}>{`${percent}%`}</Text>
        <Text style={[font('regular'), styles.verdict, { color: c.soft }]}>{t(verdict)}</Text>
      </View>
      <View style={styles.marks}>
        {criteria.map(criterion => (
          <View key={criterion.key} style={styles.mark}>
            <Text style={[font('medium'), styles.glyph, { color: tone(criterion.status) }]}>{MARK[criterion.status]}</Text>
            <Text style={[font('regular'), styles.markText, { color: tone(criterion.status) }]} numberOfLines={1}>{t(CRITERION_LABELS[criterion.key])}</Text>
          </View>
        ))}
      </View>
      {detailed ? <View style={styles.notes}>
        {criteria.map(criterion => (
          <View key={criterion.key} style={styles.note}>
            <Text style={[font('medium'), styles.glyph, styles.noteGlyph, { color: tone(criterion.status) }]}>{MARK[criterion.status]}</Text>
            <Text style={[font('regular'), styles.noteText, { color: c.ink }]}>
              <Text style={font('semibold')}>{t(CRITERION_LABELS[criterion.key])}. </Text>{criterion.note}
            </Text>
          </View>
        ))}
      </View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, alignSelf: 'center' },
  percent: { fontSize: 20, lineHeight: 26, fontVariant: ['lining-nums'] },
  verdict: { fontSize: 15, lineHeight: 22, flexShrink: 1 },
  marks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  glyph: { fontSize: 14, lineHeight: 19, width: 12, textAlign: 'center' },
  markText: { fontSize: 14, lineHeight: 19 },
  notes: { gap: 8 },
  note: { flexDirection: 'row', gap: 8 },
  noteGlyph: { marginTop: 2 },
  noteText: { flex: 1, fontSize: 15, lineHeight: 22 }
});
