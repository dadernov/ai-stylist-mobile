import { memo, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { ExitNumber, exitNumberMetrics } from '../stage/ExitNumber';
import { STAGE_IMAGES } from '../stage/images';
import { useStageColors } from '../stage/tokens';
import { useReducedMotion } from '../studio/studio';
import { Figure } from '../lineup/Figure';
import { frameStage, numberLeft } from './contact';

const NATIVE = Platform.OS !== 'web';
/** The shade laid on the photo's corner under the number (prepared alpha images, no blur): dark in the show, light in the studio. */
const CORNER = { show: STAGE_IMAGES.shadeCornerTopRightDark.source, studio: STAGE_IMAGES.shadeCornerTopRightLight.source };
/** The ground of a look with no photograph: the studio's light print, the same in both lights (a contact print). */
export const PRINT_GROUND = '#EDECE8';
/** A look with no photograph is printed in this shape. */
export const PRINT_ASPECT = 0.8;
/** The ink of what is printed on that ground. */
const PRINT_INK = '#0C0C0D';

/** What the opened look shows: a photograph (a try-on), or a look's pieces standing as a figure on a print. */
export type StagePicture = { key: string; uri?: string | null; items: WardrobeItem[]; aspect?: number | null; label: string };

type Props = {
  picture: StagePicture;
  /** The exit number as shown (stage/exits), huge at the photo's top-right corner, over its edge; none for a look never tried on. */
  number?: string | null;
  width: number;
  height: number;
  /** A tap on the picture: the photo full screen, or the look's details. */
  onPress?: () => void;
  accessibilityHint?: string;
};

/**
 * The opened look: the photograph whole and large (a look without one: its figure on a light print), its exit number huge
 * at the top-right corner, half over the photo's edge on a prepared shade. Another picture (before / after) cross-fades
 * (at once under reduced motion).
 */
export const FrameStage = memo(function FrameStage({ picture, number, width, height, onPress, accessibilityHint }: Props) {
  const c = useStageColors();
  const reduced = useReducedMotion();
  const aspect = picture.uri ? (picture.aspect || PRINT_ASPECT) : PRINT_ASPECT;
  const s = frameStage(width, height, aspect);
  // The picture before stays under the new one while it fades in (set before the frame is painted: no flash).
  const [previous, setPrevious] = useState<{ picture: StagePicture; aspect: number } | null>(null);
  const shown = useRef({ picture, aspect });
  const fade = useRef(new Animated.Value(1)).current;
  useLayoutEffect(() => {
    const last = shown.current;
    shown.current = { picture, aspect };
    if (last.picture.key === picture.key && last.picture.uri === picture.uri) return;
    if (reduced) { setPrevious(null); fade.setValue(1); return; }
    setPrevious(last);
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 240, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start(({ finished }) => { if (finished) setPrevious(null); });
  }, [picture.key, picture.uri, aspect, reduced]);
  const text = number || '';
  const m = exitNumberMetrics(text || '00', s.digits, s.numberWidth);
  const left = numberLeft(width, s.photoRight, m.width);
  const numberTop = s.photoTop - m.digitTop + Math.round(s.digits * 0.14);
  return (
    <View style={{ width, height }}>
      {previous ? <Picture picture={previous.picture} rect={frameStage(width, height, previous.aspect)} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <AppPressable feedback={false} disabled={!onPress} accessibilityRole="imagebutton" accessibilityLabel={picture.label} accessibilityHint={accessibilityHint}
          onPress={onPress} style={{ position: 'absolute', left: s.photoLeft, top: s.photoTop, width: s.photoWidth, height: s.photoHeight }}>
          <Picture picture={picture} rect={{ ...s, photoLeft: 0, photoTop: 0 }} />
          {/* A photograph: a shade under the number on its corner only, as wide as the digits reach over it, and more. */}
          {picture.uri && text ? <Image source={c.show ? CORNER.show : CORNER.studio} resizeMode="stretch" fadeDuration={0} pointerEvents="none"
            style={{ position: 'absolute', right: 0, top: 0, width: Math.min(s.photoWidth, Math.max(0, s.photoRight - left) * 1.6 + 8), height: Math.min(s.photoHeight * 0.5, m.height * 1.7) }} /> : null}
        </AppPressable>
      </Animated.View>
      {text ? <ExitNumber value={text} height={s.digits} maxWidth={s.numberWidth} style={{ position: 'absolute', left, top: numberTop }} /> : null}
      {/* A light print in the show: where the number crosses onto it, it turns the print's ink (no shade on a print). */}
      {text && !picture.uri && c.show ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: s.photoLeft, top: s.photoTop, width: s.photoWidth, height: s.photoHeight, overflow: 'hidden' }}>
          <ExitNumber value={text} height={s.digits} maxWidth={s.numberWidth} color={PRINT_INK} style={{ position: 'absolute', left: left - s.photoLeft, top: numberTop - s.photoTop }} />
        </View>
      ) : null}
    </View>
  );
});

/** The picture itself in its rect: a photo shown whole, or the figure on its print. */
function Picture({ picture, rect }: { picture: StagePicture; rect: { photoLeft: number; photoTop: number; photoWidth: number; photoHeight: number } }) {
  const c = useStageColors();
  const box = { position: 'absolute' as const, left: rect.photoLeft, top: rect.photoTop, width: rect.photoWidth, height: rect.photoHeight };
  if (picture.uri) {
    return <Image source={{ uri: picture.uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={[box, styles.photo]} />;
  }
  const inset = Math.round(rect.photoWidth * 0.08);
  return (
    <View style={[box, styles.print, { borderColor: c.show ? 'transparent' : c.line }]}>
      <View style={{ position: 'absolute', left: inset, top: inset, width: rect.photoWidth - inset * 2, height: rect.photoHeight - inset * 2 - 6 }}>
        <Figure items={picture.items} width={rect.photoWidth - inset * 2} height={rect.photoHeight - inset * 2 - 6} light="studio" lit />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { backgroundColor: '#0B0B0C' },
  print: { backgroundColor: PRINT_GROUND, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth }
});
