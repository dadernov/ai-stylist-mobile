import { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { StageTitle } from '../stage/StageTitle';

type ScreenHeaderProps = {
  title: string;
  /** Kept for callers: shown as the show note above the title. */
  subtitle?: string;
  // Something at the title's right edge, e.g. a small button or a link.
  right?: ReactNode;
};

// The screen's title, drawn as the stage's StageTitle (a display line in capitals). Does not include the safe area.
export function ScreenHeader({ title, subtitle, right }: ScreenHeaderProps) {
  return <StageTitle title={title} eyebrow={subtitle} right={right} style={styles.wrap} />;
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 }
});
