import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Check, Download, Heart, Share2 } from 'lucide-react-native';
import { useT } from '../constants/i18n';
import { useTheme } from '../constants/ThemeContext';
import { WardrobeItem } from '../data/mock';
import { lookTitleOf } from '../domain/lookName';
import { saveTryOnToGallery } from '../services/tryOnExport';
import { AppPressable } from './AppPressable';
import { useFavorites, useSaveLook } from './SaveLook';
import { createDoubleTap } from './studio/doubleTap';
import { RADIUS } from '../constants/theme';
import { alpha, paletteFor, usePalette } from './kit/palette';
import { IconButton } from './kit/IconButton';
import { Button } from './kit/Button';
import { SheetGestureBlock } from './kit/SheetHandle';
import { font } from './kit/text';
import { useReducedMotion } from './kit/motion';
import { ACTION_GAP } from './studio/resultLayout';
import { ZoomableImage } from './ui/ZoomableImage';
import { SupportLink } from './beta/SupportLink';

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
  // One function names a try-on everywhere: here, in «Примерки» and in «Избранное» (domain/lookName).
  return lookTitleOf(name, pieces, and, garments);
}

/**
 * What can be done with every finished try-on, the same words everywhere (the dictionary): «В избранное» ↔ «В избранном»
 * with the heart, «Скачать» to the gallery, two equal buttons; «Примерить снова» (a new try-on, it asks first) a plain
 * link under them, so the narrowest phone keeps every word whole.
 * `onUnsave`: where unsaving is destructive, the screen asks first instead of the button removing at once.
 */
export function ResultActions({ gallery, save, onAgain, againDisabled, onUnsave }: {
  gallery: ReturnType<typeof useGallerySave>; save: ReturnType<typeof useSaveLook>; onAgain: () => void; againDisabled?: boolean; onUnsave?: () => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  // The same two buttons as the try-on tab's result (52 pt, the primary filled); a narrow phone drops their icons so every word stays whole.
  const narrow = useWindowDimensions().width < 360;
  const message = gallery.message || (save.failed ? t('Не удалось сохранить образ. Проверь интернет и место на устройстве.') : null);
  return (
    <View style={styles.actions}>
      <View style={styles.row}>
        <Button label={t(save.saved ? 'В избранном' : 'В избранное')} accessibilityLabel={t(save.saved ? 'В избранном' : 'В избранное')}
          icon={narrow ? undefined : Heart} marked={save.saved} busy={save.busy} variant={save.saved ? 'secondary' : 'primary'} compact={narrow} style={styles.cell}
          onPress={() => { if (save.saved && onUnsave) onUnsave(); else void save.toggle(); }} />
        <Button variant="secondary" label={t(gallery.status === 'saved' ? 'Скачано' : 'Скачать')} accessibilityLabel={t(gallery.status === 'saved' ? 'Скачано' : 'Скачать')}
          icon={narrow ? undefined : gallery.status === 'saved' ? Check : Download} busy={gallery.status === 'saving'} compact={narrow} style={styles.cell}
          onPress={() => { void gallery.save(); }} />
      </View>
      <Button variant="link" label={t('Примерить снова')} disabled={againDisabled} onPress={onAgain} style={styles.again} />
      {message ? <Text accessibilityRole="alert" style={[font('regular'), styles.error, { color: colors.accent }]} numberOfLines={2}>{message}</Text>
        : gallery.note ? <Text accessibilityLiveRegion="polite" style={[font('regular'), styles.error, { color: colors.soft }]} numberOfLines={2}>{gallery.note}</Text> : null}
      {message ? <SupportLink error={message} style={{ alignSelf: 'center' }} /> : null}
    </View>
  );
}

/** «До | После» on the photo: the lit part is what the frame shows now (never what a tap gives); a tap on the other wipes to it. */
export function PhotoCompare({ before, onChange }: { before: boolean; onChange: (before: boolean) => void }) {
  const t = useT();
  const c = usePalette();
  const options: { before: boolean; label: string }[] = [{ before: true, label: t('До') }, { before: false, label: t('После') }];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('До и после')} style={[styles.compare, { backgroundColor: c.veil }]}>
      {options.map(option => {
        const on = option.before === before;
        return (
          <AppPressable key={option.label} haptics="selection" feedback={false} accessibilityRole="radio" accessibilityState={{ checked: on }}
            accessibilityLabel={option.before ? t('Показать исходное фото') : t('Показать результат')} hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => { if (!on) onChange(option.before); }} style={[styles.compareSegment, on ? { backgroundColor: c.primary } : null]}>
            <Text style={[font(on ? 'semibold' : 'medium'), styles.compareLabel, { color: on ? c.onPrimary : c.ink }]} numberOfLines={1}>{option.label}</Text>
          </AppPressable>
        );
      })}
    </View>
  );
}

/** The controls that stand on every result photo: «До | После» on the left; share, and what else this screen has, on the right. */
export function ResultPhotoControls({ onShare, compare, children }: { onShare?: () => void; compare?: { before: boolean; onChange: (before: boolean) => void }; children?: ReactNode }) {
  const t = useT();
  return (
    <View pointerEvents="box-none" style={styles.controls}>
      {compare ? <PhotoCompare before={compare.before} onChange={compare.onChange} /> : <View />}
      <View style={styles.controlsRight}>
        {children}
        {onShare ? <IconButton onPhoto icon={Share2} label={t('Поделиться')} onPress={onShare} /> : null}
      </View>
    </View>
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
          <Button tone="dark" variant="secondary" label={t('Закрыть')} onPress={onClose} style={styles.viewerClose} />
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
      <Heart size={88} strokeWidth={1.4} color={paletteFor(true).accent} fill={paletteFor(true).accent} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 6 },
  row: { flexDirection: 'row', gap: ACTION_GAP },
  cell: { flex: 1, minWidth: 0 },
  again: { alignSelf: 'center', minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 },
  error: { fontSize: 13, lineHeight: 18 },
  compare: { flexDirection: 'row', height: 40, borderRadius: RADIUS.tile, borderCurve: 'continuous', padding: 3 },
  compareSegment: { minWidth: 56, borderRadius: RADIUS.tile - 3, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  compareLabel: { fontSize: 15, lineHeight: 20 },
  controls: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between', alignItems: 'flex-start' },
  controlsRight: { flexDirection: 'row', gap: 8 },
  viewer: { flex: 1, backgroundColor: alpha(paletteFor(true).ground, 0.96), justifyContent: 'center', padding: 16 },
  viewerImage: { width: '100%', height: '86%', flex: 0 },
  viewerClose: { alignSelf: 'center', minWidth: 160, marginTop: 12 },
  burst: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', opacity: 0 },
});
