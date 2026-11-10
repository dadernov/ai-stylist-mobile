import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { AppPressable } from '../AppPressable';
import { display, isCJK, mono } from '../studio/studio';
import { titleBox } from '../stage/StageTitle';
import { useStageColors } from '../stage/tokens';
import { displayFit, noteWidth } from './runway';

const HEIGHT = 64;
const PAD = 20;

/**
 * The runway's one main action: a wide squared bar (off-white in the show, black in the studio), the action in display
 * capitals at the left, where it leads in mono at the right («ВЫХОД 08 →»). The display line is sized to stay on one line
 * in every language at 320 pt; the bar says the whole of it to a screen reader.
 */
export function RunwayBar({ label, aside, onPress, disabled, accessibilityLabel, accessibilityHint }: {
  label: string; aside?: string; onPress: () => void; disabled?: boolean; accessibilityLabel?: string; accessibilityHint?: string;
}) {
  const c = useStageColors();
  const [width, setWidth] = useState(0);
  const asideWidth = aside ? Math.ceil(noteWidth(aside, 11)) + 14 : 0;
  const size = width ? displayFit(label, width - PAD * 2 - asideWidth, 28, 17) : 24;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress}
      onLayout={event => { const next = Math.round(event.nativeEvent.layout.width); setWidth(value => (value === next ? value : next)); }}
      style={[styles.bar, { backgroundColor: c.primaryFill, opacity: disabled ? 0.4 : 1 }]}>
      <Text allowFontScaling={false} numberOfLines={1}
        style={[display(900, label), styles.label, titleBox(size, isCJK(label)), { color: c.primaryInk }]}>{label}</Text>
      {aside ? <Text allowFontScaling={false} numberOfLines={1} style={[mono(500), styles.aside, { color: c.primaryInk }]}>{aside}</Text> : null}
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  bar: { height: HEIGHT, borderRadius: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: PAD, gap: 12 },
  label: { flexShrink: 1, textTransform: 'uppercase' },
  aside: { flexShrink: 0, fontSize: 11, lineHeight: 15, letterSpacing: 1.5, textTransform: 'uppercase' }
});
