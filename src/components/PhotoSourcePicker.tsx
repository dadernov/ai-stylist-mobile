import { useRef } from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Camera, ChevronRight, ImagePlus, Images, X } from 'lucide-react-native';
import { useTheme } from '../constants/ThemeContext';
import { useT } from '../constants/i18n';
import { AppPressable } from './AppPressable';
import { StageIconButton } from './stage/StageButton';
import { GroundProvider } from './studio/PaperBackdrop';
import { backdropDim, font, hairline, INK, INK_ON_DARK, sheetFill, mono } from './studio/studio';

export type PhotoSource = 'gallery' | 'camera';

/** Where the photo comes from: a sheet over the dimmed screen (graphite in the show, white in the studio), rows on hairlines. */
export function PhotoSourcePicker({ visible, onClose, onSelect, onSelectMany }: {
  visible: boolean; onClose: () => void; onSelect: (source: PhotoSource) => void;
  /** Offers several photos at once; without it the sheet stays as it was. */
  onSelectMany?: () => void;
}) {
  const { colors: c, isDark } = useTheme();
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
  const ink = isDark ? INK_ON_DARK : INK;
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onDismiss={() => {
    const source = pending.current;
    pending.current = null;
    if (source) run(source);
  }}>
    <SafeAreaProvider>
      <AppPressable feedback={false} accessibilityLabel={t('Закрыть выбор фото')} onPress={onClose} style={StyleSheet.absoluteFill}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: backdropDim(isDark) }]} />
      </AppPressable>
      <View pointerEvents="box-none" style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: sheetFill(isDark) }]}>
          <SafeAreaView edges={['bottom']}>
            <GroundProvider paper={null}>
              <View style={styles.heading}>
                <Text accessibilityRole="header" style={[mono(500), styles.title, { color: ink }]}>{t('Добавить фото')}</Text>
                <StageIconButton icon={X} label={t('Закрыть выбор фото')} onPress={onClose} />
              </View>
              {([{ source: 'gallery', title: 'Из галереи', icon: ImagePlus }, ...(onSelectMany ? [{ source: 'many', title: 'Несколько из галереи', icon: Images }] as const : []), { source: 'camera', title: 'Снять фото', icon: Camera }] as const).map(({ source, title, icon: Icon }) => (
                <AppPressable key={source} accessibilityRole="button" accessibilityLabel={t(title)} haptics="selection" onPress={() => choose(source)}
                  style={[styles.option, { borderTopColor: hairline(isDark) }]}>
                  <Icon size={22} color={ink} strokeWidth={1.6} />
                  <Text style={[font('medium'), styles.optionText, { color: ink }]}>{t(title)}</Text>
                  <ChevronRight size={16} strokeWidth={1.8} color={c.muted} />
                </AppPressable>
              ))}
            </GroundProvider>
          </SafeAreaView>
        </View>
      </View>
    </SafeAreaProvider>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  // A sheet: full width, its top a little rounded (14), the rows straight across it.
  sheet: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 22, paddingBottom: 8, borderTopLeftRadius: 10, borderTopRightRadius: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  title: { flex: 1, fontSize: 11, lineHeight: 15, letterSpacing: 1.5, textTransform: 'uppercase' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 14 },
  optionText: { flex: 1, fontSize: 16, lineHeight: 20 }
});
