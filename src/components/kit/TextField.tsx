import { ReactNode, useState } from 'react';
import { Platform, StyleProp, StyleSheet, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { RADIUS } from '../../constants/theme';
import { usePalette } from './palette';
import { font } from './text';

export type TextFieldProps = Omit<TextInputProps, 'style'> & {
  /** Read out, and shown while the field is empty unless there is a placeholder of its own. */
  label: string;
  /** The form's own problem is about this field: its frame takes the accent. */
  invalid?: boolean;
  /** A picture inside the field, at its left (a search glass). */
  left?: ReactNode;
  /** A control inside the field, at its right (show the password). */
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** The app's text field: a quiet fill, a frame in the ink while it is being filled in. */
export function TextField({ label, invalid, left, right, style, multiline, onFocus, onBlur, ...input }: TextFieldProps) {
  const c = usePalette();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.box, multiline ? styles.tall : null, { backgroundColor: c.fill, borderColor: invalid ? c.accent : focused ? c.ink : 'transparent' }, style]}>
      {left}
      <TextInput placeholder={label} {...input} multiline={multiline} accessibilityLabel={label} placeholderTextColor={c.soft} selectionColor={c.accent} cursorColor={c.accent}
        keyboardAppearance={c.isDark ? 'dark' : 'light'}
        onFocus={event => { setFocused(true); onFocus?.(event); }} onBlur={event => { setFocused(false); onBlur?.(event); }}
        style={[font('regular'), styles.input, multiline ? styles.inputTall : null, { color: c.ink }]} />
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: RADIUS.control, borderCurve: 'continuous' },
  tall: { alignItems: 'stretch' },
  input: { flex: 1, minWidth: 0, alignSelf: 'stretch', fontSize: 16, paddingHorizontal: 14, paddingVertical: 0, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : {}) },
  inputTall: { paddingVertical: 12, lineHeight: 22, textAlignVertical: 'top' }
});
