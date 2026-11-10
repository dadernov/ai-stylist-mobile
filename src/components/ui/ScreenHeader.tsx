import { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { RoomTitle } from '../room/RoomTitle';

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  // Something at the title's right edge, e.g. a small button or a link.
  right?: ReactNode;
};

// The screen's title, drawn as the room's RoomTitle (Playfair 34/40, 30/36 under 360 pt). Does not include the safe area.
export function ScreenHeader({ title, subtitle, right }: ScreenHeaderProps) {
  return <RoomTitle title={title} subtitle={subtitle} right={right} style={styles.wrap} />;
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 14 }
});
