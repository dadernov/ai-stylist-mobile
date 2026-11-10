import { memo, useId } from 'react';
import { Animated, Image, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { Plus } from 'lucide-react-native';
import { ROOM } from '../../constants/theme';
import { fitBox } from '../studio/railMotion';
import { font, isCutout } from '../studio/studio';
import { HANGER_GEOMETRY, ROOM_IMAGES } from './materials';
import { useRoomColors } from './tokens';

type Dim = Animated.AnimatedInterpolation<number> | Animated.Value | number;

/** How wide a garment cut-out may hang, as a share of its hanger's width. */
export const GARMENT_SPAN = 1.22;

/**
 * The brass rod: the photographed tube stretched to `width`, `height` thick, with the soft shadow it throws on the wall
 * below it. Lay it out absolutely where the rod should be; hangers hook onto its middle line.
 */
export const Rail = memo(function Rail({ width, height = 10, style }: { width: number; height?: number; style?: StyleProp<ViewStyle> }) {
  const c = useRoomColors();
  return (
    <View pointerEvents="none" style={[{ width, height }, style]}>
      <LinearGradient colors={c.evening ? ['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0)'] : ['rgba(96,70,40,0)', 'rgba(96,70,40,0.26)', 'rgba(96,70,40,0)']}
        style={{ position: 'absolute', left: 6, right: -6, top: height * 0.6, height: height * 2.2 }} />
      <Image source={ROOM_IMAGES.rail.source} resizeMode="stretch" fadeDuration={0} style={{ width, height, opacity: c.evening ? 0.86 : 1 }} />
    </View>
  );
});

/** A soft shadow blob (an ellipse fading from its middle): what a hanging garment throws on the wall behind it. */
export const SoftShadow = memo(function SoftShadow({ width, height, color = '#3A2614', opacity = 0.24 }: { width: number; height: number; color?: string; opacity?: number }) {
  const id = `soft${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={color} stopOpacity={opacity} />
          <Stop offset="0.55" stopColor={color} stopOpacity={opacity * 0.55} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={width / 2} cy={height / 2} rx={width / 2} ry={height / 2} fill={`url(#${id})`} />
    </Svg>
  );
});

/** A brass S-hook drawn in line: bags, shoes and accessories hang from the rod on one. */
function SHook({ width, height }: { width: number; height: number }) {
  const w = width, h = height;
  const d = `M ${w * 0.5} ${h * 0.02} C ${w * 0.18} ${h * 0.02} ${w * 0.18} ${h * 0.3} ${w * 0.5} ${h * 0.3} L ${w * 0.5} ${h * 0.7} C ${w * 0.5} ${h * 0.98} ${w * 0.84} ${h * 0.98} ${w * 0.84} ${h * 0.74}`;
  return (
    <Svg width={w} height={h} pointerEvents="none">
      <Path d={d} stroke={ROOM.brassDeep} strokeWidth={Math.max(2, w * 0.13)} fill="none" strokeLinecap="round" />
      <Path d={d} stroke="#D9B676" strokeWidth={Math.max(1, w * 0.05)} fill="none" strokeLinecap="round" opacity={0.8} />
    </Svg>
  );
}

export type HangerProps = {
  /** The hanger's width; its height follows the picture (≈ 0.64 of it). */
  width: number;
  /** The room a garment may take under the hanger's neck. The whole thing is neck + garmentHeight high. */
  garmentHeight: number;
  /** The garment picture: a cut-out (PNG) hangs on the hanger; a photo with its own ground hangs as a print card clipped on. */
  uri?: string | null;
  /** The picture's width ÷ height when known (a square is assumed until then). */
  aspect?: number | null;
  /** 'hanger' (clothes, default) or 'hook' (bags, shoes, accessories hang from a brass S-hook). */
  mount?: 'hanger' | 'hook';
  /** Nothing on it: 'bare' is the empty hanger, 'add' adds a dashed outline with a plus, the place to add a piece. */
  empty?: 'bare' | 'add';
  /** Under the plus of an 'add' hanger. */
  addLabel?: string;
  /** How much darker it is (0…1, may be animated): neighbours on the rail in the evening. */
  dim?: Dim;
  /** The colour it darkens toward: a warm near-black. */
  dimColor?: string;
  /** The soft shadow it throws on the wall (default on). */
  shadow?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** The height a Hanger of this width and garment room takes. */
export const hangerHeightFor = (width: number, garmentHeight: number) => (width / HANGER_GEOMETRY.aspect) * HANGER_GEOMETRY.neckY + garmentHeight;

/**
 * One thing hanging from the rod: the walnut hanger with the garment on it (its neckline at the hanger's neck), or a print
 * card clipped to the hanger for a photo that is not a cut-out, or a bag on an S-hook. Its top edge is the hook's top: put
 * the rod through `width / aspect * HANGER_GEOMETRY.hookY`. Every image has an explicit size. The darkening is the
 * picture's own silhouette (tintColor) over it, so it follows the garment's outline exactly.
 */
export const Hanger = memo(function Hanger({ width, garmentHeight, uri, aspect, mount = 'hanger', empty = 'bare', addLabel, dim = 0, dimColor = '#140C06', shadow = true, style }: HangerProps) {
  const c = useRoomColors();
  const hangerHeight = width / HANGER_GEOMETRY.aspect;
  const neck = hangerHeight * HANGER_GEOMETRY.neckY;
  const total = neck + garmentHeight;
  const print = Boolean(uri && !isCutout(uri));
  const hook = mount === 'hook' && uri && !print;
  const box = !uri ? null
    : print ? fitBox(aspect, width * 0.84, garmentHeight * 0.8)
    : hook ? fitBox(aspect, width * 0.74, garmentHeight * 0.5)
    // Shoulders as wide as the hanger: a cut-out with its sleeves is a little wider than the wood.
    : fitBox(aspect, width * GARMENT_SPAN, garmentHeight);
  const hookHeight = Math.round(hangerHeight * 0.46);
  const top = !box ? 0 : print ? hangerHeight * HANGER_GEOMETRY.clipY : hook ? hookHeight - Math.max(4, hookHeight * 0.12) : neck;
  const left = box ? (width - box.width) / 2 : 0;
  const dimmed = typeof dim !== 'number' || dim > 0;
  const shade = c.evening ? '#000000' : '#3A2614';
  return (
    <View pointerEvents="none" style={[{ width, height: total }, style]}>
      {box && shadow ? (
        // Lit from the upper left (the window by day, the lamp in the evening): the shadow falls right and down on the wall.
        <View style={{ position: 'absolute', left: left + box.width * 0.1, top: top + box.height * 0.07, width: box.width * 1.06, height: box.height * 1.0 }}>
          <SoftShadow width={box.width * 1.06} height={box.height * 1.0} color={shade} opacity={c.evening ? 0.6 : 0.3} />
        </View>
      ) : null}
      {hook ? (
        <View style={{ position: 'absolute', left: (width - hookHeight * 0.5) / 2, top: 0 }}>
          <SHook width={hookHeight * 0.5} height={hookHeight} />
        </View>
      ) : (
        <>
          <Image source={ROOM_IMAGES.hanger.source} fadeDuration={0} style={{ position: 'absolute', left: 0, top: 0, width, height: hangerHeight }} />
          {dimmed ? <Animated.Image source={ROOM_IMAGES.hanger.source} fadeDuration={0}
            style={{ position: 'absolute', left: 0, top: 0, width, height: hangerHeight, tintColor: dimColor, opacity: dim }} /> : null}
        </>
      )}
      {box && uri && print ? (
        <View style={{ position: 'absolute', left, top, width: box.width, height: box.height }}>
          <View style={[styles.card, { width: box.width, height: box.height }]}>
            <Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={{ width: box.width - 8, height: box.height - 8 }} />
            {dimmed ? <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: dimColor, opacity: dim }]} /> : null}
          </View>
          {/* Two brass clips hold the card's top edge to the hanger. */}
          {[0.16, 0.84].map(at => (
            <View key={at} style={[styles.clip, { left: box.width * at - 4, top: -9 }]}>
              <View style={styles.clipShine} />
            </View>
          ))}
        </View>
      ) : null}
      {box && uri && !print ? (
        <>
          <Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0}
            style={{ position: 'absolute', left, top, width: box.width, height: box.height }} />
          {dimmed ? <Animated.Image source={{ uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0}
            style={{ position: 'absolute', left, top, width: box.width, height: box.height, tintColor: dimColor, opacity: dim }} /> : null}
        </>
      ) : null}
      {!uri && empty === 'add' ? (
        // The place a garment will take, just under the hanger's arms.
        <View style={[styles.ghost, { left: width * 0.16, top: hangerHeight * 0.98, width: width * 0.68, height: Math.max(0, Math.min(garmentHeight - (hangerHeight * 0.98 - neck) - 4, width * 1.05)), borderColor: c.edge }]}>
          <Plus size={Math.round(width * 0.16)} strokeWidth={1.2} color={c.ink} />
          {addLabel ? <Text style={[font('regular'), styles.addLabel, { color: c.soft }]} numberOfLines={2}>{addLabel}</Text> : null}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { backgroundColor: ROOM.ivory, padding: 4, borderRadius: 1, overflow: 'hidden' },
  clip: { position: 'absolute', width: 8, height: 18, borderRadius: 1.5, backgroundColor: ROOM.brass, borderWidth: StyleSheet.hairlineWidth, borderColor: ROOM.brassDeep },
  clipShine: { position: 'absolute', left: 1.5, top: 1, width: 1.5, height: 14, backgroundColor: 'rgba(255,240,200,0.7)' },
  ghost: { position: 'absolute', borderWidth: 1, borderStyle: 'dashed', borderRadius: 2, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 6 },
  addLabel: { fontSize: 13, lineHeight: 17, textAlign: 'center' }
});
