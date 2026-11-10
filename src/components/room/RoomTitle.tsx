import { ReactNode } from 'react';
import { StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { TYPE } from '../../constants/theme';
import { fitLines, font } from '../studio/studio';
import { useRoomColors } from './tokens';

export type RoomTitleProps = {
  title: string;
  /** Something at the title's right, sitting on its baseline: a link («Все вещи, 48»), a count, a small button. */
  right?: ReactNode;
  /** One quiet line under the title. */
  subtitle?: string;
  /** Text colour, when the title stands on something other than the room's ground (the curtain: ivory). */
  color?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A screen's title: Playfair 34/40 (30/36 under 360 pt), tight, in the room's ink. Several words wrap to two lines; a
 * single long word shrinks to its line (fitLines). No label above it. It does not include the safe area.
 */
export function RoomTitle({ title, right, subtitle, color, style }: RoomTitleProps) {
  const c = useRoomColors();
  const narrow = useWindowDimensions().width < 360;
  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={[TYPE.screenTitle, narrow && styles.narrow, styles.title, { color: color || c.ink }]}
          {...fitLines(title, 2, 0.7)}>{title}</Text>
        {right ? <View style={[styles.right, narrow && styles.rightNarrow]}>{right}</View> : null}
      </View>
      {subtitle ? <Text style={[font('regular'), styles.subtitle, { color: c.soft }]}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  // The right side sits on the title's baseline: both are bottom-aligned, the right lifted by the serif's descent.
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  title: { flexShrink: 1 },
  narrow: { fontSize: 30, lineHeight: 36 },
  right: { flexShrink: 0, paddingBottom: 8 },
  rightNarrow: { paddingBottom: 7 },
  subtitle: { fontSize: 15, lineHeight: 22 }
});
