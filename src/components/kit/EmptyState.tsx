import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { RADIUS, shadow, TYPE } from '../../constants/theme';
import { Button } from './Button';
import { FadeInView } from './FadeInView';
import { usePalette } from './palette';
import { display } from './text';

export type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  hint?: string;
  /** The one thing to do. */
  actionLabel?: string;
  onAction?: () => void;
  /** Another way («Пример гардероба»): a link under the button. */
  otherLabel?: string;
  onOther?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** A place with nothing in it yet, the same on every tab: what will be here, why it is worth it, the one step to it. */
export function EmptyState({ icon: Icon, title, hint, actionLabel, onAction, otherLabel, onOther, style }: EmptyStateProps) {
  const c = usePalette();
  return (
    <FadeInView style={[styles.wrap, style]}>
      {/* Three blank cards, the front one with the place's picture: what is missing, drawn as what will be there. */}
      <View style={styles.cards}>
        <View style={[styles.card, styles.behind, { backgroundColor: c.raised, transform: [{ translateX: -44 }, { rotate: '-9deg' }] }]} />
        <View style={[styles.card, styles.behind, { backgroundColor: c.raised, transform: [{ translateX: 44 }, { rotate: '9deg' }] }]} />
        <View style={[styles.card, { backgroundColor: c.surface }, shadow(c.isDark, 'lift')]}>
          <Icon size={34} strokeWidth={1.4} color={c.ink} />
        </View>
      </View>
      <Text accessibilityRole="header" style={[TYPE.title, display(title), styles.title, { color: c.ink }]}>{title}</Text>
      {hint ? <Text style={[TYPE.body, styles.hint, { color: c.soft }]}>{hint}</Text> : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} style={styles.action} /> : null}
      {otherLabel && onOther ? <Button variant="link" label={otherLabel} onPress={onOther} style={styles.other} /> : null}
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 24, alignItems: 'center' },
  cards: { height: 148, width: 220, alignItems: 'center', justifyContent: 'center' },
  card: { position: 'absolute', width: 96, height: 124, borderRadius: RADIUS.card, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  behind: { width: 84, height: 108 },
  title: { textAlign: 'center', marginTop: 24 },
  hint: { marginTop: 8, maxWidth: 310, textAlign: 'center' },
  action: { marginTop: 24, width: '100%', maxWidth: 340 },
  other: { marginTop: 18 }
});
