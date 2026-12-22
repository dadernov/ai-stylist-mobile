import { ReactNode, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Heart, Share, X } from 'lucide-react-native';
import { PhotoButton } from '../ResultKit';
import { PhotoShade } from '../stage/PhotoShade';
import { useT } from '../../constants/i18n';
import { OverlayOutlet } from '../OverlayHost';
import { MoreAction, MoreSheet } from '../stage/MoreSheet';
import { SquareButton } from '../stage/SquareButton';
import { StageBackdrop } from '../stage/StageBackdrop';
import { StageButton } from '../stage/StageButton';
import { useStageColors } from '../stage/tokens';
import { font, useReducedMotion } from '../studio/studio';
import { FRAME_ASPECT } from './contact';
import { FrameStage, StagePicture } from './FrameStage';

export type LookViewProps = {
  visible: boolean;
  onClose: () => void;
  picture: StagePicture | null;
  /** The exit number as shown (stage/exits): huge at the photo's corner. None for a look never tried on. */
  number?: string | null;
  name: string;
  /** One plain line under the name: when it was tried on, how many pieces, what is happening to it. */
  line?: string;
  /** The line says something went wrong: the red dot before it. */
  lineAlert?: boolean;
  /** Said under the actions: a save's note, an error in words. */
  message?: ReactNode;
  /** The one main action: «Примерить снова» / «Примерить». */
  primary?: { label: string; onPress: () => void; disabled?: boolean } | null;
  share?: (() => void) | null;
  /** The heart: kept in the favourites (filled) or not. */
  favourite?: { saved: boolean; busy?: boolean; onPress: () => void } | null;
  /** «Ещё»: every other action, as labelled rows. */
  more: MoreAction[];
  /** A tap on the picture: the photo full screen, or the look's pieces. */
  onPicture?: () => void;
  pictureHint?: string;
  /** Sheets and viewers opened from here: drawn inside this window (iOS shows a window only from the one on top). */
  children?: ReactNode;
};

/**
 * An opened look, full screen: the photograph large with its exit number huge at the corner (the signature), the name, one
 * plain line, then one primary action, and a row of share, the heart and «Ещё» (every other action as a labelled row).
 */
export function LookView(props: LookViewProps) {
  const reduced = useReducedMotion();
  return (
    <Modal visible={props.visible} presentationStyle="fullScreen" animationType={reduced ? 'none' : 'slide'} onRequestClose={props.onClose}>
      {/* Native modals need a provider in their own window to measure system insets. */}
      <SafeAreaProvider style={styles.fill}>
        <StageBackdrop light="none">
          {/* The photo runs up under the status bar: only the sides and the foot keep the safe area. */}
          <SafeAreaView style={styles.fill} edges={['bottom', 'left', 'right']}>
            <Body {...props} />
            {props.children}
          </SafeAreaView>
        </StageBackdrop>
        <OverlayOutlet />
      </SafeAreaProvider>
    </Modal>
  );
}

/** Under the picture: the primary, the row of share / heart / «Ещё», and their gaps. */
const ACTIONS_ROOM = 18 + 52 + 8 + 52 + 20;

function Body({ onClose, picture, number, name, line, lineAlert, message, primary, share, favourite, more, onPicture, pictureHint }: LookViewProps) {
  const t = useT();
  const c = useStageColors();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [moreOpen, setMoreOpen] = useState(false);
  const wide = Math.min(width, 700);
  // A photograph full-bleed from the very top, as large as leaves the actions in view; a board keeps its portrait.
  const room = Math.max(260, height - insets.bottom - ACTIONS_ROOM);
  const aspect = picture?.uri ? (picture.aspect || FRAME_ASPECT) : FRAME_ASPECT;
  // A board is no photograph: it stands under the close button, not under the status bar.
  const boardTop = picture && !picture.uri ? insets.top + 58 : 0;
  const pictureHeight = Math.round(Math.min(wide / aspect, room - boardTop));
  const caption = (
    <View style={styles.caption} accessible accessibilityLabel={[number ? t('Образ {n}', { n: number }) : '', name, line].filter(Boolean).join('. ')}>
      <Text accessibilityRole="header" style={[font('semibold'), styles.name, { color: c.ink }]} numberOfLines={2}>{name}</Text>
      {line ? (
        <View style={styles.lineRow}>
          {lineAlert ? <View style={[styles.dot, { backgroundColor: c.tally }]} /> : null}
          <Text style={[font('regular'), styles.line, { color: c.soft }]} numberOfLines={2}>{line}</Text>
        </View>
      ) : null}
    </View>
  );
  return <>
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {picture ? (
        <View style={{ width: wide, height: pictureHeight, alignSelf: 'center', marginTop: boardTop }}>
          <FrameStage bleed picture={picture} width={wide} height={pictureHeight} onPress={onPicture} accessibilityHint={pictureHint} />
          {/* The status bar over a light photo, and the name on a soft shade at its foot (no frame, no number). */}
          {picture.uri ? <>
            <PhotoShade edge="top" style={{ top: 0, height: insets.top + 64 }} />
            <PhotoShade edge="bottom" style={{ bottom: 0, height: Math.min(220, Math.round(pictureHeight * 0.42)) }} />
            <View pointerEvents="none" style={styles.onFoot}>{caption}</View>
          </> : null}
        </View>
      ) : null}
      {/* A look without a photograph: its board above, the name under it. */}
      {!picture ? <View style={[styles.gutters, { paddingTop: insets.top + 60 }]}>{caption}</View> : !picture.uri ? <View style={[styles.gutters, styles.under]}>{caption}</View> : null}
      <View style={styles.gutters}>
        {primary ? <StageButton label={primary.label} onPress={primary.onPress} disabled={primary.disabled} style={styles.primary} /> : null}
        <View style={styles.row}>
          {share ? <SquareButton icon={Share} size={52} label={t('Поделиться')} onPress={share} /> : null}
          {favourite ? <SquareButton icon={Heart} size={52} label={t(favourite.saved ? 'В избранном' : 'В избранное')} selected={favourite.saved} busy={favourite.busy}
            onPress={favourite.onPress} /> : null}
          {more.length ? <StageButton variant="secondary" label={t('Ещё')} onPress={() => setMoreOpen(true)} style={styles.grow} /> : null}
        </View>
        {message ? <View style={styles.message}>{message}</View> : null}
      </View>
    </ScrollView>
    <View style={[styles.bar, { top: insets.top + 6 }]}>
      <PhotoButton icon={X} a11y={t('Закрыть')} onPress={onClose} />
    </View>
    <MoreSheet visible={moreOpen} onClose={() => setMoreOpen(false)} title={name} actions={more} />
  </>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { position: 'absolute', left: 20 },
  content: { paddingBottom: 24, width: '100%', maxWidth: 700, alignSelf: 'center' },
  gutters: { paddingHorizontal: 20 },
  under: { paddingTop: 16 },
  onFoot: { position: 'absolute', left: 20, right: 20, bottom: 14 },
  caption: { gap: 4 },
  name: { fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  line: { flexShrink: 1, fontSize: 15, lineHeight: 20 },
  primary: { marginTop: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  grow: { flex: 1 },
  message: { marginTop: 10 }
});
