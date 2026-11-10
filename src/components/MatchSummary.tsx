import { StyleSheet, Text, View } from 'react-native';
import { Check, Minus, X, HelpCircle } from 'lucide-react-native';
import { useTheme } from '../constants/ThemeContext';
import { useT } from '../constants/i18n';
import { Criterion, CRITERION_LABELS } from '../domain/outfits';
import { font, hairline, serif } from './studio/studio';

// Процент совпадения и пять проверок одним взглядом; в развёрнутом виде —
// объяснение по каждой проверке. Та же оценка, по которой отсортированы образы.
// The number is the display face with lining figures; the checks are quiet outlined pills, the word in Jost.
export function MatchSummary({ percent, criteria, detailed = false }: { percent: number; criteria: Criterion[]; detailed?: boolean }) {
  const { colors, isDark } = useTheme();
  const t = useT();
  const tone = (status: Criterion['status']) => status === 'good' ? colors.text : status === 'bad' ? colors.danger : colors.muted;
  const Icon = (status: Criterion['status']) => status === 'good' ? Check : status === 'ok' ? Minus : status === 'bad' ? X : HelpCircle;
  const verdict = percent >= 85 ? 'Отлично подходит' : percent >= 70 ? 'Хорошо подходит' : percent >= 55 ? 'Подходит с оговорками' : 'Слабое совпадение';
  return (
    <View style={styles.wrap} accessibilityLabel={t('Совпадение {percent}%', { percent })}>
      <View style={styles.head}>
        <Text style={[serif('regular'), styles.percent, { color: percent >= 55 ? colors.text : colors.danger }]}>{percent}%</Text>
        <Text style={[font('regular'), styles.verdict, { color: colors.muted }]}>{t(verdict)}</Text>
      </View>
      <View style={styles.chips}>
        {criteria.map(criterion => {
          const Glyph = Icon(criterion.status);
          return (
            <View key={criterion.key} style={[styles.chip, { borderColor: hairline(isDark) }]}>
              <Glyph size={13} strokeWidth={2.2} color={tone(criterion.status)} />
              <Text style={[font('medium'), styles.chipText, { color: colors.text }]}>{t(CRITERION_LABELS[criterion.key])}</Text>
            </View>
          );
        })}
      </View>
      {detailed ? <View style={styles.notes}>
        {criteria.map(criterion => {
          const Glyph = Icon(criterion.status);
          return (
            <View key={criterion.key} style={styles.note}>
              <Glyph size={15} strokeWidth={2.2} color={tone(criterion.status)} style={{ marginTop: 3 }} />
              <Text style={[font('regular'), styles.noteText, { color: colors.text }]}>
                <Text style={font('medium')}>{t(CRITERION_LABELS[criterion.key])}. </Text>{criterion.note}
              </Text>
            </View>
          );
        })}
      </View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 12 },
  percent: { fontSize: 34, lineHeight: 38, letterSpacing: -0.4, fontVariant: ['lining-nums'] },
  verdict: { fontSize: 15, lineHeight: 22 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 13, lineHeight: 17 },
  notes: { gap: 8 },
  note: { flexDirection: 'row', gap: 8 },
  noteText: { flex: 1, fontSize: 15, lineHeight: 22 }
});
