import type { ViewInstance } from 'react-native';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { Image, PixelRatio, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { WardrobeItem } from '../data/mock';
import { RADIUS } from '../constants/theme';
import { useT } from '../constants/i18n';
import { decodeDailyLook, isDailyLook, localDay } from '../domain/dailyLook';
import { accountKey } from '../services/accountStorage';
import { loadValidated } from '../services/storage';
import { shareLocalFile, shareTryOn } from '../services/tryOnExport';
import { coverLines } from './ResultKit';
import { fitRect, pictureFit } from './studio/imageFit';
import { Sheet } from './kit/Sheet';
import { Wordmark } from './kit/Wordmark';
import { paletteFor, usePalette } from './kit/palette';
import { display, font } from './kit/text';
import { Button } from './kit/Button';
import { useImageAspect } from './studio/useImageAspect';
import { SupportLink } from './beta/SupportLink';

/** What can be shared: the finished try-on and the look's garments. */
export type ShareRequest = { uri: string; items: WardrobeItem[]; title: string; daily?: boolean };

const OUTPUT_WIDTH = 1080;
// iOS does not always report the end of loading a local file: the poster does not wait for it for ever.
const LOAD_PATIENCE = 2500;
// In units of a 360-wide card (640 tall): its margin, the corner of the photo, the wordmark's width, the least the foot keeps.
const EDGE = 14;
const CORNER = 20;
const MARK = 74;
const FOOT_MIN = 78;

/**
 * The look as a 9:16 card, the same in either theme: the try-on as large as the card allows, never cropped, and under it
 * the look's name beside the TryLook wordmark. Everything scales with `width`: it is shown small and captured at full size.
 */
export const SharePoster = forwardRef<ViewInstance, { request: ShareRequest; width: number; onReady?: () => void }>(function SharePoster({ request, width, onReady }, ref) {
  const t = useT();
  const c = paletteFor(true);
  const s = width / 360;
  const height = width * 16 / 9;
  const headline = coverLines(request.title, request.items, t('и')).title || t(request.daily ? 'Образ дня' : 'Мой образ');
  const aspect = useImageAspect(request.uri);
  // The caption's words are measured: a long name takes its room from the photo, never from the margin.
  const [words, setWords] = useState(0);
  const foot = Math.max(FOOT_MIN * s, words + EDGE * 2.4 * s);
  const photo = fitRect(aspect || 3 / 4, width - EDGE * 2 * s, height - EDGE * s - foot);
  // The photo and its caption are one block, centred: a wide photo leaves equal air above and below.
  const top = Math.max(EDGE * s, (height - photo.height - foot + EDGE * s) / 2);
  const F = headline.length > 30 ? 18 : 23;
  // Ready once the card is laid out as it will be captured: the photo loaded (or waited for long enough), its shape known
  // (measuring always answers in time) and the caption measured, so the photo has taken its final size.
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setLoaded(true), LOAD_PATIENCE); return () => clearTimeout(timer); }, []);
  const laidOut = loaded && words > 0 && aspect !== undefined;
  const told = useRef(false);
  useEffect(() => { if (laidOut && !told.current) { told.current = true; onReady?.(); } }, [laidOut]);
  return <View ref={ref} collapsable={false} style={{ width, height, overflow: 'hidden', backgroundColor: c.ground }}>
    <View style={{ position: 'absolute', left: EDGE * s + photo.x, top, width: photo.width, height: photo.height, borderRadius: CORNER * s, overflow: 'hidden' }}>
      <Image source={{ uri: request.uri }} resizeMode={pictureFit(aspect)} onLoadEnd={() => setLoaded(true)} style={StyleSheet.absoluteFill} />
    </View>
    <View style={[styles.foot, { left: (EDGE + 6) * s, right: (EDGE + 6) * s, top: top + photo.height + EDGE * s, gap: 16 * s }]}>
      {/* A long name the look was given sets smaller, in three lines at most. */}
      <Text onLayout={event => { const next = Math.ceil(event.nativeEvent.layout.height); setWords(value => value === next ? value : next); }}
        style={[display(headline), styles.name, { color: c.ink, fontSize: F * s, lineHeight: F * 1.26 * s, letterSpacing: -0.02 * F * s }]} numberOfLines={3}>{headline}</Text>
      <Wordmark width={MARK * s} color={c.soft} style={{ marginBottom: 3 * s }} />
    </View>
  </View>;
});

/** The sheet where the choice is made: nothing leaves the device before one of its buttons is tapped. */
function ShareChoiceSheet({ request, visible, login, onClose }: { request: ShareRequest; visible: boolean; login: string; onClose: () => void }) {
  const t = useT();
  const c = usePalette();
  const { height } = useWindowDimensions();
  const poster = useRef<ViewInstance>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<'poster' | 'photo' | null>(null);
  const [failed, setFailed] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const close = () => { if (!busy) { setFailed(false); onClose(); } };
  const sendPoster = async () => {
    if (busy || !poster.current) return;
    setBusy('poster'); setFailed(false); setShareFailed(false);
    let file: string;
    let viewShot: typeof import('react-native-view-shot');
    try {
      // A native module: an older installed build may not have it. The user is told, and nothing else goes out instead.
      viewShot = require('react-native-view-shot') as typeof import('react-native-view-shot');
      const side = OUTPUT_WIDTH / PixelRatio.get();
      file = await viewShot.captureRef(poster.current, { format: 'jpg', quality: 0.92, result: 'tmpfile', width: side, height: side * 16 / 9 });
    } catch { setFailed(true); setBusy(null); return; }
    let shared = true;
    try { await shareLocalFile(file); } catch { shared = false; }
    try { viewShot.releaseCapture(file); } catch { /* A temporary file: the system clears it anyway. */ }
    setBusy(null);
    if (shared) onClose(); else setShareFailed(true);
  };
  const sendPhoto = async () => {
    if (busy) return;
    setBusy('photo'); setFailed(false); setShareFailed(false);
    try { await shareTryOn(request.uri, login); }
    catch { setBusy(null); setShareFailed(true); return; }
    setBusy(null); onClose();
  };
  return <Sheet visible={visible} title={t('Как поделиться?')} onClose={close} dismissOnBackdrop={!busy}>
    <Text style={[font('regular'), styles.note, { color: c.soft }]}>{t('Сначала посмотри: без твоего выбора ничего не отправится.')}</Text>
    <View style={styles.preview}><View style={styles.frame}>
      <SharePoster ref={poster} request={request} width={Math.min(240, Math.round(height * 0.5 * 9 / 16))} onReady={() => setReady(true)} />
    </View></View>
    {failed ? <Text style={[font('regular'), styles.note, { color: c.accent }]}>{t('Обложка не получилась. Попробуй ещё раз или отправь только фото.')}</Text> : null}
    {shareFailed ? <Text style={[font('regular'), styles.note, { color: c.accent }]}>{t('Не удалось открыть меню «Поделиться». Попробуй ещё раз или обнови приложение.')}</Text> : null}
    {failed || shareFailed ? <SupportLink error={failed ? t('Обложка не получилась. Попробуй ещё раз или отправь только фото.') : t('Не удалось открыть меню «Поделиться». Попробуй ещё раз или обнови приложение.')} /> : null}
    <Button label={t(ready ? 'Сохранить обложку' : 'Собираю обложку…')} disabled={!ready || busy === 'photo'} busy={busy === 'poster'} onPress={() => { void sendPoster(); }} />
    <Button variant="secondary" label={t('Только фото')} disabled={busy === 'poster'} busy={busy === 'photo'} onPress={() => { void sendPhoto(); }} />
  </Sheet>;
}

/**
 * The share action of a finished look: `offer` asks cover or photo in a sheet (draw `sheet` where the
 * button lives, so it opens over that window). A browser has no captured cover: the plain photo goes.
 */
export function useShareChoice(login: string) {
  const [request, setRequest] = useState<ShareRequest | null>(null);
  const asked = useRef(0);
  const offer = (next: ShareRequest) => {
    if (Platform.OS === 'web') { void shareTryOn(next.uri, login); return; }
    const ask = ++asked.current;
    // «Образ дня» only on the day's own look; any other try-on of the day is simply a look.
    void loadValidated(accountKey(login, 'dailyLook'), decodeDailyLook).then(result => isDailyLook(result.value, next.items.map(item => item.id), localDay(new Date())), () => false)
      .then(daily => { if (asked.current === ask) setRequest({ ...next, daily }); });
  };
  const clear = () => { asked.current += 1; setRequest(null); };
  const sheet = request ? <ShareChoiceSheet key={request.uri} request={request} visible login={login} onClose={() => setRequest(null)} /> : null;
  return { offer, sheet, clear };
}

const styles = StyleSheet.create({
  foot: { position: 'absolute', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  name: { flex: 1 },
  preview: { alignItems: 'center' },
  frame: { borderRadius: RADIUS.card, borderCurve: 'continuous', overflow: 'hidden' },
  note: { fontSize: 13, lineHeight: 18 }
});
