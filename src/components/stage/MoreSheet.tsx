import { StyleSheet, Text, View } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { font, SHEET_CLOSE_MS } from '../studio/studio';
import { StageSheet } from './StageSheet';
import { useStageColors } from './tokens';

export type MoreAction = {
  key: string;
  label: string;
  icon?: LucideIcon;
  /** Destructive: it goes last, with the red dot (the label says what it does). */
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

export type MoreSheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  actions: MoreAction[];
};

/**
 * «Ещё»: the actions that do not fit the screen, as a sheet of labelled rows (52 pt, the icon at the left, Golos 16), the
 * destructive ones last with the red dot. A row first closes the sheet and runs its action once the sheet has gone (iOS
 * drops a window opened while another slides away), so an action may open a dialog or another sheet.
 */
export function MoreSheet({ visible, onClose, title, actions }: MoreSheetProps) {
  const t = useT();
  const c = useStageColors();
  const rows = [...actions.filter(action => !action.danger), ...actions.filter(action => action.danger)];
  return (
    <StageSheet visible={visible} title={title || t('Ещё')} onClose={onClose}>
      <View style={styles.list}>
        {rows.map((action, at) => {
          const Icon = action.icon;
          return (
            <AppPressable key={action.key} haptics="selection" accessibilityRole="button" accessibilityLabel={action.label}
              accessibilityState={{ disabled: Boolean(action.disabled) }} disabled={action.disabled}
              onPress={() => { onClose(); setTimeout(action.onPress, SHEET_CLOSE_MS); }}
              style={[styles.row, at > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }, { opacity: action.disabled ? 0.4 : 1 }]}>
              <View style={styles.icon}>{Icon ? <Icon size={20} strokeWidth={1.6} color={c.ink} /> : null}</View>
              <Text style={[font('medium'), styles.label, { color: c.ink }]} numberOfLines={2}>{action.label}</Text>
              {action.danger ? <View style={[styles.dot, { backgroundColor: c.tally }]} /> : null}
            </AppPressable>
          );
        })}
      </View>
    </StageSheet>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: -6 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  icon: { width: 24, alignItems: 'center' },
  label: { flex: 1, fontSize: 16, lineHeight: 21 },
  dot: { width: 6, height: 6, borderRadius: 3 }
});
