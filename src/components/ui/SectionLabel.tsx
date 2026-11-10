import { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { TYPE } from '../../constants/theme';
import { useGround } from '../studio/PaperBackdrop';

type SectionLabelProps = {
  children: ReactNode;
};

// A group's label: small Jost in the secondary colour of its ground, sentence case (never capitals or letter-spacing).
export function SectionLabel({ children }: SectionLabelProps) {
  const { soft } = useGround();
  return <Text style={[TYPE.eyebrow, styles.label, { color: soft }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  label: { marginBottom: 10 }
});
