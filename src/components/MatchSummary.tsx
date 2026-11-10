import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../constants/i18n';
import { Criterion, CRITERION_LABELS } from '../domain/outfits';
import { useStageColors } from './stage/tokens';
import { display, font, mono } from './studio/studio';

// Процент совпадения и пять проверок одним взглядом; в развёрнутом виде — объяснение по каждой проверке. Та же оценка,
// по которой отсортированы образы. The number is the display face; the checks are a show note's marks, not pills.
const MARK: Record<Criterion['status'], string> = { good: '✓', ok: '–', bad: '✕', unknown: '?' };

export function MatchSummary({ percent, criteria, detailed = false }: { percent: number; criteria: Criterion[]; detailed?: boolean }) {
  const c = useStageColors();
  const t = useT();
  const verdict = percent >= 85 ? 'Отлично подходит' : percent >= 70 ? 'Хорошо подходит' : percent >= 55 ? 'Подходит с оговорками' : 'Слабое совпадение';
  const tone = (status: Criterion['status']) => (status === 'good' ? c.ink : c.soft);
  return (
    <View style={styles.wrap} accessibilityLabel={t('Совпадение {percent}%', { percent })}>
      <View style={styles.head}>
        <Text allowFontScaling={false} style={[display(900, `${percent}%`), styles.percent, { color: c.ink }]}>{`${percent}%`}</Text>
        <View style={styles.verdictRow}>
          {percent < 55 ? <View style={[styles.dot, { backgroundColor: c.tally }]} /> : null}
          <Text style={[font('regular'), styles.verdict, { color: c.soft }]}>{t(verdict)}</Text>
        </View>
      </View>
      <View style={[styles.marks, { borderTopColor: c.line }]}>
        {criteria.map(criterion => (
          <View key={criterion.key} style={styles.mark}>
            <Text style={[mono(500), styles.glyph, { color: tone(criterion.status) }]}>{MARK[criterion.status]}</Text>
            <Text style={[mono(500), styles.markText, { color: tone(criterion.status) }]} numberOfLines={1}>{t(CRITERION_LABELS[criterion.key])}</Text>
          </View>
        ))}
      </View>
      {detailed ? <View style={styles.notes}>
        {criteria.map(criterion => (
          <View key={criterion.key} style={styles.note}>
            <Text style={[mono(500), styles.glyph, styles.noteGlyph, { color: tone(criterion.status) }]}>{MARK[criterion.status]}</Text>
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
  head: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', columnGap: 12 },
  percent: { fontSize: 40, lineHeight: 42, letterSpacing: -2, paddingTop: 4 },
  verdictRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingBottom: 6, flexShrink: 1 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  verdict: { fontSize: 15, lineHeight: 20, flexShrink: 1 },
  marks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  glyph: { fontSize: 11, lineHeight: 15, width: 10, textAlign: 'center' },
  markText: { fontSize: 10, lineHeight: 15, letterSpacing: 1.3, textTransform: 'uppercase' },
  notes: { gap: 8 },
  note: { flexDirection: 'row', gap: 8 },
  noteGlyph: { marginTop: 3 },
  noteText: { flex: 1, fontSize: 15, lineHeight: 22 }
});
