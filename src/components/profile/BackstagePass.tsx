import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { FONTS } from '../../constants/theme';
import { useLanguage, useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { ExitNumber, formatExit } from '../stage/ExitNumber';
import { noteJoin, ShowNote } from '../stage/ShowNote';
import { titleBox } from '../stage/StageTitle';
import { StageColors, stageColors } from '../stage/tokens';
import { display, fitLines, font, mono, useReducedMotion } from '../studio/studio';
import { useImageAspect } from '../studio/useImageAspect';
import { ruPlural } from '../wardrobe/collection';
import { barcodeBars, nameFit, passGeometry, portraitCrop } from './pass';

const NATIVE = Platform.OS !== 'web';
/** How the pass hangs at rest (degrees, clockwise), and where its swing starts when the screen opens. */
const REST = -1.4;
const SWING_FROM = 5;
/** The clip between the strap's end and the slot punched in the pass. */
const CLIP_HEIGHT = 30;
const SLOT_TOP = 12;
const SLOT_HEIGHT = 9;
/** The strap: two lengths of webbing coming down from above the screen into the clip. */
const STRAP_WIDTH = 15;
const STRAP_SPREAD_TOP = 46;
const STRAP_SPREAD_END = 8;
const CORNER = 7;

export type BackstagePassProps = {
  /** The name set in display capitals, and the login under the barcode. */
  name: string;
  login: string;
  /** The try-on photo: the credential portrait (cropped to the head and shoulders); none shows a silhouette and «+ фото». */
  portraitUri?: string;
  onPortraitPress: () => void;
  /** Finished try-ons (each is an exit); null while the journal is still being read. */
  exits: number | null;
  /** Looks kept in the favourites. */
  favorites: number;
  season: string;
  /** Where the screen starts above the pass (the status bar): the strap comes down from beyond it. */
  topInset: number;
  screenWidth: number;
  show: boolean;
};

/**
 * The backstage pass: a laminated show credential hanging on a lanyard. The strap comes down from the top edge of the
 * screen into a clip through the punched slot; the pass hangs a little tilted with a hard shadow on the light behind it
 * (in the studio: white on the cyclorama with a soft one). On it: the red stripe, «TRYLOOK · ЗА КУЛИСЫ», the try-on photo
 * as the portrait, the number of finished try-ons in display figures, the name in display capitals, the role, a barcode
 * drawn from the login and the access line. It swings once and settles when the screen opens (not under reduced motion).
 */
export const BackstagePass = memo(function BackstagePass({ name, login, portraitUri, onPortraitPress, exits, favorites, season, topInset, screenWidth, show }: BackstagePassProps) {
  const t = useT();
  const { lang } = useLanguage();
  const reduced = useReducedMotion();
  const c = stageColors(show);
  const g = passGeometry(screenWidth);
  const fit = nameFit(name, g.inner, g.nameMax, 13);
  // The pass and its clip turn about the strap's end: measured once laid out, then the swing starts.
  const [hangHeight, setHangHeight] = useState(0);
  const angle = useRef(new Animated.Value(reduced ? REST : SWING_FROM)).current;
  const swung = useRef(false);
  useEffect(() => {
    if (!hangHeight || swung.current) return;
    swung.current = true;
    if (reduced) { angle.setValue(REST); return; }
    const run = Animated.spring(angle, { toValue: REST, stiffness: 55, damping: 3.6, mass: 1, useNativeDriver: NATIVE });
    run.start();
    return () => run.stop();
  }, [hangHeight, reduced, angle]);
  useEffect(() => { if (reduced) angle.setValue(REST); }, [reduced, angle]);
  const rotate = angle.interpolate({ inputRange: [-10, 10], outputRange: ['-10deg', '10deg'] });
  const hang = hangHeight ? [{ translateY: -hangHeight / 2 }, { rotate }, { translateY: hangHeight / 2 }] : [{ rotate: `${REST}deg` }];

  const strapTop = topInset + 120;
  const hasExits = exits !== null && exits > 0;
  const label = exits === null ? '' : hasExits ? exitLabel(t, exits, lang) : t('первый выход впереди');
  const numberHeight = Math.min(Math.round(g.portraitHeight * 0.56), 86);

  return (
    <View style={[styles.hanger, { width: screenWidth, paddingTop: 2 }]}>
      <Lanyard width={screenWidth} height={strapTop} show={show} />
      <Animated.View onLayout={event => { const h = Math.round(event.nativeEvent.layout.height); if (h && h !== hangHeight) setHangHeight(h); }}
        style={{ width: g.width, transform: hang }}>
        <View style={{ height: CLIP_HEIGHT }} />
        <View>
          {/* The hard shadow of the one light on what is behind (the show); the studio's is soft. */}
          {show ? <View pointerEvents="none" style={[styles.hardShadow, { borderRadius: CORNER }]} /> : null}
          <View style={[styles.face, { borderRadius: CORNER, backgroundColor: show ? '#18181B' : '#FBFAF8', padding: g.pad, paddingTop: g.pad + 18 },
            show ? styles.faceShow : styles.faceStudio]}>
            <Laminate width={g.width} show={show} />
            <View pointerEvents="none" style={[styles.stripe, { backgroundColor: c.tally, borderTopLeftRadius: CORNER, borderTopRightRadius: CORNER }]} />
            <View pointerEvents="none" style={[styles.slot, { backgroundColor: c.ground, borderColor: show ? 'rgba(0,0,0,0.9)' : 'rgba(12,12,13,0.22)', left: (g.width - 46) / 2 }]} />

            <View style={styles.header}>
              <ShowNote tone="ink" color={c.ink} style={styles.headerNote}>{noteJoin('TryLook', t('За кулисы'))}</ShowNote>
              <ShowNote color={c.soft}>{season}</ShowNote>
            </View>

            <View style={[styles.row, { gap: g.inner - g.portraitWidth - g.columnWidth }]}>
              <Portrait uri={portraitUri} width={g.portraitWidth} height={g.portraitHeight} c={c} onPress={onPortraitPress} />
              <View style={[styles.column, { width: g.columnWidth, height: g.portraitHeight }]}>
                <View accessible accessibilityLabel={exits === null ? undefined : hasExits ? `${exits} ${label}` : label}>
                  {exits === null ? <View style={{ height: numberHeight }} />
                    : <ExitNumber value={hasExits ? formatExit(exits) : '01'} outline={!hasExits} height={numberHeight} maxWidth={g.columnWidth} color={c.ink} />}
                </View>
                <View style={styles.numberText}>
                  {label ? <Text style={[font('semibold'), styles.numberLabel, { color: c.ink }]} numberOfLines={2}>{label}</Text> : null}
                  <ShowNote color={c.soft} numberOfLines={1}>{t('В избранном · {n}', { n: favorites })}</ShowNote>
                </View>
              </View>
            </View>

            <Text accessibilityRole="header" allowFontScaling={false}
              style={[display(900), styles.name, titleBox(fit.fontSize), { lineHeight: Math.round(fit.fontSize * (fit.lines > 1 ? 1 : 0.96)), letterSpacing: fit.fontSize * -0.02, color: c.ink }]}
              {...fitLines(name, 2, 0.6)}>{name}</Text>
            <ShowNote tone="ink" color={c.ink} size={11} style={styles.role}>{t('Модель')}</ShowNote>

            <View style={[styles.rule, { backgroundColor: c.line }]} />
            <Barcode seed={login} width={g.inner} ink={c.ink} />
            <View style={styles.foot}>
              <Text style={[mono(400), styles.login, { color: c.soft }]} numberOfLines={1}>{login}</Text>
              <ShowNote tally tone="ink" color={c.ink}>{t('Проход всюду')}</ShowNote>
            </View>
          </View>
        </View>
        <Clip width={g.width} show={show} />
      </Animated.View>
    </View>
  );
});

/** «12 выходов на подиум»: the label after the number, in the plural the count takes. */
function exitLabel(t: (key: string) => string, n: number, lang: string) {
  // Russian has three forms; English and Chinese one beyond one.
  const form = lang === 'ru' ? ruPlural(n) : n === 1 ? 'one' : 'many';
  return t(form === 'one' ? 'выход на подиум' : form === 'few' ? 'выхода на подиум' : 'выходов на подиум');
}

/** The credential portrait: the try-on photo cut to the head and shoulders, in a hairline frame; none: a silhouette. */
function Portrait({ uri, width, height, c, onPress }: { uri?: string; width: number; height: number; c: StageColors; onPress: () => void }) {
  const t = useT();
  const aspect = useImageAspect(uri);
  const inset = 3;
  const w = width - inset * 2, h = height - inset * 2;
  const crop = portraitCrop(aspect, w, h);
  return (
    <AppPressable onPress={onPress} accessibilityRole={uri ? 'imagebutton' : 'button'} accessibilityLabel={t(uri ? 'Фото для примерки' : '+ Добавить фото модели')}
      style={[styles.portrait, { width, height, borderColor: uri ? c.line : c.edge }]}>
      <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: c.show ? '#0E0E10' : '#ECEBE7' }}>
        {uri ? (
          aspect === undefined ? null : <Image source={{ uri }} resizeMode="stretch" fadeDuration={0} accessibilityLabel={t('Фото профиля')}
            style={{ position: 'absolute', left: crop.left, top: crop.top, width: crop.width, height: crop.height }} />
        ) : (
          <View style={styles.silhouette}>
            <Svg width={w * 0.7} height={h * 0.62} viewBox="0 0 70 62">
              <Circle cx={35} cy={18} r={12} fill={c.faint} opacity={0.55} />
              <Path d="M8 62 C8 42 20 34 35 34 C50 34 62 42 62 62 Z" fill={c.faint} opacity={0.55} />
            </Svg>
            <Text style={[mono(500), styles.addPhoto, { color: c.ink }]}>{t('+ фото')}</Text>
          </View>
        )}
      </View>
    </AppPressable>
  );
}

/** Thin bars drawn from the login: the pass's barcode (decorative, the same for the same login). */
const Barcode = memo(function Barcode({ seed, width, ink }: { seed: string; width: number; ink: string }) {
  const bars = useMemo(() => barcodeBars(seed, Math.floor(width)), [seed, width]);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width, height: 30 }}>
      <Svg width={width} height={30}>
        {bars.map((bar, i) => <Rect key={i} x={bar.x} y={0} width={bar.w} height={i < 2 || i >= bars.length - 2 ? 30 : 26} fill={ink} />)}
      </Svg>
    </View>
  );
});

/** The lamination: a soft gloss running across the pass, and the light catching its top edge. */
function Laminate({ width, show }: { width: number; show: boolean }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: CORNER, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="pass-ground" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={show ? '#202024' : '#FFFFFF'} />
            <Stop offset="1" stopColor={show ? '#121214' : '#F4F3EF'} />
          </LinearGradient>
          <LinearGradient id="pass-gloss" x1="0" y1="0" x2="1" y2="0.62">
            <Stop offset="0.18" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="0.34" stopColor="#FFFFFF" stopOpacity={show ? 0.075 : 0.9} />
            <Stop offset="0.52" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill="url(#pass-ground)" />
        <Rect x={0} y={0} width="100%" height="100%" fill="url(#pass-gloss)" />
      </Svg>
      <View style={[styles.edgeLight, { width, backgroundColor: show ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,1)' }]} />
      <View style={[StyleSheet.absoluteFill, { borderRadius: CORNER, borderWidth: StyleSheet.hairlineWidth, borderColor: show ? 'rgba(242,240,235,0.12)' : 'rgba(12,12,13,0.10)' }]} />
    </View>
  );
}

/** The lanyard: two lengths of printed webbing from above the screen's top edge, meeting at the clip. */
const Lanyard = memo(function Lanyard({ width, height, show }: { width: number; height: number; show: boolean }) {
  const cx = width / 2;
  const fill = show ? '#2B2B30' : '#0C0C0D';
  const seam = show ? 'rgba(242,240,235,0.16)' : 'rgba(242,240,235,0.22)';
  const print = show ? 'rgba(242,240,235,0.42)' : 'rgba(242,240,235,0.62)';
  const strap = (side: -1 | 1) => {
    const x0 = cx + side * STRAP_SPREAD_TOP, x1 = cx + side * STRAP_SPREAD_END;
    const dx = x1 - x0, dy = height, len = Math.hypot(dx, dy);
    const nx = (-dy / len) * (STRAP_WIDTH / 2), ny = (dx / len) * (STRAP_WIDTH / 2);
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const words = Array.from({ length: Math.ceil(len / 64) + 1 }, (_, i) => i);
    return (
      <G key={side}>
        <Path d={`M${x0 + nx} ${0 + ny} L${x1 + nx} ${height + ny} L${x1 - nx} ${height - ny} L${x0 - nx} ${0 - ny} Z`} fill={fill} />
        <Path d={`M${x0 + nx * 0.72} ${ny * 0.72} L${x1 + nx * 0.72} ${height + ny * 0.72} M${x0 - nx * 0.72} ${-ny * 0.72} L${x1 - nx * 0.72} ${height - ny * 0.72}`}
          stroke={seam} strokeWidth={0.6} strokeDasharray="2 2" />
        <G transform={`translate(${x0} ${0}) rotate(${deg})`}>
          {words.map(i => (
            <SvgText key={i} x={i * 64 - ((height * 0.37) % 64)} y={2.6} fontFamily={FONTS.monoMedium} fontSize={7.5} letterSpacing={1.6} fill={print}>TRYLOOK</SvgText>
          ))}
        </G>
      </G>
    );
  };
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: 0, top: -height + 2, width, height }}>
      <Svg width={width} height={height}>
        {strap(-1)}
        {strap(1)}
      </Svg>
    </View>
  );
});

/** The metal at the strap's end: a crimp, a swivel and the hook threaded through the pass's slot. */
function Clip({ width, show }: { width: number; show: boolean }) {
  const w = 40;
  const slotMiddle = CLIP_HEIGHT + SLOT_TOP + SLOT_HEIGHT / 2;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: (width - w) / 2, top: -2, width: w, height: slotMiddle + 4 }}>
      <Svg width={w} height={slotMiddle + 4}>
        <Defs>
          <LinearGradient id="clip-metal" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={show ? '#5E5E63' : '#6A6A70'} />
            <Stop offset="0.35" stopColor="#E9E9EC" />
            <Stop offset="0.55" stopColor="#8D8D93" />
            <Stop offset="0.8" stopColor="#D4D4D8" />
            <Stop offset="1" stopColor={show ? '#55555A' : '#626268'} />
          </LinearGradient>
        </Defs>
        <Path d={`M13 ${17} h14 a6 6 0 0 1 6 6 v${slotMiddle - 26} a3 3 0 0 1 -3 3 h-20 a3 3 0 0 1 -3 -3 v${-(slotMiddle - 26)} a6 6 0 0 1 6 -6 z`}
          fill="none" stroke="url(#clip-metal)" strokeWidth={2.6} />
        <Rect x={16.5} y={9} width={7} height={9} rx={1.5} fill="url(#clip-metal)" />
        <Rect x={7} y={0} width={26} height={11} rx={1.5} fill="url(#clip-metal)" />
        <Rect x={7} y={3.5} width={26} height={0.8} fill="rgba(0,0,0,0.28)" />
        <Rect x={7} y={7} width={26} height={0.8} fill="rgba(0,0,0,0.28)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  hanger: { alignItems: 'center' },
  hardShadow: { position: 'absolute', left: 12, top: 18, right: -12, bottom: -18, backgroundColor: 'rgba(0,0,0,0.78)' },
  face: { overflow: 'visible' },
  faceShow: { shadowColor: '#000000', shadowOpacity: 0.5, shadowRadius: 22, shadowOffset: { width: 0, height: 16 }, elevation: 10 },
  faceStudio: { shadowColor: '#000000', shadowOpacity: 0.16, shadowRadius: 22, shadowOffset: { width: 0, height: 16 }, elevation: 8 },
  edgeLight: { position: 'absolute', left: 0, top: 3, height: StyleSheet.hairlineWidth },
  stripe: { position: 'absolute', left: 0, right: 0, top: 0, height: 3 },
  slot: { position: 'absolute', top: SLOT_TOP, width: 46, height: SLOT_HEIGHT, borderRadius: SLOT_HEIGHT / 2, borderTopWidth: 1.5 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 },
  headerNote: { flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { justifyContent: 'space-between' },
  numberText: { gap: 6 },
  numberLabel: { fontSize: 14, lineHeight: 18, letterSpacing: -0.1, flexShrink: 1 },
  portrait: { borderWidth: 1, padding: 2, borderRadius: 1 },
  silhouette: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  addPhoto: { position: 'absolute', top: 10, fontSize: 10, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase' },
  name: { textTransform: 'uppercase', marginTop: 12, alignSelf: 'stretch' },
  role: { marginTop: 2 },
  rule: { height: StyleSheet.hairlineWidth, marginTop: 14, marginBottom: 12 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 8 },
  login: { flexShrink: 1, fontSize: 10, lineHeight: 14, letterSpacing: 2 }
});
