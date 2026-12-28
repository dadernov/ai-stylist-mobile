import { StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { TYPE } from '../../constants/theme';
import { useT } from '../../constants/i18n';
import { Button } from '../kit/Button';
import { usePalette } from '../kit/palette';
import { font } from '../kit/text';
import { SampleShelf } from './SampleShelf';
import { useStart } from './StartContext';

/** «Нет времени снимать свои?»: the ready-made garments shown, and the one tap that brings them. Nothing left: nothing shown. */
export function ReadyMade({ side = 20, style }: { side?: number; style?: StyleProp<ViewStyle> }) {
  const t = useT();
  const c = usePalette();
  const { width, height } = useWindowDimensions();
  const start = useStart();
  if (!start?.left.length) return null;
  return (
    <View style={style}>
      <Text accessibilityRole="header" style={[font('semibold'), styles.title, { color: c.ink }]}>{t('Можно начать без своих вещей')}</Text>
      <Text style={[TYPE.body, styles.text, { color: c.soft }]}>{t('Возьми готовые и примерь на себя. Потом уберёшь их одной кнопкой. Картинки вещей созданы ИИ.')}</Text>
      <SampleShelf keys={start.left} cell={width < 360 || height < 700 ? 64 : 80} side={side} style={styles.shelf} />
      <Button variant="secondary" label={t('Взять готовые вещи')} busy={start.taking} onPress={() => { void start.takeSamples(); }} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, lineHeight: 23 },
  text: { marginTop: 4 },
  shelf: { marginTop: 14 },
  button: { marginTop: 14 },
});
