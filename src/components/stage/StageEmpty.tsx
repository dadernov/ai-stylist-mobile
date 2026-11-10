import { StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { FadeInView } from '../ui/FadeInView';
import { font } from '../studio/studio';
import { ExitNumber } from './ExitNumber';
import { Spot } from './Spot';
import { StageButton } from './StageButton';
import { useStageColors } from './tokens';

export type StageEmptyProps = {
  title: string;
  hint?: string;
  /** The one thing to do: a primary StageButton. */
  actionLabel?: string;
  onAction?: () => void;
  /** The number the empty spot waits for, outlined («01»); none by default. */
  number?: string;
  /** A small line icon instead of a number. */
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
};

/**
 * An empty place on the stage: an empty spot of light on the floor, its number outlined over it (or a line icon), one
 * line in Golos 600, one hint, one button. Strings arrive through t().
 */
export function StageEmpty({ title, hint, actionLabel, onAction, number, icon: Icon, style }: StageEmptyProps) {
  const c = useStageColors();
  const { width } = useWindowDimensions();
  const spot = Math.min(260, width - 64);
  return (
    <FadeInView style={[styles.wrap, style]}>
      <View style={{ width: spot, height: number ? 150 : 90, alignItems: 'center', justifyContent: 'flex-end' }}>
        <Spot width={spot} height={number ? 132 : 72} style={StyleSheet.absoluteFill} />
        {number ? <ExitNumber value={number} outline height={96} maxWidth={spot * 0.8} roll={false} style={{ position: 'absolute', top: 0, alignSelf: 'center' }} />
          : Icon ? <View style={styles.icon}><Icon size={30} strokeWidth={1.3} color={c.ink} /></View> : null}
      </View>
      <Text accessibilityRole="header" style={[font('semibold'), styles.title, { color: c.ink }]}>{title}</Text>
      {hint ? <Text style={[font('regular'), styles.hint, { color: c.soft }]}>{hint}</Text> : null}
      {actionLabel && onAction ? <StageButton label={actionLabel} onPress={onAction} style={styles.action} /> : null}
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 16, alignItems: 'center' },
  icon: { marginBottom: 36 },
  title: { fontSize: 21, lineHeight: 26, letterSpacing: -0.2, textAlign: 'center', marginTop: 18 },
  hint: { fontSize: 15, lineHeight: 22, marginTop: 8, maxWidth: 320, textAlign: 'center' },
  action: { marginTop: 22, alignSelf: 'stretch' }
});
