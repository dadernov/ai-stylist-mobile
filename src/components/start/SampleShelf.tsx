import { ActivityIndicator, Image, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { RADIUS } from '../../constants/theme';
import { useT } from '../../constants/i18n';
import { SampleKey, SAMPLES } from '../../domain/samples';
import { samplePicture } from '../../services/samples';
import { AppPressable } from '../AppPressable';
import { FadeRow } from '../kit/FadeRow';
import { usePalette } from '../kit/palette';
import { font } from '../kit/text';
import { Tile } from '../kit/Tile';

/**
 * The ready-made garments on a shelf that runs to the screen's edges. With `onPick` each is a button with its name under
 * it (the first run: a tap tries it on); without, they are only shown, as what «Взять готовые вещи» brings.
 */
export function SampleShelf({ keys, cell, side = 20, onPick, busy, disabled, style }: {
  keys: readonly SampleKey[];
  /** The width of a tile; its height follows. */
  cell: number;
  side?: number;
  onPick?: (key: SampleKey) => void;
  /** The one being fetched: its tile waits with a spinner. */
  busy?: SampleKey | null;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useT();
  const c = usePalette();
  const height = Math.round(cell * 1.2);
  const shown = SAMPLES.filter(sample => keys.includes(sample.key));
  return (
    <FadeRow style={[{ marginHorizontal: -side }, style]} contentContainerStyle={[styles.row, { paddingHorizontal: side }]}>
      {shown.map(sample => {
        const picture = <Tile radius={RADIUS.control} style={{ width: cell, height }}>
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <Image source={samplePicture(sample.key)} resizeMode="contain" fadeDuration={0} style={{ width: cell * 0.78, height: height * 0.82, opacity: busy === sample.key ? 0.35 : 1 }} />
          </View>
          {busy === sample.key ? <View style={[StyleSheet.absoluteFill, styles.center]}><ActivityIndicator color={c.ink} /></View> : null}
        </Tile>;
        if (!onPick) return <View key={sample.key} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{picture}</View>;
        return (
          <AppPressable key={sample.key} haptics="selection" accessibilityRole="button" accessibilityLabel={t('Примерить: {name}', { name: t(sample.name) })}
            accessibilityState={{ busy: busy === sample.key, disabled }} disabled={disabled} onPress={() => onPick(sample.key)} style={{ width: cell }}>
            {picture}
            <Text style={[font('medium'), styles.name, { color: c.ink }]} numberOfLines={2}>{t(sample.name)}</Text>
          </AppPressable>
        );
      })}
    </FadeRow>
  );
}

const styles = StyleSheet.create({
  row: { gap: 10 },
  center: { alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14, lineHeight: 18, marginTop: 7 },
});
