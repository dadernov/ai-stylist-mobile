import { memo, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { AppPressable } from '../AppPressable';
import { usePalette } from '../kit/palette';
import { useReducedMotion } from '../kit/motion';
import { Board } from '../board/Board';

const NATIVE = Platform.OS !== 'web';
/** A board keeps the screen's side margins; a photograph runs edge to edge. */
const GUTTER = 20;
/** A look with no photograph shows its board in this shape. */
export const PRINT_ASPECT = 0.8;

/** What the opened look shows: a photograph (a try-on), or a look's pieces as its board. */
export type StagePicture = { key: string; uri?: string | null; items: WardrobeItem[]; aspect?: number | null; label: string };

type Props = {
  picture: StagePicture;
  width: number;
  height: number;
  /** A tap on the picture: the photo full screen, or the look's details. */
  onPress?: () => void;
  accessibilityHint?: string;
};

/** The picture's rect when it is shown: as large as it fits whole, centred across, at the top. */
const pictureRect = (width: number, height: number, aspect: number) => {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : PRINT_ASPECT;
  const photoWidth = Math.round(Math.min(width, height * a));
  const photoHeight = Math.round(photoWidth / a);
  const photoLeft = Math.round((width - photoWidth) / 2);
  return { photoWidth, photoHeight, photoLeft, photoTop: 0 };
};

/** The opened look: the photograph whole and large, or its board. Another picture (before / after) cross-fades. */
export const LookPicture = memo(function LookPicture({ picture, width, height, onPress, accessibilityHint }: Props) {
  const reduced = useReducedMotion();
  const aspect = picture.uri ? (picture.aspect || PRINT_ASPECT) : PRINT_ASPECT;
  const s = pictureRect(width, height, aspect);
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
  return (
    <View style={{ width, height }}>
      {previous ? <Picture picture={previous.picture} rect={pictureRect(width, height, previous.aspect)} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <AppPressable feedback={false} disabled={!onPress} accessibilityRole="imagebutton" accessibilityLabel={picture.label} accessibilityHint={accessibilityHint}
          onPress={onPress} style={{ position: 'absolute', left: s.photoLeft, top: s.photoTop, width: s.photoWidth, height: s.photoHeight }}>
          <Picture picture={picture} rect={{ ...s, photoLeft: 0, photoTop: 0 }} />
        </AppPressable>
      </Animated.View>
    </View>
  );
});

/** The picture itself in its rect: a photo shown whole, or the look's board. */
function Picture({ picture, rect }: { picture: StagePicture; rect: { photoLeft: number; photoTop: number; photoWidth: number; photoHeight: number } }) {
  const c = usePalette();
  const box = { position: 'absolute' as const, left: rect.photoLeft, top: rect.photoTop, width: rect.photoWidth, height: rect.photoHeight };
  if (picture.uri) return <Image source={{ uri: picture.uri }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} style={[box, { backgroundColor: c.ground }]} />;
  return <View style={box}><View style={{ marginHorizontal: GUTTER }}><Board items={picture.items} width={rect.photoWidth - GUTTER * 2} height={rect.photoHeight} /></View></View>;
}
