import { useRef } from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Camera, ChevronRight, ImagePlus, Images, X } from 'lucide-react-native';
import { RADIUS, TYPE } from '../constants/theme';
import { useT } from '../constants/i18n';
import { AppPressable } from './AppPressable';
import { IconButton } from './kit/IconButton';
import { usePalette } from './kit/palette';
import { display, font } from './kit/text';

export type PhotoSource = 'gallery' | 'camera';

/** Where the photo comes from: a sheet over the dimmed screen. */
export function PhotoSourcePicker({ visible, onClose, onSelect, onSelectMany }: {
  visible: boolean; onClose: () => void; onSelect: (source: PhotoSource) => void;
  /** Offers several photos at once; without it the sheet stays as it was. */
  onSelectMany?: () => void;
}) {
  const c = usePalette();
  const t = useT();
  const pending = useRef<PhotoSource | 'many' | null>(null);
  const run = (source: PhotoSource | 'many') => { if (source === 'many') onSelectMany?.(); else onSelect(source); };
  const choose = (source: PhotoSource | 'many') => {
    if (pending.current) return;
    onClose();
    // iOS cannot present the camera until this sheet has dismissed. Web needs the click gesture.
    if (Platform.OS === 'ios') pending.current = source;
    else run(source);
  };
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onDismiss={() => {
    const source = pending.current;
    pending.current = null;
    if (source) run(source);
  }}>
    <SafeAreaProvider>
      <AppPressable feedback={false} accessibilityLabel={t('Закрыть выбор фото')} onPress={onClose} style={StyleSheet.absoluteFill}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.dim }]} />
      </AppPressable>
      <View pointerEvents="box-none" style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: c.surface }]}>
          <SafeAreaView edges={['bottom']}>
              <View style={styles.heading}>
                <Text accessibilityRole="header" style={[TYPE.title, display(), styles.title, { color: c.ink }]}>{t('Добавить фото')}</Text>
                <IconButton icon={X} size={40} label={t('Закрыть выбор фото')} onPress={onClose} />
              </View>
              {([{ source: 'gallery', title: 'Из галереи', icon: ImagePlus }, ...(onSelectMany ? [{ source: 'many', title: 'Несколько из галереи', icon: Images }] as const : []), { source: 'camera', title: 'Снять фото', icon: Camera }] as const).map(({ source, title, icon: Icon }, at) => (
                <AppPressable key={source} accessibilityRole="button" accessibilityLabel={t(title)} haptics="selection" onPress={() => choose(source)}
                  style={[styles.option, at ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line } : null]}>
                  <View style={[styles.mark, { backgroundColor: c.fill }]}><Icon size={20} color={c.ink} strokeWidth={1.75} /></View>
                  <Text style={[font('medium'), styles.optionText, { color: c.ink }]}>{t(title)}</Text>
                  <ChevronRight size={18} strokeWidth={1.75} color={c.faint} />
                </AppPressable>
              ))}
          </SafeAreaView>
        </View>
      </View>
    </SafeAreaProvider>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 22, paddingBottom: 8, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderCurve: 'continuous' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  title: { flex: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 10 },
  mark: { width: 44, height: 44, borderRadius: RADIUS.tile, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  optionText: { flex: 1, fontSize: 16, lineHeight: 20 }
});
