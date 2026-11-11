import { ReactNode } from 'react';
import { Animated, DimensionValue, KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../../constants/i18n';
import { useTheme } from '../../constants/ThemeContext';
import { AppPressable } from '../AppPressable';
import { OverlayOutlet } from '../OverlayHost';
import { FormScrollView } from '../ui/FormScrollView';
import { StageIconButton } from '../stage/StageButton';
import { GroundProvider } from './PaperBackdrop';
import { SheetGestureContext, SheetHandle, useSheetDrag, useSheetGestureBlock } from './SheetHandle';
import { backdropDim, font, handleTint, INK, INK_ON_DARK, inkSoft, sheetFill } from './studio';

type StudioSheetProps = {
  visible: boolean;
  /** Without a title the sheet has no header row: its content brings its own close button. */
  title?: string;
  /** A line under the title, e.g. what the sheet is about. */
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  /** A fixed height (e.g. '92%'); by default the sheet is as tall as its content, up to 88 %. */
  height?: DimensionValue;
  /** false: the children lay themselves out in the sheet (their own list or a pinned footer) instead of one scroll. */
  scroll?: boolean;
  /** false keeps the sheet open on a tap over the studio, e.g. while a form holds unsaved changes; ✕ and back still close it. */
  dismissOnBackdrop?: boolean;
  closeLabel?: string;
};

/**
 * The one bottom sheet of the app (StageSheet): graphite in the show, white in the studio, sliding up over the screen,
 * which stays visible, dimmed, above it; tapping there closes it. A hairline along its top, the title in Golos 600 18 pt,
 * sentence case, a clear ✕. It holds an OverlayOutlet, so the AI consent, the generation window and any window opened from
 * inside it appear over it (iOS shows a modal only from the screen on top).
 */
export function StudioSheet({ visible, title, subtitle, onClose, children, height, scroll = true, dismissOnBackdrop = true, closeLabel }: StudioSheetProps) {
  const t = useT();
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 16) + 16;
  // A content-sized sheet rises with the keyboard; a fixed-height one lets its scroll make room instead.
  const lift = Platform.OS === 'ios' && !height;
  // The whole sheet is the drag zone. A body that lays itself out counts once its list reports to the sheet (FormScrollView,
  // SheetFlatList): over a list that doesn't, a drag can't tell scrolling from closing, and only the handle and header drag.
  const drag = useSheetDrag({ onClose, visible, canDismiss: dismissOnBackdrop, body: scroll });
  // Opened from another sheet's content: that one stays put under this one's drags.
  useSheetGestureBlock(visible);
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={lift ? 'padding' : undefined} style={styles.fill}>
        <AppPressable feedback={false} accessible={dismissOnBackdrop} accessibilityLabel={dismissOnBackdrop ? t('Закрыть') : undefined}
          onPress={dismissOnBackdrop ? onClose : undefined} style={StyleSheet.absoluteFill}>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: drag.dim, backgroundColor: backdropDim(isDark) }]} />
        </AppPressable>
        <Animated.View onLayout={drag.onLayout} {...drag.panHandlers}
          style={[styles.sheet, height ? { height } : styles.fit, { backgroundColor: sheetFill(isDark), transform: [{ translateY: drag.translateY }] }]}>
          <View pointerEvents="none" style={[styles.topEdge, { backgroundColor: isDark ? 'rgba(242,240,235,0.14)' : 'rgba(12,12,13,0.10)' }]} />
          <View {...drag.grabHandlers}>
          <SheetHandle onClose={onClose} canDismiss={dismissOnBackdrop} color={handleTint(isDark)} style={styles.handle} />
          {title ? (
            <View style={styles.header}>
              <View style={styles.heading}>
                {/* Never cut: a long title wraps (up to three lines). */}
                <Text accessibilityRole="header" style={[font('semibold'), styles.title, { color: isDark ? INK_ON_DARK : INK }]} numberOfLines={3}>{title}</Text>
                {subtitle ? <Text style={[font('regular'), styles.subtitle, { color: inkSoft(isDark) }]} numberOfLines={1}>{subtitle}</Text> : null}
              </View>
              <StageIconButton icon={X} size={40} onPress={onClose} label={closeLabel || t('Закрыть')} />
            </View>
          ) : null}
          </View>
          <SheetGestureContext.Provider value={drag.hub}>
          <GroundProvider paper={null}>
          {scroll ? (
            <FormScrollView automaticallyAdjustKeyboardInsets={Platform.OS === 'ios' && !lift}
              contentContainerStyle={[styles.body, { paddingTop: 12, paddingBottom: bottom }]}>
              {children}
            </FormScrollView>
          ) : (
            <View style={[styles.body, styles.frame, { paddingTop: 12, paddingBottom: bottom }]}>{children}</View>
          )}
          </GroundProvider>
          </SheetGestureContext.Provider>
        </Animated.View>
      </KeyboardAvoidingView>
      <OverlayOutlet />
    </Modal>
  );
}


const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 600, alignSelf: 'center', borderTopLeftRadius: 10, borderTopRightRadius: 10, overflow: 'hidden' },
  topEdge: { position: 'absolute', left: 0, right: 0, top: 0, height: StyleSheet.hairlineWidth },
  fit: { maxHeight: '88%' },
  handle: { marginTop: -8, marginBottom: -21 },
  // Its foot keeps the serif's descenders clear of the body scrolling under it (the body's own top padding is less by as much).
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, marginTop: 16, paddingBottom: 6 },
  heading: { flex: 1, gap: 3, minWidth: 0 },
  title: { fontSize: 18, lineHeight: 23, letterSpacing: -0.2, flexShrink: 1 },
  subtitle: { fontSize: 14, lineHeight: 19 },
  body: { gap: 14, paddingHorizontal: 20 },
  frame: { flexShrink: 1, flexGrow: 1 }
});
