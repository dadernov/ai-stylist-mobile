import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { mono } from '../studio/studio';
import { useStageColors } from './tokens';

export type ShowNoteProps = {
  children: ReactNode;
  /** The red tally dot before it: on air (the item in focus, a running try-on, the current frame). */
  tally?: boolean;
  /** 'ink' bright, 'soft' (default) secondary, 'faint' quiet. */
  tone?: 'ink' | 'soft' | 'faint';
  /** 10 (default) or 11; the tracking is 0.14 em. */
  size?: number;
  numberOfLines?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

/** A show note: IBM Plex Mono 500 in capitals with wide tracking, «ВЫХОД 07 · ШЁЛК», with an optional tally dot. */
export function ShowNote({ children, tally, tone = 'soft', size = 10, numberOfLines = 1, color, style, textStyle }: ShowNoteProps) {
  const c = useStageColors();
  const ink = color || (tone === 'ink' ? c.ink : tone === 'faint' ? c.faint : c.soft);
  return (
    <View style={[styles.row, style]}>
      {tally ? <View style={[styles.tally, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
      <Text style={[mono(500), styles.text, { fontSize: size, lineHeight: Math.round(size * 1.4), letterSpacing: size * 0.14, color: ink }, textStyle]}
        numberOfLines={numberOfLines}>{children}</Text>
    </View>
  );
}

/** Joins show-note facts with a middle dot, skipping the empty ones: «ВЫХОД 07 · ШЁЛК». */
export const noteJoin = (...parts: Array<string | null | undefined | false>) => parts.filter(Boolean).join(' · ');

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0 },
  // A small lamp: the glow is a shadow of its own colour (iOS); elsewhere just the dot.
  tally: { width: 6, height: 6, borderRadius: 3, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  text: { flexShrink: 1, textTransform: 'uppercase' }
});
