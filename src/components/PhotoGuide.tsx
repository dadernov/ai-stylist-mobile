import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Check, X } from 'lucide-react-native';
import { useT } from '../constants/i18n';
import { useGround } from './studio/PaperBackdrop';
import { font } from './studio/studio';

// Simple figures, no photos of people: what the try-on can read (fitted clothes, arms a little away
// from the body, the whole figure in the frame) and what it has to guess at (a bulky coat, a bag).
function Fitted({ ink, scale }: { ink: string; scale: number }) {
  return (
    <Svg width={44 * scale} height={72 * scale} viewBox="0 0 44 72">
      <Circle cx={22} cy={8} r={5.5} fill={ink} />
      <Path d="M15 16h14l-1 22h-12z" fill={ink} />
      <Path d="M15 17l-6 19M29 17l6 19" stroke={ink} strokeWidth={3} strokeLinecap="round" />
      <Path d="M17 38l-1 30M27 38l1 30" stroke={ink} strokeWidth={4.5} strokeLinecap="round" />
    </Svg>
  );
}

function Bulky({ ink, scale }: { ink: string; scale: number }) {
  return (
    <Svg width={44 * scale} height={72 * scale} viewBox="0 0 44 72">
      <Circle cx={22} cy={8} r={5.5} fill={ink} />
      <Path d="M10 17q12 -4 24 0l3 38h-30z" fill={ink} />
      <Rect x={33} y={34} width={9} height={11} rx={2} fill={ink} opacity={0.55} />
      <Path d="M18 55v13M26 55v13" stroke={ink} strokeWidth={4.5} strokeLinecap="round" />
    </Svg>
  );
}

/** The good and the bad try-on photo as two figures, in the ink of whatever they stand on (a paper or the page). */
export function PhotoGuide({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const t = useT();
  const { ink, soft } = useGround();
  const scale = size === 'lg' ? 1.6 : 1;
  return (
    <View style={[styles.row, size === 'lg' && styles.rowLarge]} accessible accessibilityLabel={t('Хорошее фото: облегающая одежда, полный рост, руки чуть в стороны. Неудачное: объёмная куртка или пальто, сумка в руках.')}>
      {/* In Views: on the web a bare svg would paint under a paper laid out absolutely behind it. */}
      <View style={styles.cell}>
        <View><Fitted ink={ink} scale={scale} /></View>
        <View style={styles.caption}>
          <Check size={13} strokeWidth={2} color={ink} />
          <Text style={[font('medium'), styles.text, { color: ink }]}>{t('Облегающее')}</Text>
        </View>
      </View>
      <View style={styles.cell}>
        <View><Bulky ink={soft} scale={scale} /></View>
        <View style={styles.caption}>
          <X size={13} strokeWidth={2} color={soft} />
          <Text style={[font('medium'), styles.text, { color: soft }]}>{t('Пуховик, сумка')}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 40, paddingVertical: 4 },
  rowLarge: { gap: 56, paddingVertical: 12 },
  cell: { alignItems: 'center', gap: 8 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  text: { fontSize: 12, lineHeight: 16 }
});
