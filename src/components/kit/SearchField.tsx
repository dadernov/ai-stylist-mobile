import { Search, X } from 'lucide-react-native';
import { StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { usePalette } from './palette';
import { TextField } from './TextField';

/** A search line over a long list, with a ✕ to clear it. */
export function SearchField({ label, value, onChange, style }: { label: string; value: string; onChange: (value: string) => void; style?: StyleProp<ViewStyle> }) {
  const t = useT();
  const c = usePalette();
  return (
    <TextField label={label} value={value} onChangeText={onChange} returnKeyType="search" autoCorrect={false} style={[styles.box, style]}
      left={<Search size={18} strokeWidth={1.75} color={c.soft} style={styles.icon} />}
      right={value ? (
        <AppPressable accessibilityRole="button" accessibilityLabel={t('Очистить поиск')} onPress={() => onChange('')} style={styles.clear}>
          <X size={18} strokeWidth={1.75} color={c.soft} />
        </AppPressable>
      ) : undefined} />
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 46 },
  icon: { marginLeft: 14, marginRight: -4 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }
});
