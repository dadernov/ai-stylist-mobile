import { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { TYPE } from '../../constants/theme';
import { useGround } from '../studio/PaperBackdrop';
import { font } from '../studio/studio';

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  // Something at the title's right edge, e.g. a pill button.
  right?: ReactNode;
};

// The screen's title: the Didone light, large (40/44; 34/38 on a phone under 360 pt), in the ink of what it stands on (a
// paper's own ink over a paper), no label above it. Words wrap; one word too long for the line shrinks (native) rather
// than being cut. Does not include the safe area: the screen sets it.
export function ScreenHeader({ title, subtitle, right }: ScreenHeaderProps) {
  const { ink, soft } = useGround();
  const narrow = useWindowDimensions().width < 360;
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={[TYPE.screenTitle, narrow && styles.narrow, styles.title, { color: ink }]}
          numberOfLines={title.includes(' ') ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.7}>{title}</Text>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {subtitle ? <Text style={[font('regular'), styles.subtitle, { color: soft }]}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 14, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flexShrink: 1 },
  narrow: { fontSize: 34, lineHeight: 38 },
  right: { flexShrink: 0 },
  subtitle: { fontSize: 15, lineHeight: 22 }
});
