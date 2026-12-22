import { memo, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { ExitNumber, exitNumberMetrics } from '../stage/ExitNumber';
import { STAGE_IMAGES } from '../stage/images';
import { useStageColors } from '../stage/tokens';
import { useReducedMotion } from '../studio/studio';
import { Board } from '../lineup/Board';
import { frameStage, numberLeft } from './contact';

const NATIVE = Platform.OS !== 'web';
/** The shade laid on the photo's corner under the number (prepared alpha images, no blur): dark in the show, light in the studio. */
const CORNER = { show: STAGE_IMAGES.shadeCornerTopRightDark.source, studio: STAGE_IMAGES.shadeCornerTopRightLight.source };
/** A look with no photograph shows its board in this shape. */
export const PRINT_ASPECT = 0.8;

/** What the opened look shows: a photograph (a try-on), or a look's pieces as its board. */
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
  /** Full-bleed: the photograph as wide as it fits in `width` × `height`, at the top, no number and no room kept for one. */
  bleed?: boolean;
};

/** The picture's rect when it is full-bleed: as large as it fits whole, centred across, at the top. */
const bleedRect = (width: number, height: number, aspect: number) => {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : PRINT_ASPECT;
  const photoWidth = Math.round(Math.min(width, height * a));
  const photoHeight = Math.round(photoWidth / a);
  const photoLeft = Math.round((width - photoWidth) / 2);
  return { photoWidth, photoHeight, photoLeft, photoTop: 0, photoRight: photoLeft + photoWidth, digits: 0, numberWidth: 0 };
};

/**
 * The opened look: the photograph whole and large (a look without one: its board in a thin frame), its exit number huge
 * at the top-right corner, half over the photo's edge on a prepared shade. Another picture (before / after) cross-fades
 * (at once under reduced motion).
 */
export const FrameStage = memo(function FrameStage({ picture, number, width, height, onPress, accessibilityHint, bleed }: Props) {
  const c = useStageColors();
  const reduced = useReducedMotion();
  const aspect = picture.uri ? (picture.aspect || PRINT_ASPECT) : PRINT_ASPECT;
  const place = (w: number, h: number, a: number) => (bleed ? bleedRect(w, h, a) : frameStage(w, h, a));
  const s = place(width, height, aspect);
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
  const text = bleed ? '' : number || '';
  const m = exitNumberMetrics(text || '00', s.digits, s.numberWidth);
  const left = numberLeft(width, s.photoRight, m.width);
  const numberTop = s.photoTop - m.digitTop + Math.round(s.digits * 0.14);
  return (
    <View style={{ width, height }}>
      {previous ? <Picture picture={previous.picture} rect={place(width, height, previous.aspect)} bleed={bleed} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <AppPressable feedback={false} disabled={!onPress} accessibilityRole="imagebutton" accessibilityLabel={picture.label} accessibilityHint={accessibilityHint}
          onPress={onPress} style={{ position: 'absolute', left: s.photoLeft, top: s.photoTop, width: s.photoWidth, height: s.photoHeight }}>
          <Picture picture={picture} rect={{ ...s, photoLeft: 0, photoTop: 0 }} bleed={bleed} />
          {/* A photograph: a shade under the number on its corner only, as wide as the digits reach over it, and more. */}
          {picture.uri && text ? <Image source={c.show ? CORNER.show : CORNER.studio} resizeMode="stretch" fadeDuration={0} pointerEvents="none"
            style={{ position: 'absolute', right: 0, top: 0, width: Math.min(s.photoWidth, Math.max(0, s.photoRight - left) * 1.6 + 8), height: Math.min(s.photoHeight * 0.5, m.height * 1.7) }} /> : null}
        </AppPressable>
      </Animated.View>
      {text ? <ExitNumber value={text} height={s.digits} maxWidth={s.numberWidth} style={{ position: 'absolute', left, top: numberTop }} /> : null}
    </View>
  );
});

/** The picture itself in its rect: a photo shown whole, or the look's board in a thin frame. */
function Picture({ picture, rect, bleed }: { picture: StagePicture; rect: { photoLeft: number; photoTop: number; photoWidth: number; photoHeight: number }; bleed?: boolean }) {
  const c = useStageColors();
  const box = { position: 'absolute' as const, left: rect.photoLeft, top: rect.photoTop, width: rect.photoWidth, height: rect.photoHeight };
  if (picture.uri) {
    return <Image source={{ uri: picture.uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={[box, bleed ? { backgroundColor: c.ground } : styles.photo]} />;
  }
  // No try-on: the look's board (the line-up's and the card's), in the same frame a photograph has.
  const inset = 8;
  return (
    <View style={[box, styles.print, bleed && styles.bleedPrint, { backgroundColor: c.show ? c.ground : c.surface, borderColor: c.line }]}>
      <View style={{ position: 'absolute', left: inset, top: inset }}>
        <Board items={picture.items} width={rect.photoWidth - inset * 2} height={rect.photoHeight - inset * 2} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { backgroundColor: '#0B0B0C' },
  print: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderRadius: 2 },
  // Full-bleed, a board has no frame either: only a hairline under it.
  bleedPrint: { borderWidth: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: 0 }
});
