import { StyleSheet, Text, View } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { PaperName, RADII } from '../../constants/theme';
import { FadeInView } from './FadeInView';
import { PillButton } from './PillButton';
import { DEFAULT_PAPER, onPaper } from '../studio/paper';
import { PaperSurface } from '../studio/PaperBackdrop';
import { font, serif } from '../studio/studio';

type EmptyStateProps = {
  /** A quiet line icon of what will live here. */
  icon?: LucideIcon;
  title: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** The paper of this little cover (lilac by default). */
  paper?: PaperName;
};

/** An empty place as a small cover: on its own paper, what will be here, one line on what to do, one button. Strings arrive through t(). */
export function EmptyState({ icon: Icon, title, hint, actionLabel, onAction, paper = DEFAULT_PAPER }: EmptyStateProps) {
  const { ink, soft } = onPaper(paper);
  return (
    <FadeInView style={styles.wrap}>
      <View style={styles.cover}>
        <PaperSurface paper={paper} />
        {/* In a View: on the web a bare svg would paint under the paper laid out absolutely behind it. */}
        {Icon ? <View style={styles.icon}><Icon size={30} strokeWidth={1.2} color={ink} /></View> : null}
        <Text accessibilityRole="header" style={[serif('light'), styles.title, { color: ink }]}>{title}</Text>
        {hint ? <Text style={[font('regular'), styles.hint, { color: soft }]}>{hint}</Text> : null}
        {actionLabel && onAction ? <PillButton label={actionLabel} paper={paper} onPress={onAction} style={styles.action} /> : null}
      </View>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 16 },
  cover: { borderRadius: RADII.print, overflow: 'hidden', paddingHorizontal: 24, paddingTop: 26, paddingBottom: 24, alignItems: 'flex-start' },
  icon: { marginBottom: 18 },
  title: { fontSize: 28, lineHeight: 32, letterSpacing: -0.3 },
  hint: { fontSize: 15, lineHeight: 22, marginTop: 8, maxWidth: 340 },
  action: { marginTop: 22 }
});
