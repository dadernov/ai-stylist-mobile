import { ReactNode, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, Check, Download, Heart, Share, X } from 'lucide-react-native';
import { PhotoShade } from '../kit/PhotoShade';
import { PieceStrip, STRIP_H } from '../kit/PieceStrip';
import { MoreAction, MoreSheet } from '../kit/MoreSheet';
import { IconButton } from '../kit/IconButton';
import { Backdrop } from '../kit/Backdrop';
import { Button } from '../kit/Button';
import { usePalette } from '../kit/palette';
import { TYPE } from '../../constants/theme';
import { display, font } from '../kit/text';
import { useReducedMotion } from '../kit/motion';
import { useT } from '../../constants/i18n';
import { OverlayOutlet } from '../OverlayHost';
import { AppPressable } from '../AppPressable';
import { FRAME_ASPECT } from './grid';
import { LookPicture, StagePicture } from './LookPicture';
import { PhotoCompare } from '../ResultKit';

export type LookViewProps = {
  visible: boolean;
  onClose: () => void;
  picture: StagePicture | null;
  name: string;
  /** One plain line under the name: when it was tried on, how many pieces, what is happening to it. */
  line?: string;
  /** The line says something went wrong: the alert mark before it. */
  lineAlert?: boolean;
  /** Said under the actions: a save's note, an error in words. */
  message?: ReactNode;
  /** «Скачать»: with a photograph, the main action; the try-on again stands beside it. */
  download?: { saved: boolean; busy: boolean; onPress: () => void } | null;
  /** «До | После» over the name, when the photo the look was made from is on record. */
  compare?: { before: boolean; onChange: (before: boolean) => void } | null;
  /** «Примерить снова» / «Примерить»: the main action of a look with no photograph. */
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
 * An opened look, full screen: the photograph large, the name, one plain line, then «Скачать» and «Примерить снова»
 * as on a fresh result (a look with no photograph: «Примерить»), and a row of share, the heart and «Ещё» (every other action as a labelled row).
 */
export function LookView(props: LookViewProps) {
  const reduced = useReducedMotion();
  return (
    <Modal visible={props.visible} presentationStyle="fullScreen" animationType={reduced ? 'none' : 'slide'} onRequestClose={props.onClose}>
      {/* Native modals need a provider in their own window to measure system insets. */}
      <SafeAreaProvider style={styles.fill}>
        <Backdrop>
          {/* The photo runs up under the status bar: only the sides and the foot keep the safe area. */}
          <SafeAreaView style={styles.fill} edges={['bottom', 'left', 'right']}>
            <Body {...props} />
            {props.children}
          </SafeAreaView>
        </Backdrop>
        <OverlayOutlet />
      </SafeAreaProvider>
    </Modal>
  );
}

/** Under the picture: the primary, the row of share / heart / «Ещё», and their gaps. */
const ACTIONS_ROOM = 18 + 52 + 8 + 52 + 20;

function Body({ onClose, picture, name, line, lineAlert, message, download, compare, primary, share, favourite, more, onPicture, pictureHint }: LookViewProps) {
  const t = useT();
  const c = usePalette();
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
  // With room to spare the photo stands lower, so the head clears the status bar; a tall photo keeps to the top.
  const drop = picture?.uri ? Math.max(0, Math.min(insets.top, room - pictureHeight)) : 0;
  // On a tall phone the photo leaves room under the actions: the look's pieces stand there, a tap opens their list.
  const details = more.find(action => action.key === 'details');
  const pieces = picture?.uri && details && picture.items.length && room - pictureHeight - drop >= STRIP_H + 24 ? picture.items : null;
  const caption = (
    <View style={styles.caption} accessible accessibilityLabel={[name, line].filter(Boolean).join('. ')}>
      <Text accessibilityRole="header" style={[TYPE.title, display(name), { color: c.ink }]} numberOfLines={2}>{name}</Text>
      {line ? (
        <View style={styles.lineRow}>
          {lineAlert ? <AlertCircle size={15} strokeWidth={1.75} color={c.accent} /> : null}
          <Text style={[font('regular'), styles.line, { color: c.soft }]} numberOfLines={2}>{line}</Text>
        </View>
      ) : null}
    </View>
  );
  return <>
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {picture ? (
        <View style={{ width: wide, height: pictureHeight, alignSelf: 'center', marginTop: boardTop + drop }}>
          <LookPicture picture={picture} width={wide} height={pictureHeight} onPress={onPicture} accessibilityHint={pictureHint} />
          {/* The status bar over a light photo, and the name on a soft shade at its foot. */}
          {picture.uri ? <>
            {drop ? <PhotoShade edge="top" strength={1.67} style={{ top: 0, height: 40 }} /> : <PhotoShade edge="top" style={{ top: 0, height: insets.top + 64 }} />}
            <PhotoShade edge="bottom" style={{ bottom: 0, height: Math.min(220, Math.round(pictureHeight * 0.42)) }} />
            <View pointerEvents="box-none" style={styles.onFoot}>
              {compare ? <View style={styles.compare}><PhotoCompare before={compare.before} onChange={compare.onChange} /></View> : null}
              {caption}
            </View>
          </> : null}
        </View>
      ) : null}
      {/* A look without a photograph: its board above, the name under it. */}
      {!picture ? <View style={[styles.gutters, { paddingTop: insets.top + 60 }]}>{caption}</View> : !picture.uri ? <View style={[styles.gutters, styles.under]}>{caption}</View> : null}
      <View style={styles.gutters}>
        <View style={[styles.row, styles.primary]}>
          {download ? <Button label={t(download.saved ? 'Скачано' : 'Скачать')} icon={width < 360 ? undefined : download.saved ? Check : Download} busy={download.busy} onPress={download.onPress}
            compact={width < 390} style={styles.grow} /> : null}
          {primary ? <Button variant={download ? 'secondary' : 'primary'} label={primary.label} onPress={primary.onPress} disabled={primary.disabled} compact={Boolean(download)} style={styles.grow} /> : null}
        </View>
        <View style={styles.row}>
          {share ? <IconButton icon={Share} size={52} label={t('Поделиться')} onPress={share} /> : null}
          {favourite ? <IconButton icon={Heart} size={52} label={t(favourite.saved ? 'В избранном' : 'В избранное')} selected={favourite.saved} busy={favourite.busy}
            onPress={favourite.onPress} /> : null}
          {more.length ? <Button variant="secondary" label={t('Ещё')} onPress={() => setMoreOpen(true)} style={styles.grow} /> : null}
        </View>
        {message ? <View style={styles.message}>{message}</View> : null}
        {pieces ? (
          <AppPressable accessibilityRole="button" accessibilityLabel={`${details!.label}: ${pieces.map(item => item.name).join(', ')}`} onPress={details!.onPress} style={styles.pieces}>
            <PieceStrip items={pieces} width={wide - 40} />
          </AppPressable>
        ) : null}
      </View>
    </ScrollView>
    <View style={[styles.bar, { top: insets.top + 6 }]}>
      <IconButton onPhoto icon={X} label={t('Закрыть')} onPress={onClose} />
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
  compare: { alignSelf: 'flex-start', marginBottom: 10 },
  onFoot: { position: 'absolute', left: 20, right: 20, bottom: 14 },
  caption: { gap: 4 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  line: { flexShrink: 1, fontSize: 15, lineHeight: 20 },
  primary: { marginTop: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  grow: { flex: 1 },
  message: { marginTop: 10 },
  pieces: { marginTop: 20, alignSelf: 'flex-start' }
});
