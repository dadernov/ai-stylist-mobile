import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { usePalette } from './palette';

/** The page behind a screen. */
export function Backdrop({ children, style, tone }: { children?: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'dark' | 'light' }) {
  const c = usePalette(tone);
  return <View style={[styles.fill, { backgroundColor: c.ground }, style]}>{children}</View>;
}

const styles = StyleSheet.create({ fill: { flex: 1, overflow: 'hidden' } });
