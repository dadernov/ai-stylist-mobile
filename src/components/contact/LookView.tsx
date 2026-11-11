import { ReactNode, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Heart, Share, X } from 'lucide-react-native';
import { useT } from '../../constants/i18n';
import { OverlayOutlet } from '../OverlayHost';
import { MoreAction, MoreSheet } from '../stage/MoreSheet';
import { SquareButton } from '../stage/SquareButton';
import { StageBackdrop } from '../stage/StageBackdrop';
import { StageButton } from '../stage/StageButton';
import { useStageColors } from '../stage/tokens';
import { font, useReducedMotion } from '../studio/studio';
import { FRAME_ASPECT, frameStage, viewPictureHeight } from './contact';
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
          <SafeAreaView style={styles.fill} edges={['top', 'bottom', 'left', 'right']}>
            <Body {...props} />
            {props.children}
          </SafeAreaView>
        </StageBackdrop>
        <OverlayOutlet />
      </SafeAreaProvider>
    </Modal>
  );
}

function Body({ onClose, picture, number, name, line, lineAlert, message, primary, share, favourite, more, onPicture, pictureHint }: LookViewProps) {
  const t = useT();
  const c = useStageColors();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [moreOpen, setMoreOpen] = useState(false);
  const inner = Math.min(width, 700) - 40;
  // The picture's box is the photo's own height (top-aligned): the name and the actions follow it directly.
  const room = viewPictureHeight(height - insets.top - insets.bottom);
  const aspect = picture?.uri ? (picture.aspect || FRAME_ASPECT) : FRAME_ASPECT;
  const pictureHeight = frameStage(inner, room, aspect).photoHeight;
  return <>
    <View style={styles.bar}>
      <SquareButton icon={X} size={44} label={t('Закрыть')} onPress={onClose} />
    </View>
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {picture ? <FrameStage picture={picture} number={number} width={inner} height={pictureHeight} onPress={onPicture} accessibilityHint={pictureHint} /> : null}
      <Text accessibilityRole="header" style={[font('semibold'), styles.name, { color: c.ink }]} numberOfLines={2}>{name}</Text>
      {line ? (
        <View style={styles.lineRow}>
          {lineAlert ? <View style={[styles.dot, { backgroundColor: c.tally }]} /> : null}
          <Text style={[font('regular'), styles.line, { color: c.soft }]} numberOfLines={2}>{line}</Text>
        </View>
      ) : null}
      {primary ? <StageButton label={primary.label} onPress={primary.onPress} disabled={primary.disabled} style={styles.primary} /> : null}
      <View style={styles.row}>
        {share ? <SquareButton icon={Share} size={52} label={t('Поделиться')} onPress={share} /> : null}
        {favourite ? <SquareButton icon={Heart} size={52} label={t(favourite.saved ? 'В избранном' : 'Сохранить образ')} selected={favourite.saved} busy={favourite.busy}
          onPress={favourite.onPress} /> : null}
        {more.length ? <StageButton variant="secondary" label={t('Ещё')} onPress={() => setMoreOpen(true)} style={styles.grow} /> : null}
      </View>
      {message ? <View style={styles.message}>{message}</View> : null}
    </ScrollView>
    <MoreSheet visible={moreOpen} onClose={() => setMoreOpen(false)} title={name} actions={more} />
  </>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'flex-start', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 6 },
  content: { paddingHorizontal: 20, paddingBottom: 24, width: '100%', maxWidth: 700, alignSelf: 'center' },
  name: { fontSize: 22, lineHeight: 28, letterSpacing: -0.3, marginTop: 18 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  line: { flexShrink: 1, fontSize: 15, lineHeight: 21 },
  primary: { marginTop: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  grow: { flex: 1 },
  message: { marginTop: 10 }
});
