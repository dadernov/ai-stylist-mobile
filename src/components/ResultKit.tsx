import { ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Modal, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { Heart, LucideIcon, Share2, Shirt } from 'lucide-react-native';
import { lightColors, PAPERS } from '../constants/theme';
import { useT } from '../constants/i18n';
import { useTheme } from '../constants/ThemeContext';
import { WardrobeItem } from '../data/mock';
import { isLegwear } from '../domain/legwear';
import { lookName } from '../domain/lookName';
import { saveTryOnToGallery } from '../services/tryOnExport';
import { AppPressable } from './AppPressable';
import { useFavorites, useSaveLook } from './SaveLook';
import { createDoubleTap } from './studio/doubleTap';
import { onPaper, paperFor } from './studio/paper';
import { ACTION_FONT, ACTION_GAP, ACTION_INSET, ACTIONS_HEIGHT, PIECE_SIZE, RESULT_RADIUS } from './studio/resultLayout';
import { pictureFit } from './studio/imageFit';
import { useImageAspect } from './studio/useImageAspect';
import { FittedFrame } from './ui/FittedFrame';
import { SheetGestureBlock } from './studio/SheetHandle';
import { font, glassEdge, glassFill, INK, INK_ON_DARK, isCutout, useReducedMotion, VIEWER_BLACK } from './studio/studio';
import { SheetStrip } from './ui/FormScrollView';
import { ZoomableImage } from './ui/ZoomableImage';

/** The one way to the gallery from a finished look: the state of the button, and an error to say. */
export function useGallerySave(uri: string | null | undefined, draft?: boolean) {
  const { login } = useFavorites();
  const t = useT();
  const [state, setState] = useState<{ uri: string; status: 'saving' | 'saved' | 'error'; message?: string } | null>(null);
  const current = state && state.uri === uri ? state : null;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const save = async () => {
    if (!uri || current?.status === 'saving') return;
    setState({ uri, status: 'saving' });
    try {
      // The full-size file, never a preview (tryOnExport).
      await saveTryOnToGallery(uri, login);
      if (mounted.current) setState({ uri, status: 'saved' });
    } catch (error: any) {
      if (mounted.current) setState({ uri, status: 'error', message: t(error?.message || 'Не удалось сохранить в галерею') });
    }
  };
  const note = current?.status === 'saved' ? t(draft ? 'Черновик сохранён в галерею' : 'Сохранено в галерею в полном качестве') : undefined;
  return { status: current?.status || 'idle' as const, message: current?.status === 'error' ? current.message : undefined, note, draft: Boolean(draft), save };
}

/**
 * The words of a cover: its headline and the pieces it does not name. A name the look was given stands; a name made of
 * its pieces («Рубашка + Джинсы + Туфли», the default) reads as a phrase of its top and bottom, else as its lead piece
 * (a dress, a jacket), the rest following it.
 */
export function coverLines(name: string, pieces: WardrobeItem[], and: string, garments?: { name: string }[]): { title: string; rest: WardrobeItem[] } {
  const joined = (list: { name: string }[]) => list.map(piece => piece.name).join(' + ');
  const own = Boolean(name) && name !== joined(pieces) && (!garments?.length || name !== joined(garments));
  if (own || !pieces.length) return { title: name, rest: pieces };
  const phrase = lookName(pieces, and);
  if (phrase) return { title: phrase, rest: pieces.filter(piece => !(['Верх', 'Низ'].includes(piece.section) && !isLegwear(piece))) };
  const lead = pieces.find(piece => piece.section === 'Верх' || piece.section === 'Платья')
    ?? pieces.find(piece => piece.section === 'Верхняя одежда') ?? pieces[0];
  return { title: lead.name, rest: pieces.filter(piece => piece !== lead) };
}

/** One of the three pills under a cover: the words alone, outlined in the page's ink; a saved look's is filled with it. */
function ActionPill({ label, a11y, onPress, disabled, loading, chosen }: {
  label: string; a11y: string; onPress: () => void; disabled?: boolean; loading?: boolean; chosen?: boolean;
}) {
  const { isDark } = useTheme();
  // The kit stands on the page, a sheet or a window, never on a paper: the theme's ink, whatever the screen behind shows.
  const ink = isDark ? INK_ON_DARK : INK;
  const words = chosen ? (isDark ? INK : '#FFFFFF') : ink;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={a11y}
      accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading), selected: chosen }}
      disabled={disabled || loading} onPress={onPress} style={[styles.cell, disabled && styles.off]}>
      <View style={[styles.pill, { borderColor: ink, backgroundColor: chosen ? ink : 'transparent' }]}>
        <Text style={[font('medium'), styles.cellLabel, { color: words, opacity: loading ? 0 : 1 }]} numberOfLines={1}
          adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.1}>{label}</Text>
        {loading ? <View pointerEvents="none" style={styles.spinner}><ActivityIndicator size="small" color={words} /></View> : null}
      </View>
    </AppPressable>
  );
}

/**
 * The three pills under every finished try-on, the same words everywhere: download to the gallery, keep the look, once again.
 * The visible words are short, so three fit a row on the narrowest phone; a screen reader hears them in full.
 * `onUnsave`: where unsaving is destructive, the screen asks first instead of the pill removing at once.
 */
export function ResultActions({ gallery, save, onAgain, againDisabled, onUnsave }: {
  gallery: ReturnType<typeof useGallerySave>; save: ReturnType<typeof useSaveLook>; onAgain: () => void; againDisabled?: boolean; onUnsave?: () => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  const message = gallery.message || (save.failed ? t('Не удалось сохранить образ. Проверь интернет и место на устройстве.') : null);
  return (
    <View style={styles.actions}>
      <View style={styles.row}>
        <ActionPill loading={gallery.status === 'saving'} label={t(gallery.status === 'saved' ? 'Сохранено' : 'Скачать')}
          a11y={t(gallery.status === 'saved' ? 'Сохранено в галерею' : gallery.draft ? 'Сохранить черновик в галерею' : 'Сохранить в галерею')} onPress={() => { void gallery.save(); }} />
        <ActionPill chosen={save.saved} loading={save.busy} label={t(save.saved ? 'Сохранён' : 'Сохранить')}
          a11y={t(save.saved ? 'В избранном' : 'Сохранить образ')} onPress={() => { if (save.saved && onUnsave) onUnsave(); else void save.toggle(); }} />
        <ActionPill label={t('Ещё раз')} a11y={t('Примерить снова')} disabled={againDisabled} onPress={onAgain} />
      </View>
      {message ? <Text accessibilityRole="alert" style={[font('regular'), styles.error, { color: colors.danger }]} numberOfLines={2}>{message}</Text>
        : gallery.note ? <Text accessibilityLiveRegion="polite" style={[font('regular'), styles.error, { color: colors.muted }]} numberOfLines={2}>{gallery.note}</Text> : null}
    </View>
  );
}

/**
 * A piece's little square: the cut-out on its own paper (a photo with a ground as a print in a white border). The paper
 * needs the garment's colour (`item`); a caller that hands only a name and a picture gets the light stage instead. Its
 * name stands beside it in words, so the picture is not read out again.
 */
function PieceSwatch({ imageUri, item }: { imageUri?: string; item?: WardrobeItem }) {
  const paper = item ? paperFor(item) : null;
  const ground = paper ? PAPERS[paper].hex : lightColors.stage;
  const quiet = paper ? onPaper(paper).soft : lightColors.muted;
  return (
    <View style={[styles.swatch, { backgroundColor: ground }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {imageUri ? isCutout(imageUri)
        ? <Image source={{ uri: imageUri }} resizeMode="contain" style={styles.swatchCutout} />
        : <View style={styles.swatchPrint}><Image source={{ uri: imageUri }} resizeMode="contain" style={styles.fill} /></View>
        : <Shirt size={18} strokeWidth={1.4} color={quiet} />}
    </View>
  );
}

/** The look's pieces under its cover: each a little square and its name in Jost, scrolled sideways when there are many. */
export function ResultPieces({ items, onPress }: { items: { id: string; name: string; imageUri?: string; item?: WardrobeItem }[]; onPress?: (id: string) => void }) {
  const t = useT();
  const { colors } = useTheme();
  if (!items.length) return null;
  return (
    <SheetStrip showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripRow}>
      {items.map(piece => {
        const body = (
          <View style={styles.piece}>
            <PieceSwatch imageUri={piece.imageUri} item={piece.item} />
            <Text style={[font('regular'), styles.pieceName, { color: colors.text }]} numberOfLines={2}>{piece.name}</Text>
          </View>
        );
        return onPress && piece.item
          ? <AppPressable key={piece.id} haptics="selection" accessibilityRole="button" accessibilityLabel={t('Открыть вещь: {name}', { name: piece.name })} onPress={() => onPress(piece.id)}>{body}</AppPressable>
          : <View key={piece.id}>{body}</View>;
      })}
    </SheetStrip>
  );
}

/** A control standing on a photo: frosted glass (over photos only), round with an icon or a short pill of words. */
export function PhotoButton({ icon: Icon, label, a11y, onPress, selected }: { icon?: LucideIcon; label?: string; a11y: string; onPress: () => void; selected?: boolean }) {
  const { isDark } = useTheme();
  const ink = isDark ? INK_ON_DARK : INK;
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress} style={styles.photoButton}>
      <View style={[styles.photoButtonBody, label ? styles.photoButtonWords : null, { borderColor: glassEdge(isDark) }]}>
        <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: glassFill(isDark) }]} />
        {/* In a View: on the web a bare svg would paint under the glass laid out absolutely behind it. */}
        {Icon ? <View><Icon size={17} strokeWidth={1.8} color={ink} /></View> : null}
        {label ? <Text style={[font('medium'), styles.photoButtonLabel, { color: ink }]} numberOfLines={1}>{label}</Text> : null}
      </View>
    </AppPressable>
  );
}

/** The controls that stand on every result photo: before/after on the left; share, and what else this screen has, on the right. */
export function ResultPhotoControls({ onShare, compare, children }: { onShare?: () => void; compare?: { before: boolean; onToggle: () => void }; children?: ReactNode }) {
  const t = useT();
  return (
    <View pointerEvents="box-none" style={styles.controls}>
      {compare ? <PhotoButton label={t(compare.before ? 'После' : 'До')} a11y={t(compare.before ? 'Показать результат' : 'Показать исходное фото')}
        selected={compare.before} onPress={compare.onToggle} /> : <View />}
      <View style={styles.controlsRight}>
        {children}
        {onShare ? <PhotoButton icon={Share2} a11y={t('Поделиться')} onPress={onShare} /> : null}
      </View>
    </View>
  );
}

/** A stored result in its own shape, opening full screen on a tap, its controls on the picture itself. Fills the height left in its column. */
export function ResultPicture({ uri, onOpen, children }: { uri: string; onOpen: () => void; children?: ReactNode }) {
  const t = useT();
  const aspect = useImageAspect(uri);
  return (
    <FittedFrame aspect={aspect} radius={RESULT_RADIUS} style={styles.picture}>
      <AppPressable style={StyleSheet.absoluteFill} accessibilityRole="imagebutton" accessibilityLabel={t('Открыть во весь экран')} onPress={onOpen}>
        <Image source={{ uri }} resizeMode={pictureFit(aspect)} style={StyleSheet.absoluteFill} />
      </AppPressable>
      {children}
    </FittedFrame>
  );
}

/** The photo full screen, pinchable, on black in either theme. */
export function PhotoViewer({ uri, onClose, inSheet }: { uri: string | null; onClose: () => void; inSheet?: boolean }) {
  const t = useT();
  return (
    <>
      {inSheet ? <SheetGestureBlock active={Boolean(uri)} /> : null}
      <Modal transparent animationType="fade" visible={Boolean(uri)} onRequestClose={onClose}>
        <View style={styles.viewer}>
          {uri ? <ZoomableImage uri={uri} style={styles.viewerImage} /> : null}
          {/* On black in either theme: a white pill. */}
          <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Закрыть')} onPress={onClose} style={styles.viewerClose}>
            <View style={styles.viewerPill}><Text style={[font('medium'), styles.viewerLabel]}>{t('Закрыть')}</Text></View>
          </AppPressable>
        </View>
      </Modal>
    </>
  );
}

/** Watches a photo for a double tap without taking any touch from what is around it: pinch, pager and sheet go on as ever. */
export function DoubleTapArea({ enabled, onDoubleTap, children }: { enabled: boolean; onDoubleTap: () => void; children: ReactNode }) {
  const taps = useRef(createDoubleTap()).current;
  return (
    <View style={StyleSheet.absoluteFill}
      onTouchStart={event => { taps.down(event.nativeEvent.pageX, event.nativeEvent.pageY, Date.now(), event.nativeEvent.touches?.length ?? 1); }}
      onTouchEnd={event => { if (taps.up(event.nativeEvent.pageX, event.nativeEvent.pageY, Date.now(), event.nativeEvent.touches?.length ?? 0) && enabled) onDoubleTap(); }}
      onTouchCancel={() => taps.cancel()}>
      {children}
    </View>
  );
}

/** A heart that blooms on the photo each time `shot` grows. */
export function HeartBurst({ shot }: { shot: number }) {
  const reduced = useReducedMotion();
  const bloom = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!shot) return;
    bloom.setValue(reduced ? 1 : 0.4);
    fade.setValue(1);
    const run = Animated.parallel([
      ...(reduced ? [] : [Animated.spring(bloom, { toValue: 1, damping: 9, stiffness: 260, mass: 0.7, useNativeDriver: true })]),
      Animated.sequence([Animated.delay(reduced ? 300 : 420), Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: true })]),
    ]);
    run.start();
    return () => run.stop();
  }, [shot]);
  return (
    <Animated.View pointerEvents="none" style={[styles.burst, { opacity: fade, transform: [{ scale: bloom }] }]}>
      <Heart size={88} strokeWidth={1.2} color="#FFFFFF" fill="#FFFFFF" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  picture: { flex: 1, minHeight: 150 },
  actions: { gap: 6 },
  row: { flexDirection: 'row', gap: ACTION_GAP },
  cell: { flex: 1, minWidth: 0, borderRadius: 999 },
  off: { opacity: 0.4 },
  pill: { height: ACTIONS_HEIGHT, borderRadius: 999, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: ACTION_INSET },
  cellLabel: { fontSize: ACTION_FONT, lineHeight: 17, textAlign: 'center' },
  spinner: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  error: { fontSize: 12, lineHeight: 16 },
  strip: { flexGrow: 0, height: PIECE_SIZE },
  stripRow: { gap: 16 },
  piece: { flexDirection: 'row', alignItems: 'center', gap: 8, height: PIECE_SIZE },
  swatch: { width: PIECE_SIZE, height: PIECE_SIZE, borderRadius: RESULT_RADIUS, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  swatchCutout: { width: '84%', height: '84%' },
  // A photo with its own ground: a print, whole, on a white border.
  swatchPrint: { width: '74%', height: '80%', padding: 2, backgroundColor: '#FFFFFF', borderRadius: 2 },
  fill: { flex: 1 },
  pieceName: { fontSize: 13, lineHeight: 16, maxWidth: 132 },
  photoButton: { borderRadius: 999 },
  photoButtonBody: { minWidth: 38, height: 38, borderRadius: 999, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  photoButtonWords: { paddingHorizontal: 14 },
  photoButtonLabel: { fontSize: 14, lineHeight: 18 },
  controls: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between', alignItems: 'flex-start' },
  controlsRight: { flexDirection: 'row', gap: 8 },
  viewer: { flex: 1, backgroundColor: VIEWER_BLACK, justifyContent: 'center', padding: 16 },
  viewerImage: { width: '100%', height: '86%', flex: 0 },
  viewerClose: { alignSelf: 'center', marginTop: 12, borderRadius: 999 },
  viewerPill: { minHeight: 44, paddingHorizontal: 22, borderRadius: 999, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  viewerLabel: { color: INK, fontSize: 15, lineHeight: 20 },
  burst: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', opacity: 0 },
});
