import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { Alert as NativeAlert, AlertButton, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { RADIUS, shadow, TYPE } from '../constants/theme';
import { useT } from '../constants/i18n';
import { FormScrollView } from './ui/FormScrollView';
import { Button } from './kit/Button';
import { IconButton } from './kit/IconButton';
import { display } from './kit/text';
import { usePalette } from './kit/palette';
import { useReducedMotion } from './kit/motion';
import { supportDoor } from '../domain/supportDoor';

type Dialog = { title: string; message?: string; buttons: AlertButton[] };
type DialogApi = { alert: (title: string, message?: string, buttons?: AlertButton[]) => void;
  /** Something went wrong: the same dialog with «Написать в поддержку» beside «Понятно». */
  failed: (title: string, message?: string) => void; visible: boolean };
const Context = createContext<DialogApi | null>(null);

export function AppDialogProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Dialog[]>([]);
  const [nativeVisible, setNativeVisible] = useState(false);
  const c = usePalette();
  const reduced = useReducedMotion();
  const t = useT();
  const alert = useCallback((title: string, message?: string, buttons?: AlertButton[]) => {
    if (Platform.OS !== 'web') {
      setNativeVisible(true);
      NativeAlert.alert(title, message, (buttons?.length ? buttons : [{ text: t('Понятно') }]).map(button => ({ ...button,
        onPress: () => { setNativeVisible(false); button.onPress?.(); }
      })), { cancelable: true, onDismiss: () => setNativeVisible(false) });
      return;
    }
    setQueue(previous => [...previous, { title, message, buttons: buttons?.length ? buttons : [{ text: t('Понятно') }] }]);
  }, [t]);
  const failed = useCallback((title: string, message?: string) => alert(title, message, supportDoor.ready ? [
    // The support window comes once the dialog has gone: iOS shows one window at a time.
    { text: t('Написать в поддержку'), onPress: () => { setTimeout(() => supportDoor.open({ error: [title, message].filter(Boolean).join('. ') }), 350); } },
    { text: t('Понятно'), style: 'cancel' }] : undefined), [alert, t]);
  const value = useMemo(() => ({ alert, failed, visible: nativeVisible || queue.length > 0 }), [alert, failed, queue.length, nativeVisible]);
  const current = queue[0];
  const close = (button?: AlertButton) => { setQueue(previous => previous.slice(1)); button?.onPress?.(); };
  const cancel = () => close(current?.buttons.find(button => button.style === 'cancel'));
  return <Context.Provider value={value}>
    {children}
    {Platform.OS === 'web' && current && <Modal transparent visible animationType={reduced ? 'none' : 'fade'} onRequestClose={cancel}>
      {current && <View style={styles.backdrop}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.dim }]} />
        <View style={[styles.dialog, { backgroundColor: c.surface }, shadow(c.isDark, 'lift')]} accessibilityViewIsModal>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={[TYPE.title, display(current.title), styles.title, { color: c.ink }]}>{current.title}</Text>
            <IconButton icon={X} label={t('Закрыть подтверждение')} onPress={cancel} />
          </View>
          <FormScrollView contentContainerStyle={{ gap: 10 }}>
            {current.message ? <Text style={[TYPE.body, styles.message, { color: c.soft }]}>{current.message}</Text> : null}
            {current.buttons.map((button, index) => <Button key={index} label={button.text || t('Понятно')}
              variant={button.style === 'cancel' ? 'secondary' : 'primary'} danger={button.style === 'destructive'}
              onPress={() => close(button)} />)}
          </FormScrollView>
        </View>
      </View>}
    </Modal>}
  </Context.Provider>;
}

export function useAppDialog() {
  const value = useContext(Context);
  if (!value) throw new Error('Missing dialog provider');
  return value;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog: { width: '100%', maxWidth: 420, maxHeight: '85%', borderRadius: RADIUS.sheet, borderCurve: 'continuous', padding: 22, gap: 14 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1 },
  message: { marginBottom: 8 },
});
