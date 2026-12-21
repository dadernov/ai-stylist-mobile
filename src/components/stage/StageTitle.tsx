import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { display, font, isCJK } from '../studio/studio';
import { useStageColors } from './tokens';

export type StageTitleProps = {
  /** The screen's title: one line, sentence case («Гардероб»). */
  title: string;
  /** A plain line under it in Golos («6 вещей»). */
  subtitle?: string;
  /** Older name of the line under the title (it was a mono note above it): shown as the subtitle when there is none. */
  eyebrow?: string;
  /** A red dot of light before the subtitle (something is on: a running try-on). */
  tally?: boolean;
  /** Something at the right of the title row (a labelled text button, a ＋). */
  right?: ReactNode;
  /** A link after the subtitle, on its line («6 вещей   Все вещи»): for a way somewhere the title row has no room for. */
  aside?: ReactNode;
  /** The title's size (default 28, 26 under 360 pt). */
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A screen's title: one calm line in Inter Tight 800, sentence case, with an optional plain subtitle in Golos under it.
 * A title too long for its line shrinks a little on that one line (never wraps, never cut). The text box keeps room above
 * and below the line so Й, Ё and the descenders are never cut on iOS.
 */
export function StageTitle({ title, subtitle, eyebrow, tally, right, aside, size, color, style }: StageTitleProps) {
  const c = useStageColors();
  const narrow = useWindowDimensions().width < 360;
  const F = size ?? (narrow ? 26 : 28);
  const line = subtitle ?? eyebrow;
  const sub = line ? (
    <View style={styles.subRow}>
      {tally ? <View style={[styles.tally, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
      <Text style={[font('regular'), styles.subtitle, { color: c.soft }]} numberOfLines={1}>{line}</Text>
      {aside ? <View style={styles.aside}>{aside}</View> : null}
    </View>
  ) : null;
  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.row}>
        <View style={styles.text}>
          <Text accessibilityRole="header" style={[display(800, title), calmBox(F, isCJK(title)), { color: color || c.ink }]}
            numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{title}</Text>
          {aside ? null : sub}
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {/* With a link after it, the line under the title takes the whole width (the right actions keep to the title's line). */}
      {aside ? sub : null}
    </View>
  );
}

/** The text box of a one-line title of size F: the face's whole box fits in the line, so nothing is cut on iOS. */
const calmBox = (F: number, cjk: boolean) => cjk
  ? { fontSize: F, lineHeight: Math.round(F * 1.25) }
  : { fontSize: F, lineHeight: Math.round(F * 1.22), letterSpacing: -F * 0.02 };

/**
 * The text box of a display line of size F: line height 0.96 F (tight), with 0.13 F above and 0.08 F below so the
 * face's own box (ascent 0.969, descent 0.242) never leaves it on any platform. A Chinese line (`cjk`, the system face)
 * takes 1.2 F: its glyphs fill the em, and tight leading would set two lines on top of each other.
 */
export const titleBox = (F: number, cjk = false) => cjk
  ? { fontSize: F, lineHeight: Math.round(F * 1.2), letterSpacing: 0, paddingTop: Math.ceil(F * 0.04), paddingBottom: Math.ceil(F * 0.04) }
  : { fontSize: F, lineHeight: Math.round(F * 0.96), letterSpacing: -F * 0.035, paddingTop: Math.ceil(F * 0.13), paddingBottom: Math.ceil(F * 0.08) };

const styles = StyleSheet.create({
  wrap: {},
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  text: { flexShrink: 1, minWidth: 0 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 1 },
  tally: { width: 6, height: 6, borderRadius: 3, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  subtitle: { flexShrink: 1, fontSize: 15, lineHeight: 20 },
  aside: { flexShrink: 0, marginLeft: 10 },
  right: { flexShrink: 0 }
});
