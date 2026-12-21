import { StyleSheet, Text, View } from 'react-native';
import { Check, SlidersHorizontal } from 'lucide-react-native';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { Segmented } from '../stage/Segmented';
import { SquareButton } from '../stage/SquareButton';
import { StageSheet } from '../stage/StageSheet';
import { useStageColors } from '../stage/tokens';
import { display, font, SHEET_CLOSE_MS } from '../studio/studio';
import { SheetFlatList } from '../ui/FormScrollView';
import { useHelpRoom } from '../beta/HelpPill';

/** The two parts of «Образы». */
export type Roll = 'favorites' | 'history';

/**
 * The top of «Образы»: the title, the filter at the right (only when there is something to filter; a red dot of light on
 * it while a filter is on), the switch «Избранное | Примерки» under it, and while a filter is on one plain line saying
 * which, with «Сбросить».
 */
export function LooksHeader({ roll, onRoll, onFilter, active, onReset }: {
  roll: Roll; onRoll: (roll: Roll) => void; onFilter?: () => void; active?: string | null; onReset?: () => void;
}) {
  const t = useT();
  const c = useStageColors();
  const title = t('Образы');
  // The «Помощь» tag takes the title row's right end: the filter stands left of it.
  const helpRoom = useHelpRoom();
  return (
    <View style={styles.head}>
      <View style={[styles.titleRow, { paddingRight: helpRoom }]}>
        <Text accessibilityRole="header" allowFontScaling={false} style={[display(800, title), styles.title, { color: c.ink }]} numberOfLines={1}>{title}</Text>
        {onFilter ? (
          <View>
            <SquareButton icon={SlidersHorizontal} size={44} label={t('Фильтр')} onPress={onFilter} />
            {active ? <View pointerEvents="none" style={[styles.on, { backgroundColor: c.tally }]} /> : null}
          </View>
        ) : null}
      </View>
      <Segmented options={[{ key: 'favorites', label: t('Избранное') }, { key: 'history', label: t('Примерки') }]} value={roll} onChange={key => onRoll(key as Roll)} style={styles.segmented} />
      {active ? (
        <View style={styles.activeRow}>
          <Text style={[font('regular'), styles.active, { color: c.soft }]} numberOfLines={1}>{active}</Text>
          {onReset ? <AppPressable accessibilityRole="button" hitSlop={12} onPress={onReset}>
            <Text style={[font('medium'), styles.reset, { color: c.ink }]}>{t('Сбросить')}</Text>
          </AppPressable> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * A choice among several in a sheet: labelled rows, the chosen one with a check. The sheet closes on a choice and hands it
 * on once it has gone.
 */
export function ChoiceSheet({ visible, onClose, title, options, value, onChange }: {
  visible: boolean; onClose: () => void; title: string; options: Array<[string, string]>; value: string; onChange: (value: string) => void;
}) {
  const t = useT();
  const c = useStageColors();
  return (
    <StageSheet visible={visible} title={title} onClose={onClose} closeLabel={t('Закрыть выбор')} scroll={false}>
      <SheetFlatList data={options} keyExtractor={([key]) => key || '—'} showsVerticalScrollIndicator={false} style={styles.list}
        renderItem={({ item: [key, label], index }) => {
          const checked = key === value;
          return (
            <AppPressable haptics accessibilityRole="radio" accessibilityState={{ checked }} accessibilityLabel={label}
              onPress={() => { onClose(); if (!checked) setTimeout(() => onChange(key), SHEET_CLOSE_MS / 3); }}
              style={[styles.option, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
              <Text style={[font(checked ? 'semibold' : 'regular'), styles.optionText, { color: c.ink }]}>{label}</Text>
              {checked ? <Check size={18} strokeWidth={1.8} color={c.ink} /> : null}
            </AppPressable>
          );
        }} />
    </StageSheet>
  );
}

const styles = StyleSheet.create({
  head: { gap: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  title: { flexShrink: 1, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  on: { position: 'absolute', top: 6, right: 6, width: 6, height: 6, borderRadius: 3 },
  segmented: { marginTop: 12 },
  activeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 36, marginTop: 6 },
  active: { flexShrink: 1, fontSize: 14, lineHeight: 19 },
  reset: { fontSize: 14, lineHeight: 19, textDecorationLine: 'underline' },
  list: { flexGrow: 0, flexShrink: 1 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  optionText: { flex: 1, fontSize: 16, lineHeight: 21 }
});
