import { useState } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { Check, Minus } from 'lucide-react-native';
import { WardrobeItem } from '../data/mock';
import { RADII, ThemeColors } from '../constants/theme';
import { useThemedStyles, useTheme } from '../constants/ThemeContext';
import { useStageColors } from './stage/tokens';
import { font, isCutout } from './studio/studio';
import { useT } from '../constants/i18n';
import { FastenChoice, GarmentOption, GarmentOptions, TuckChoice, wearChoices } from '../domain/garmentOptions';
import { AppPressable } from './AppPressable';
import { FittedImage } from './ui/FittedFrame';

type Art = 'auto-fasten' | 'closed' | 'open' | 'auto-tuck' | 'tucked' | 'untucked';

const TUCK: { value: TuckChoice; label: string; art: Art }[] = [
  { value: 'auto', label: 'Авто', art: 'auto-tuck' }, { value: 'tucked', label: 'Заправить', art: 'tucked' }, { value: 'untucked', label: 'Навыпуск', art: 'untucked' },
];
const FASTEN: { value: FastenChoice; label: string; art: Art }[] = [
  { value: 'auto', label: 'Авто', art: 'auto-fasten' }, { value: 'closed', label: 'Застегнуть', art: 'closed' }, { value: 'open', label: 'Расстегнуть', art: 'open' },
];

/** The sizes that keep the whole step on one screen: the more there is to choose, the smaller the pictures. */
export function setupSizes(windowHeight: number, groups: number, removable = false, rows = 1) {
  const tight = groups >= 4 || rows > 1;
  // With a «−» on each garment the pictures stay big enough to carry it (32 pt) and still be seen.
  const strip = Math.max(removable ? 76 : 0, tight ? 52 : windowHeight < 700 ? 76 : 104);
  // The sheet (94 %) less its handle, header, action row, safe area, strip (its rows) and gaps.
  const room = windowHeight * 0.94 - 165 - strip * rows - (rows - 1) * 18 - 24;
  const card = Math.round(Math.max(46, Math.min(112, room / Math.max(groups, 1) - 28)));
  return { strip, card, art: card - (card < 60 ? 22 : 28), tight };
}

/**
 * The step before a try-on: the photo and the garments on top (the photo a small print, each garment on its own paper),
 * then a visual choice for what can be chosen about them. What is offered comes from each garment's own data
 * (wearChoices), never from the item at hand.
 */
export function TryOnOptions({ photoUri, items, options, onChange, onRemove, disabled }: {
  photoUri?: string | null; items: WardrobeItem[]; options: GarmentOptions; onChange: (options: GarmentOptions) => void; disabled?: boolean;
  /** Takes a garment out of this try-on: a «−» in the corner of each garment (the last one taken out closes the step). */
  onRemove?: (itemId: string) => void;
}) {
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const { height } = useWindowDimensions();
  const groups = wearChoices(items);
  // The photo and every garment always in view: the strip wraps onto a second row rather than run off the sheet's edge.
  const [rowWidth, setRowWidth] = useState(0);
  const gap = onRemove ? 14 : 6;
  const count = items.length + (photoUri ? 1 : 0);
  const first = setupSizes(height, groups.length, Boolean(onRemove));
  const rows = stripRows(rowWidth, count, Math.round(first.strip * 0.68), gap, onRemove ? 12 : 0);
  const sizes = rows > 1 ? setupSizes(height, groups.length, Boolean(onRemove), rows) : first;
  const stage = useStageColors();
  const set = (item: WardrobeItem, change: GarmentOption) => onChange({ ...options, [item.id]: { ...options[item.id], ...change } });
  const thumb = { width: Math.round(sizes.strip * 0.68), height: sizes.strip };
  // Every garment on the stage's raised ground (the coloured papers of the older designs are gone).
  const ground = stage.raised;
  return (
    <View style={styles.list}>
      <View onLayout={event => { const next = Math.round(event.nativeEvent.layout.width); setRowWidth(value => (value === next ? value : next)); }}
        style={[styles.strip, { columnGap: gap }, onRemove ? styles.stripRemovable : null]}>
        {photoUri ? <FittedImage uri={photoUri} radius={RADII.print} style={thumb} accessibilityLabel={t('Твоё фото')} /> : null}
        {items.map(item => (
          <View key={item.id} style={thumb}>
            <View style={[styles.thumb, thumb, { backgroundColor: ground }]}>
              {item.imageUri ? isCutout(item.imageUri)
                ? <Image source={{ uri: item.imageUri }} style={styles.cutout} resizeMode="contain" accessibilityLabel={item.name} />
                : <View style={styles.printed}><Image source={{ uri: item.imageUri }} style={styles.fill} resizeMode="contain" accessibilityLabel={item.name} /></View> : null}
            </View>
            {/* «−» in the corner, over the edge: this garment leaves this try-on (32 pt drawn, 44 to touch). */}
            {onRemove ? (
              <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Убрать из примерки')} accessibilityHint={item.name}
                disabled={disabled} hitSlop={6} onPress={() => onRemove(item.id)}
                style={[styles.remove, { backgroundColor: stage.primaryFill, borderColor: stage.ground, opacity: disabled ? 0.4 : 1 }]}>
                <Minus size={16} strokeWidth={2.4} color={stage.primaryInk} />
              </AppPressable>
            ) : null}
          </View>
        ))}
      </View>
      {!groups.length ? <Text style={styles.muted}>{t('Эти вещи надеваются как есть: заправлять и застёгивать здесь нечего.')}</Text> : null}
      {groups.map(({ item, kind }) => (
        <View key={`${item.id}-${kind}`} style={styles.group}>
          {/* What is chosen and on which garment: two facts side by side. */}
          <View style={styles.groupLabel}>
            <Text style={styles.groupKind} numberOfLines={1}>{t(kind === 'fasten' ? 'Застёжка' : 'Заправка')}</Text>
            <Text style={styles.groupItem} numberOfLines={1}>{t(item.category)}</Text>
          </View>
          {kind === 'fasten'
            ? <Cards label={`${t('Застёжка')}, ${item.name}`} choices={FASTEN} value={options[item.id]?.fasten || 'auto'} disabled={disabled} sizes={sizes}
              onChange={fasten => set(item, { fasten })} />
            : <Cards label={`${t('Заправка')}, ${item.name}`} choices={TUCK} value={options[item.id]?.tuck || 'auto'} disabled={disabled} sizes={sizes}
              onChange={tuck => set(item, { tuck })} />}
        </View>
      ))}
    </View>
  );
}

/** How many rows the strip takes in `width`: as many pictures a row as fit beside each other with their gaps. */
export function stripRows(width: number, count: number, thumbWidth: number, gap: number, endRoom = 0) {
  if (!width || count <= 1) return 1;
  const perRow = Math.max(1, Math.floor((width - endRoom + gap) / (thumbWidth + gap)));
  return Math.ceil(count / perRow);
}

function Cards<T extends string>({ label, choices, value, onChange, disabled, sizes }: {
  label: string; choices: { value: T; label: string; art: Art }[]; value: T; onChange: (value: T) => void; disabled?: boolean;
  sizes: ReturnType<typeof setupSizes>;
}) {
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.cards} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {choices.map(choice => {
        const active = choice.value === value;
        return (
          <AppPressable key={choice.value} haptics accessibilityRole="radio" accessibilityState={{ checked: active, disabled }}
            aria-checked={active} accessibilityLabel={`${label}: ${t(choice.label)}`} disabled={disabled}
            onPress={() => onChange(choice.value)} style={[styles.card, { height: sizes.card }, active && styles.cardActive]}>
            <WearArt art={choice.art} size={sizes.art} ink={active ? colors.background : colors.text} />
            <Text style={[styles.cardText, sizes.tight && styles.cardTextTight, active && styles.cardTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t(choice.label)}</Text>
            {active ? <View style={styles.badge}><Check size={10} strokeWidth={3} color={colors.text} /></View> : null}
          </AppPressable>
        );
      })}
    </View>
  );
}

const JACKET = 'M25 9 L14 14 L8 41 L14 43 L20 25 L20 56 L44 56 L44 25 L50 43 L56 41 L50 14 L39 9';
const STAR = 'M32 25 C33 30 34 31 39 32 C34 33 33 34 32 39 C31 34 30 33 25 32 C30 31 31 30 32 25 Z';

/** A garment in a few lines: buttoned or hanging open, tucked into a waistband or over it. */
function WearArt({ art, size, ink }: { art: Art; size: number; ink: string }) {
  const line = { stroke: ink, strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {art === 'closed' || art === 'auto-fasten' ? <>
        <Path d={JACKET} {...line} />
        <Path d="M25 9 L32 18 L39 9" {...line} />
        {art === 'closed' ? <>
          <Line x1={32} y1={18} x2={32} y2={56} {...line} />
          {[26, 35, 44, 52].map(y => <Circle key={y} cx={35.5} cy={y} r={1.6} fill={ink} />)}
        </> : <Path d={STAR} fill={ink} />}
      </> : null}
      {art === 'open' ? <>
        <Path d={JACKET} {...line} />
        {/* The two fronts swing apart; the top under them fills the gap. */}
        <Path d="M27 16 L32 20 L37 16 L38 56 L26 56 Z" fill={ink} opacity={0.22} />
        <Path d="M25 9 L28 17 L26 56" {...line} />
        <Path d="M39 9 L36 17 L38 56" {...line} />
        <Path d="M28 14 Q32 20 36 14" {...line} />
      </> : null}
      {art === 'tucked' || art === 'auto-tuck' ? <>
        <Path d="M25 5 L14 10 L10 25 L16 27 L20 18 L21 34 L43 34 L44 18 L48 27 L54 25 L50 10 L39 5 Q32 11 25 5 Z" {...line} />
        <Rect x={20} y={34} width={24} height={6} rx={1.5} {...line} />
        <Path d="M20 40 L18 61 L29 61 L32 47 L35 61 L46 61 L44 40" {...line} />
        {art === 'tucked' ? <Path d="M28 27 L27 34 M36 27 L37 34" {...line} /> : <Path d="M32 15 C33 19 33.5 20 37 21 C33.5 22 33 23 32 27 C31 23 30.5 22 27 21 C30.5 20 31 19 32 15 Z" fill={ink} />}
      </> : null}
      {art === 'untucked' ? <>
        <Path d="M25 5 L14 10 L10 25 L16 27 L20 18 L19 45 Q32 48 45 45 L44 18 L48 27 L54 25 L50 10 L39 5 Q32 11 25 5 Z" {...line} />
        <Path d="M20 47 L18 61 L29 61 L32 50 L35 61 L46 61 L44 47" {...line} />
      </> : null}
    </Svg>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  list: { gap: 12 },
  strip: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', rowGap: 8 },
  // Room over and beside each garment for its «−», which stands over the corner (and over the row above it).
  stripRemovable: { paddingTop: 10, paddingRight: 12, rowGap: 18 },
  remove: { position: 'absolute', top: -10, right: -10, width: 32, height: 32, borderRadius: 2, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  thumb: { borderRadius: RADII.print, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  cutout: { width: '86%', height: '86%' },
  // A photo with its own ground: a print, whole, on a white border.
  printed: { width: '74%', height: '80%', padding: 2, backgroundColor: '#FFFFFF', borderRadius: 2 },
  fill: { flex: 1 },
  group: { gap: 6 },
  groupLabel: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  groupKind: { ...font('medium'), color: c.text, fontSize: 13, lineHeight: 18, flexShrink: 0 },
  groupItem: { ...font('regular'), color: c.muted, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  muted: { ...font('regular'), color: c.muted, fontSize: 13, lineHeight: 18 },
  cards: { flexDirection: 'row', gap: 8 },
  card: { flex: 1, borderRadius: RADII.print, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 4 },
  // The chosen one is the one solid thing in its row: the ink.
  cardActive: { backgroundColor: c.text, borderColor: c.text },
  cardText: { ...font('medium'), color: c.text, fontSize: 12.5, lineHeight: 16 },
  cardTextTight: { fontSize: 11, lineHeight: 14 },
  cardTextActive: { color: c.background },
  badge: { position: 'absolute', top: 6, right: 6, width: 16, height: 16, borderRadius: 2, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' },
});
