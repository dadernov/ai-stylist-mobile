import { Children, isValidElement, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check, ChevronRight } from 'lucide-react-native';
import { RADIUS, shadow, TYPE } from '../constants/theme';
import { AppPressable } from './AppPressable';
import { usePalette } from './kit/palette';
import { Sheet } from './kit/Sheet';
import { font } from './kit/text';

/** A group's heading: plain words over the group. */
export function SectionTitle({ children }: { children: string }) {
  const c = usePalette();
  return <Text accessibilityRole="header" style={[TYPE.captionMedium, styles.groupTitle, { color: c.soft }]}>{children}</Text>;
}

/** A group of settings: a card of rows with a hairline between them, an optional heading over it. */
export function SettingsPanel({ title, children }: { title?: string; children: ReactNode }) {
  const c = usePalette();
  const rows = Children.toArray(children);
  return (
    <View>
      {title ? <SectionTitle>{title}</SectionTitle> : null}
      <View style={[styles.group, { backgroundColor: c.surface }, shadow(c.isDark)]}>
        {rows.map((row, at) => <View key={isValidElement(row) && row.key ? row.key : at} style={at ? [styles.ruled, { borderTopColor: c.line }] : null}>{row}</View>)}
      </View>
    </View>
  );
}

type RowProps = {
  title: string;
  hint?: string;
  value?: string;
  /** A control at the row's right edge, e.g. a switch; replaces the value and chevron. */
  right?: ReactNode;
  /** A destructive action: its words in the accent. */
  danger?: boolean;
  /** The chevron of a row that opens something; off for a row that acts at once (sign out). On by default for a pressable row. */
  chevron?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
};

/** A row of a settings group: the title, an optional value at the right, a chevron where it leads on. */
export function SettingsRow({ title, hint, value, right, danger, chevron, onPress, accessibilityLabel }: RowProps) {
  const c = usePalette();
  const opens = chevron ?? Boolean(onPress && !danger);
  const body = (
    <View style={styles.row}>
      <View style={styles.body}>
        <Text style={[font('medium'), styles.title, { color: danger ? c.accent : c.ink }]}>{title}</Text>
        {hint ? <Text style={[TYPE.caption, { color: c.soft }]}>{hint}</Text> : null}
      </View>
      {right ?? (value || opens ? (
        <View style={styles.valueWrap}>
          {value ? <Text style={[TYPE.body, styles.value, { color: c.soft }]} numberOfLines={1}>{value}</Text> : null}
          {opens ? <ChevronRight size={18} strokeWidth={1.75} color={c.faint} /> : null}
        </View>
      ) : null)}
    </View>
  );
  if (!onPress) return body;
  return <AppPressable haptics accessibilityRole="button" accessibilityLabel={accessibilityLabel || title} onPress={onPress}>{body}</AppPressable>;
}

/** A single choice among a few, in a sheet: the chosen row carries the check. */
export function ChoiceSheet<T extends string>({ visible, title, options, value, onChoose, onClose }: {
  visible: boolean; title: string; options: { value: T; label: string }[]; value?: T; onChoose: (value: T) => void; onClose: () => void;
}) {
  const c = usePalette();
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <View accessibilityRole="radiogroup">
        {options.map((option, at) => {
          const checked = option.value === value;
          return (
            <AppPressable key={option.value} haptics="selection" accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{ checked }}
              onPress={() => onChoose(option.value)}>
              <View style={[styles.row, at ? [styles.ruled, { borderTopColor: c.line }] : null]}>
                <Text style={[font(checked ? 'semibold' : 'regular'), styles.title, { color: c.ink, flex: 1 }]}>{option.label}</Text>
                {checked ? <Check size={20} strokeWidth={2} color={c.accent} /> : null}
              </View>
            </AppPressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  groupTitle: { marginBottom: 8, marginLeft: 4 },
  group: { borderRadius: RADIUS.card, borderCurve: 'continuous', paddingHorizontal: 16 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 12 },
  ruled: { borderTopWidth: StyleSheet.hairlineWidth },
  body: { flex: 1, gap: 2 },
  title: { flexShrink: 1, fontSize: 16, lineHeight: 21 },
  valueWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, maxWidth: '55%' },
  value: { flexShrink: 1 }
});
