import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Image, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { AlertCircle, ImagePlus, Paperclip, X } from 'lucide-react-native';
import { localeFor, translate, useLanguage, useT } from '../../constants/i18n';
import { Session } from '../../services/auth';
import { flushSupportQueue, onSupportQueue, submitSupport, supportHistory } from '../../services/support';
import { canSend, statusKey, SupportContext, SupportMessage, SUPPORT_MAX_IMAGES, SUPPORT_MAX_TEXT } from '../../domain/supportQueue';
import { formatLookDate } from '../../domain/lookDate';
import { plural } from '../../domain/plural';
import { useOverlay } from '../OverlayHost';
import { SectionTitle } from '../SettingsRows';
import { Button } from '../kit/Button';
import { IconButton } from '../kit/IconButton';
import { titleBox, display, font } from '../kit/text';
import { RADIUS } from '../../constants/theme';
import { usePalette } from '../kit/palette';
import { Sheet } from '../kit/Sheet';
import { MORE_TRYONS_TEXT } from '../../domain/moreTryons';
import { useMoreTryonsSender } from './MoreTryons';
import { supportDoor } from '../../domain/supportDoor';

/**
 * The support window of the closed beta. `onSupport({ screen, error? })` opens it from anywhere under the provider:
 * Profile's big button, and every error screen with its own place and message (the try-on's error screens call it
 * with e.g. { screen: 'tryon-error', error: message }). Get it with `useSupport()`.
 */
export type OnSupport = (context: SupportContext) => void;
export type { SupportContext };

type Phase = 'edit' | 'sending' | 'sent' | 'queued' | 'limited';
type Api = { onSupport: OnSupport; setScreen: (screen: string) => void };
const Context = createContext<Api | null>(null);

/** Opens the support window, prefilled with where the user is and the error they saw. A no-op outside the signed-in app. */
export function useSupport(): OnSupport {
  return useContext(Context)?.onSupport ?? noop;
}
const noop: OnSupport = () => {};

/** Tells the support window which screen the user is on (App: the active tab), attached when no caller says otherwise. */
export function useSupportScreen(screen: string) {
  const setScreen = useContext(Context)?.setScreen;
  useEffect(() => { setScreen?.(screen); }, [setScreen, screen]);
}

/** The app's places in plain words for the note under the field; anything else is shown as the caller named it. */
const PLACES: Record<string, string> = { wardrobe: 'Гардероб', fitting: 'Примерка', recommendations: 'Идеи', favorites: 'Образы', profile: 'Профиль',
  // The try-on's error screens (beta-tryon): the stage, the try-on window and its sheet, the first run's try-on.
  'tryon-tab': 'Примерка', 'tryon-window': 'Примерка', 'tryon-sheet': 'Примерка', 'first-look': 'Примерка' };

export function SupportProvider({ session, children }: { session: Session; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [context, setContext] = useState<SupportContext>({ screen: 'profile' });
  const [text, setText] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>('edit');
  const [error, setError] = useState('');
  const [history, setHistory] = useState<{ messages: SupportMessage[]; offline: boolean } | null>(null);
  const screen = useRef('wardrobe');
  // «Запросить ещё примерки» on the limit screens sends through this account too (MoreTryons).
  useMoreTryonsSender(session);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const loadHistory = useCallback(() => {
    void supportHistory(session).then(next => { if (alive.current) setHistory(next); });
  }, [session.token]);

  // On launch and whenever the app comes back: what waits in the queue goes now.
  useEffect(() => {
    const flush = () => { void flushSupportQueue(session).then(sent => { if (sent && alive.current) loadHistory(); }).catch(() => {}); };
    flush();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') flush(); });
    const stop = onSupportQueue(login => { if (login === session.login && alive.current) loadHistory(); });
    return () => { subscription.remove(); stop(); };
  }, [session.token, loadHistory]);

  const onSupport = useCallback<OnSupport>(next => {
    setContext({ screen: next?.screen || screen.current, ...(next?.error ? { error: next.error } : {}) });
    // A message already gone leaves an empty window; words not sent yet stay.
    setPhase(current => (current === 'sending' ? current : 'edit'));
    setError('');
    setOpen(true);
    loadHistory();
    void flushSupportQueue(session).catch(() => {});
  }, [loadHistory, session.token]);
  const setScreen = useCallback((value: string) => { screen.current = value; }, []);
  const api = useMemo(() => ({ onSupport, setScreen }), [onSupport, setScreen]);
  // For the system dialogs and the windows drawn above this provider.
  useEffect(() => supportDoor.set(({ screen: at, error: said }) => onSupport({ screen: at || screen.current, error: said })), [onSupport]);

  const close = () => {
    setOpen(false);
    if (phase !== 'edit' && phase !== 'sending') { setPhase('edit'); }
  };

  const send = async () => {
    if (!canSend(text, images) || phase === 'sending') return;
    setPhase('sending'); setError('');
    const result = await submitSupport(session, { text, images, context }).catch(() => ({ outcome: 'queued' as const }));
    if (!alive.current) return;
    if (result.outcome === 'refused') { setPhase('edit'); setError(result.message || translate('Не удалось отправить. Попробуй ещё раз.')); return; }
    setText(''); setImages([]);
    setPhase(result.outcome);
    loadHistory();
  };

  const sheet = open ? (
    <SupportSheet phase={phase} context={context} text={text} images={images} error={error} history={history}
      onText={value => { setText(value.slice(0, SUPPORT_MAX_TEXT)); if (error) setError(''); }}
      onImages={setImages} onSend={() => void send()} onClose={close} onAnother={() => { setPhase('edit'); setError(''); }} />
  ) : null;
  const inline = useOverlay('support', sheet);
  return <Context.Provider value={api}>{children}{inline ? sheet : null}</Context.Provider>;
}

type SheetProps = {
  phase: Phase; context: SupportContext; text: string; images: string[]; error: string;
  history: { messages: SupportMessage[]; offline: boolean } | null;
  onText: (text: string) => void; onImages: (images: string[]) => void; onSend: () => void; onClose: () => void; onAnother: () => void;
};

/**
 * The window: a field for the words, up to four screenshots from the photo library, a note of what is attached by
 * itself (the screen, the error), «Отправить». Then «Отправлено, спасибо», or «Сохранили» when it waits for the
 * network. «Твои сообщения» under it, with their status.
 */
export function SupportSheet({ phase, context, text, images, error, history, onText, onImages, onSend, onClose, onAnother }: SheetProps) {
  const t = useT();
  const c = usePalette();
  const { lang } = useLanguage();
  const [picking, setPicking] = useState(false);
  const editing = phase === 'edit' || phase === 'sending';
  const place = PLACES[context.screen] ? t(PLACES[context.screen]) : context.screen;
  const left = SUPPORT_MAX_IMAGES - images.length;

  const pick = async () => {
    if (picking || left <= 0) return;
    setPicking(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: left,
        orderedSelection: true, quality: 0.9, allowsEditing: false,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible });
      if (!result.canceled) onImages([...new Set([...images, ...result.assets.map(asset => asset.uri)])].slice(0, SUPPORT_MAX_IMAGES));
    } catch { /* the library closed: nothing attached */ } finally { setPicking(false); }
  };

  const doneTitle = phase === 'sent' ? t('Отправлено, спасибо') : t('Сохранили');
  const doneText = phase === 'sent' ? t('Мы прочитаем и разберёмся. Статус — в списке ниже.')
    : phase === 'limited' ? t('Сообщений за час слишком много. Отправим чуть позже сами — можно закрыть.')
    : t('Сейчас нет сети. Отправим, когда она появится, — можно закрыть.');

  return (
    <Sheet visible title={t('Написать в поддержку')} onClose={onClose} dismissOnBackdrop={!text.trim() && !images.length}>
      {editing ? <>
        <Text style={[font('regular'), styles.lead, { color: c.soft }]}>
          {t('Пиши как есть: что сломалось, что непонятно, чего не хватает. Мы читаем каждое сообщение.')}
        </Text>
        <TextInput value={text} onChangeText={onText} multiline editable={phase !== 'sending'} textAlignVertical="top"
          placeholder={t('Например: на примерке пропали туфли')} placeholderTextColor={c.faint} maxLength={SUPPORT_MAX_TEXT}
          accessibilityLabel={t('Сообщение')}
          style={[font('regular'), styles.field, { color: c.ink, backgroundColor: c.fill }]} />

        {images.length ? (
          <View style={styles.thumbs}>
            {images.map(uri => (
              <View key={uri} style={[styles.thumb, { backgroundColor: c.raised }]}>
                <Image source={{ uri }} resizeMode="contain" style={styles.thumbImage} accessibilityIgnoresInvertColors />
                <IconButton icon={X} size={28} label={t('Убрать скриншот')} style={styles.thumbRemove}
                  onPress={() => onImages(images.filter(other => other !== uri))} />
              </View>
            ))}
          </View>
        ) : null}
        {left > 0 ? (
          <Button variant="secondary" icon={ImagePlus} size="sm" busy={picking} disabled={phase === 'sending'}
            label={images.length ? t('Прикрепить ещё, {n} из {max}', { n: images.length, max: SUPPORT_MAX_IMAGES }) : t('Прикрепить скриншоты')}
            onPress={() => void pick()} />
        ) : <Text style={[font('regular'), styles.note, { color: c.soft }]}>{t('Можно до 4 скриншотов')}</Text>}

        <View style={styles.attached}>
          <Paperclip size={14} strokeWidth={1.75} color={c.soft} style={styles.attachedIcon} />
          <Text style={[font('regular'), styles.note, { color: c.soft, flex: 1 }]}>
            {context.error ? t('Приложим сами: экран «{place}» и текст ошибки', { place }) : t('Приложим сами: экран «{place}», версию приложения', { place })}
          </Text>
        </View>
        {error ? (
          <View style={styles.errorRow} accessibilityRole="alert">
            <AlertCircle size={15} strokeWidth={1.75} color={c.accent} />
            <Text style={[font('regular'), styles.note, { color: c.ink, flex: 1 }]}>{error}</Text>
          </View>
        ) : null}
        <Button label={t('Отправить')} busy={phase === 'sending'} disabled={!canSend(text, images)} onPress={onSend} />
      </> : (
        <View style={styles.done} accessibilityLiveRegion="polite">
          <Text accessibilityRole="header" style={[display(doneTitle), titleBox(28, doneTitle), { color: c.ink }]}>{doneTitle}</Text>
          <Text style={[font('regular'), styles.lead, { color: c.soft }]}>{doneText}</Text>
          <View style={styles.doneActions}>
            <Button label={t('Готово')} onPress={onClose} />
            <Button variant="link" label={t('Написать ещё')} onPress={onAnother} style={styles.another} />
          </View>
        </View>
      )}

      {history && (history.messages.length || history.offline) ? (
        <View style={styles.history}>
          <SectionTitle>{t('Твои сообщения')}</SectionTitle>
          {history.offline ? <Text style={[font('regular'), styles.note, { color: c.soft, marginBottom: 8 }]}>{t('Нет сети: здесь только то, что ждёт отправки')}</Text> : null}
          <View style={[styles.list, { borderBottomColor: history.messages.length ? c.line : 'transparent' }]}>
            {history.messages.slice(0, 20).map(message => {
              const shots = message.images ? t(plural(message.images, lang, { one: '{count} скриншот', few: '{count} скриншота', many: '{count} скриншотов' }), { count: message.images }) : '';
              const meta = [formatLookDate(message.createdAt, localeFor(lang)), shots].filter(Boolean).join(', ');
              return (
                <View key={message.id} style={[styles.message, { borderTopColor: c.line }]}>
                  <Text style={[font('regular'), styles.messageText, { color: c.ink }]} numberOfLines={3}>{message.text === MORE_TRYONS_TEXT ? t(MORE_TRYONS_TEXT) : message.text || t('Только скриншоты')}</Text>
                  <View style={styles.messageMeta}>
                    <Text style={[font('regular'), styles.note, { color: c.soft, flexShrink: 1 }]} numberOfLines={1}>{meta}</Text>
                    <View style={styles.status}>
                      {message.waiting ? <AlertCircle size={15} strokeWidth={1.75} color={c.accent} /> : null}
                      <Text style={[font('medium'), styles.note, { color: message.waiting ? c.ink : c.soft }]}>{t(statusKey(message))}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lead: { fontSize: 15, lineHeight: 21 },
  field: { minHeight: 132, maxHeight: 240, borderRadius: RADIUS.control, borderCurve: 'continuous', paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, fontSize: 16, lineHeight: 22,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  thumbs: { flexDirection: 'row', gap: 10 },
  thumb: { width: 64, height: 112, borderRadius: RADIUS.mark },
  thumbImage: { width: 62, height: 110, margin: 0 },
  thumbRemove: { position: 'absolute', top: -8, right: -8 },
  note: { fontSize: 13, lineHeight: 18 },
  attached: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  attachedIcon: { marginTop: 2 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  done: { gap: 10, paddingTop: 8 },
  doneActions: { gap: 6, marginTop: 14 },
  another: { alignSelf: 'center', paddingVertical: 12 },
  history: { marginTop: 16 },
  list: { borderBottomWidth: StyleSheet.hairlineWidth },
  message: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 12, gap: 6 },
  messageText: { fontSize: 15, lineHeight: 21 },
  messageMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 0 }
});
