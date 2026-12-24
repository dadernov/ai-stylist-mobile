import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { TYPE } from '../../constants/theme';
import { usePalette } from './palette';
import { display, isCJK } from './text';

export type ScreenTitleProps = {
  /** One line, sentence case («Гардероб»). */
  title: string;
  /** A plain line under it («6 вещей»). */
  subtitle?: string;
  /** Something at the right of the title row (a ＋). */
  right?: ReactNode;
  /** A link after the subtitle, on its line («6 вещей   Все вещи»). */
  aside?: ReactNode;
  color?: string;
  style?: StyleProp<ViewStyle>;
};

/** Every tab's title. One too long for its line shrinks a little on that line; it never wraps and is never cut. */
export function ScreenTitle({ title, subtitle, right, aside, color, style }: ScreenTitleProps) {
  const c = usePalette();
  const F = useWindowDimensions().width < 360 ? 27 : TYPE.screen.fontSize!;
  const sub = subtitle ? (
    <View style={styles.subRow}>
      <Text style={[TYPE.body, styles.subtitle, { color: c.soft }]} numberOfLines={1}>{subtitle}</Text>
      {aside ? <View style={styles.aside}>{aside}</View> : null}
    </View>
  ) : null;
  return (
    <View style={style}>
      <View style={styles.row}>
        <View style={styles.text}>
          {/* The line holds the face's whole box (1.25 em), so nothing is cut on iOS. */}
          <Text accessibilityRole="header" style={[display(title), { fontSize: F, lineHeight: Math.round(F * 1.27), letterSpacing: isCJK(title) ? 0 : -F * 0.03, color: color || c.ink }]}
            numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{title}</Text>
          {aside ? null : sub}
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {/* With a link after it, the line takes the whole width (what is at the right keeps to the title's line). */}
      {aside ? sub : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  text: { flexShrink: 1, minWidth: 0 },
  subRow: { flexDirection: 'row', alignItems: 'center' },
  subtitle: { flexShrink: 1 },
  aside: { flexShrink: 0, marginLeft: 14 },
  right: { flexShrink: 0 }
});
