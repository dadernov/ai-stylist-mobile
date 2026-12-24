import { Image, StyleSheet, Text, View } from 'react-native';
import { UserRound } from 'lucide-react-native';
import { RADIUS, shadow, TYPE } from '../../constants/theme';
import { useLanguage, useT } from '../../constants/i18n';
import { plural } from '../../domain/plural';
import { Plan } from '../../domain/plan';
import { usePalette } from '../kit/palette';
import { display, fitLines } from '../kit/text';

export type ProfileCardProps = {
  name: string;
  /** The try-on photo, shown whole, a picture rather than a button (it is changed from the list below); none shows a figure in its place. */
  photoUri?: string;
  /** Finished try-ons; null while the journal is still being read. */
  tryOns: number | null;
  /** The try-ons left and the words for them (domain/plan planLines). Shown instead of the count. */
  allowance?: { plan: Plan; headline: string; detail: string } | null;
};

/** Who this is: the try-on photo, the name, and how many try-ons are left (or were made). */
export function ProfileCard({ name, photoUri, tryOns, allowance }: ProfileCardProps) {
  const t = useT();
  const { lang } = useLanguage();
  const c = usePalette();
  const made = tryOns === null ? '' : tryOns > 0
    ? t(plural(tryOns, lang, { one: '{count} примерка', few: '{count} примерки', many: '{count} примерок' }), { count: tryOns })
    : t('Первая примерка впереди');
  const left = allowance ? Math.min(1, allowance.plan.remaining / Math.max(1, allowance.plan.credits)) : 0;
  return (
    <View style={[styles.card, { backgroundColor: c.surface }, shadow(c.isDark)]}>
      <View accessible accessibilityRole="image" accessibilityLabel={t(photoUri ? 'Твоё фото' : 'Фото не добавлено')} style={[styles.photo, { backgroundColor: c.raised }]}>
        {photoUri ? <Image source={{ uri: photoUri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={styles.picture} />
          : <UserRound size={34} strokeWidth={1.4} color={c.soft} />}
      </View>
      <View style={styles.words}>
        <Text accessibilityRole="header" style={[TYPE.title, display(name), { color: c.ink }]} {...fitLines(name, 2, 0.7)}>{name}</Text>
        {allowance ? (
          <View accessible accessibilityLabel={`${allowance.headline}, ${allowance.detail}`} style={styles.allowance}>
            <View style={[styles.track, { backgroundColor: c.fill }]}><View style={[styles.left, { width: `${Math.round(left * 100)}%`, backgroundColor: c.ink }]} /></View>
            <Text style={[TYPE.bodyMedium, { color: c.ink }]}>{allowance.headline}</Text>
            <Text style={[TYPE.caption, { color: c.soft }]} numberOfLines={2}>{allowance.detail}</Text>
          </View>
        ) : made ? <Text style={[TYPE.body, styles.made, { color: c.soft }]} numberOfLines={2}>{made}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 12, borderRadius: RADIUS.card, borderCurve: 'continuous' },
  photo: { width: 99, height: 132, borderRadius: RADIUS.tile, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  picture: { width: 99, height: 132 },
  words: { flex: 1, minWidth: 0, paddingRight: 4 },
  allowance: { marginTop: 12 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', marginBottom: 8 },
  left: { height: 4, borderRadius: 2 },
  made: { marginTop: 6 }
});
