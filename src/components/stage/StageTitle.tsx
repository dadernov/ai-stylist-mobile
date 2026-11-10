import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { display, fitLines, isCJK } from '../studio/studio';
import { ShowNote } from './ShowNote';
import { useStageColors } from './tokens';

export type StageTitleProps = {
  /** The display line, set in capitals. */
  title: string;
  /** A show note above it: «КОЛЛЕКЦИЯ · 24 ВЕЩИ». */
  eyebrow?: string;
  /** Light the eyebrow's tally dot. */
  tally?: boolean;
  /** Something at the right of the title row (a link, a ＋). */
  right?: ReactNode;
  /** The display size (default 32, 28 under 360 pt). */
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A screen's title: a mono show note and a display line in Inter Tight 900 capitals. Several words wrap to two lines,
 * one long word shrinks to its line (fitLines). The line is tight, but the text box keeps room above and below it so
 * Й, Ё and the descenders are never cut on iOS.
 */
export function StageTitle({ title, eyebrow, tally, right, size, color, style }: StageTitleProps) {
  const c = useStageColors();
  const narrow = useWindowDimensions().width < 360;
  const F = size ?? (narrow ? 28 : 32);
  return (
    <View style={[styles.wrap, style]}>
      {eyebrow ? <ShowNote tally={tally}>{eyebrow}</ShowNote> : null}
      <View style={styles.row}>
        <Text accessibilityRole="header" style={[display(900, title), styles.title, titleBox(F, isCJK(title)), { color: color || c.ink }]} {...fitLines(title, 2, 0.7)}>{title}</Text>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    </View>
  );
}

/**
 * The text box of a display line of size F: line height 0.96 F (tight), with 0.13 F above and 0.08 F below so the
 * face's own box (ascent 0.969, descent 0.242) never leaves it on any platform. A Chinese line (`cjk`, the system face)
 * takes 1.2 F: its glyphs fill the em, and tight leading would set two lines on top of each other.
 */
export const titleBox = (F: number, cjk = false) => cjk
  ? { fontSize: F, lineHeight: Math.round(F * 1.2), letterSpacing: 0, paddingTop: Math.ceil(F * 0.04), paddingBottom: Math.ceil(F * 0.04) }
  : { fontSize: F, lineHeight: Math.round(F * 0.96), letterSpacing: -F * 0.035, paddingTop: Math.ceil(F * 0.13), paddingBottom: Math.ceil(F * 0.08) };

const styles = StyleSheet.create({
  wrap: { gap: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  title: { flexShrink: 1, textTransform: 'uppercase' },
  right: { flexShrink: 0, paddingBottom: 10 }
});
