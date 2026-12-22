import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { AppPressable } from './AppPressable';
import { stageColors, useStageColors } from './stage/tokens';
import { StudioSheet } from './studio/StudioSheet';
import { font } from './studio/studio';

/** A group's heading: plain words in Golos, 13 pt, the soft ink, sentence case («Стиль»). */
export function SectionTitle({ children }: { children: string }) {
  const c = useStageColors();
  return <Text accessibilityRole="header" style={[font('medium'), styles.groupTitle, { color: c.soft }]}>{children}</Text>;
}

/** A quiet group of settings standing on the stage, no card: an optional heading above, every row on a hairline, a hairline closing the group. */
export function SettingsPanel({ title, children }: { title?: string; children: ReactNode }) {
  const c = useStageColors();
  return (
    <View>
      {title ? <SectionTitle>{title}</SectionTitle> : null}
      <View style={[styles.group, { borderBottomColor: c.line }]}>{children}</View>
    </View>
  );
}

type RowProps = {
  title: string;
  hint?: string;
  value?: string;
  /** A control at the row's right edge, e.g. a switch; replaces the value and chevron. */
  right?: ReactNode;
  /** A destructive action: the tally dot before its words (red is light, never the text). */
  danger?: boolean;
  /** The chevron of a row that opens something; off for a row that acts at once (sign out). On by default for a pressable row. */
  chevron?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
};

/** A row of a settings group: Golos on a hairline, the title, an optional value at the right, a chevron where it leads on. */
export function SettingsRow({ title, hint, value, right, danger, chevron, onPress, accessibilityLabel }: RowProps) {
  const c = useStageColors();
  const opens = chevron ?? Boolean(onPress && !danger);
  const body = (
    <View style={[styles.row, { borderTopColor: c.line }]}>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          {danger ? <View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
          <Text style={[font('regular'), styles.title, { color: c.ink }]}>{title}</Text>
        </View>
        {hint ? <Text style={[font('regular'), styles.hint, { color: c.soft }, danger ? styles.hintDanger : null]}>{hint}</Text> : null}
      </View>
      {right ?? (value || opens ? (
        <View style={styles.valueWrap}>
          {value ? <Text style={[font('regular'), styles.value, { color: c.soft }]} numberOfLines={1}>{value}</Text> : null}
          {opens ? <ChevronRight size={16} strokeWidth={1.6} color={c.soft} /> : null}
        </View>
      ) : null)}
    </View>
  );
  if (!onPress) return body;
  return <AppPressable haptics accessibilityRole="button" accessibilityLabel={accessibilityLabel || title} onPress={onPress}>{body}</AppPressable>;
}

/**
 * A choice between two or three, squared: a hairline box, the chosen part filled with the ink («Показ / Студия»). Each
 * part is a radio for screen readers, 44 pt tall to the touch.
 */
export function SegmentSwitch<T extends string>({ options, value, onChange, accessibilityLabel, light }: {
  options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; accessibilityLabel: string;
  /** Force a light (a control on the result's flash-grey is always the show's): by default the theme's. */
  light?: 'show' | 'studio';
}) {
  const theme = useStageColors();
  const c = light ? stageColors(light === 'show') : theme;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={[styles.segments, { borderColor: c.edge }]}>
      {options.map(option => {
        const on = option.value === value;
        return (
          <AppPressable key={option.value} haptics="selection" accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{ checked: on }}
            hitSlop={{ top: 6, bottom: 6 }} onPress={() => { if (!on) onChange(option.value); }}
            style={[styles.segment, on ? { backgroundColor: c.ink } : null]}>
            <Text style={[font('medium'), styles.segmentLabel, { color: on ? c.ground : c.soft }]} numberOfLines={1}>{option.label}</Text>
          </AppPressable>
        );
      })}
    </View>
  );
}

/** A single choice among a few, in a sheet: rows on hairlines, the chosen one marked with the tally dot. */
export function ChoiceSheet<T extends string>({ visible, title, options, value, onChoose, onClose }: {
  visible: boolean; title: string; options: { value: T; label: string }[]; value?: T; onChoose: (value: T) => void; onClose: () => void;
}) {
  const c = useStageColors();
  return (
    <StudioSheet visible={visible} title={title} onClose={onClose}>
      <View accessibilityRole="radiogroup" style={[styles.group, { borderBottomColor: c.line }]}>
        {options.map(option => {
          const checked = option.value === value;
          return (
            <AppPressable key={option.value} haptics="selection" accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{ checked }}
              onPress={() => onChoose(option.value)}>
              <View style={[styles.row, { borderTopColor: c.line }]}>
                <Text style={[font(checked ? 'medium' : 'regular'), styles.title, { color: checked ? c.ink : c.soft, flex: 1 }]}>{option.label}</Text>
                {checked ? <View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
              </View>
            </AppPressable>
          );
        })}
      </View>
    </StudioSheet>
  );
}

const styles = StyleSheet.create({
  groupTitle: { fontSize: 13, lineHeight: 18, marginBottom: 8 },
  group: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  body: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  title: { flexShrink: 1, fontSize: 16, lineHeight: 21, letterSpacing: -0.1 },
  hint: { fontSize: 13, lineHeight: 18 },
  hintDanger: { paddingLeft: 15 },
  dot: { width: 6, height: 6, borderRadius: 3, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  valueWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, maxWidth: '50%' },
  value: { fontSize: 15, lineHeight: 21, flexShrink: 1 },
  segments: { flexDirection: 'row', borderWidth: 1, borderRadius: 2, padding: 2, gap: 2 },
  segment: { minHeight: 32, minWidth: 64, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 1 },
  segmentLabel: { fontSize: 13, lineHeight: 17 }
});
