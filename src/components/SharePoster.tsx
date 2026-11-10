import type { ViewInstance } from 'react-native';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { Image, PixelRatio, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { WardrobeItem } from '../data/mock';
import { PaperName, RADII } from '../constants/theme';
import { Lang, localeFor, useLanguage, useT } from '../constants/i18n';
import { useTheme } from '../constants/ThemeContext';
import { decodeDailyLook, isDailyLook, localDay } from '../domain/dailyLook';
import { accountKey } from '../services/accountStorage';
import { loadValidated } from '../services/storage';
import { shareLocalFile, shareTryOn } from '../services/tryOnExport';
import { coverLines } from './ResultKit';
import { PillButton } from './ui/PillButton';
import { fitRect, pictureFit } from './studio/imageFit';
import { onPaper, paperForLook } from './studio/paper';
import { PaperSurface } from './studio/PaperBackdrop';
import { RESULT_RADIUS } from './studio/resultLayout';
import { StudioSheet } from './studio/StudioSheet';
import { useImageAspect } from './studio/useImageAspect';
import { Wordmark, WORDMARK_RATIO } from './studio/Wordmark';
import { font, serif } from './studio/studio';

/** What can be shared: the finished try-on and the look's garments. */
export type ShareRequest = { uri: string; items: WardrobeItem[]; title: string; daily?: boolean };

const OUTPUT_WIDTH = 1080;
// iOS does not always report the end of loading a local file: the poster does not wait for it for ever.
const LOAD_PATIENCE = 2500;
// In units of a 360-wide cover (640 tall): the paper around the print, above the masthead, and the issue's line.
const EDGE = 20;
const TOP = 14;
const ISSUE = 16;
// The least the foot of the cover keeps for the headline and the pieces, and the air above and below them there.
const STRIP_MIN = 100;
const FOOT_AIR = 14;
// The masthead takes its paper's ink; on peony the spec's deep cherry.
const MASTHEAD_INK: Partial<Record<PaperName, string>> = { peony: '#7A0F2B' };

/** The issue's date in words: «10 ноября 2026», «November 10, 2026», «2026年11月10日». */
export function issueDate(at: number, lang: Lang) {
  const date = new Date(at);
  // A cover writes the Russian year bare, without «г.».
  if (lang === 'ru') return `${date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })} ${date.getFullYear()}`;
  return date.toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'long', year: 'numeric' });
}

const lower = (text: string) => text.charAt(0).toLocaleLowerCase() + text.slice(1);

/**
 * The look as a 9:16 magazine cover, the same in either theme, all of it on the look's own paper: the TryLook masthead
 * across the top with the issue's line under it, the try-on printed whole below (never cropped, never under a word: a
 * full-length photo leaves no room above the head for a masthead), and at the foot its headline and the pieces it does
 * not name. Everything scales with `width`: it is shown small and captured at full size.
 */
export const SharePoster = forwardRef<ViewInstance, { request: ShareRequest; width: number; onReady?: () => void }>(function SharePoster({ request, width, onReady }, ref) {
  const t = useT();
  const { lang } = useLanguage();
  const s = width / 360;
  const height = width * 16 / 9;
  const paper = paperForLook(request.items);
  const { ink, soft } = onPaper(paper);
  const cover = coverLines(request.title, request.items, t('и'));
  const headline = cover.title || t('Мой образ');
  const credits = cover.rest.map((item, index) => index ? lower(item.name) : item.name).join(', ');
  // The issue is the day the cover is made, said in the language the app speaks now.
  const [madeAt] = useState(Date.now);
  const issued = issueDate(madeAt, lang);
  const aspect = useImageAspect(request.uri);
  // The masthead spans the cover's column; the print stands under it as large as the foot allows (3:4 until measured).
  // The foot's words are measured: a headline of two or three lines takes its room from the print, never from the margin.
  const [words, setWords] = useState(0);
  const column = width - EDGE * 2 * s;
  const head = TOP * s + column * WORDMARK_RATIO + ISSUE * s;
  const foot = Math.max(STRIP_MIN * s, words + FOOT_AIR * 2 * s);
  const photo = fitRect(aspect || 3 / 4, column, height - head - foot);
  // Ready once the cover is laid out as it will be captured: the photo loaded (or waited for long enough), its shape known
  // (measuring always answers in time) and the foot's words measured, so the print has taken its final size.
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setLoaded(true), LOAD_PATIENCE); return () => clearTimeout(timer); }, []);
  const laidOut = loaded && words > 0 && aspect !== undefined;
  const told = useRef(false);
  useEffect(() => { if (laidOut && !told.current) { told.current = true; onReady?.(); } }, [laidOut]);
  const small = { fontSize: 10.5 * s, lineHeight: 14 * s, letterSpacing: 0.3 * s };
  return <View ref={ref} collapsable={false} style={{ width, height, overflow: 'hidden' }}>
    <PaperSurface paper={paper} />
    <View style={{ paddingTop: TOP * s, paddingHorizontal: EDGE * s }}>
      <Wordmark width={column} color={MASTHEAD_INK[paper] || ink} />
      {/* The issue: what it is and its date, two facts side by side, tucked under the masthead's baseline. */}
      <View style={[styles.issue, { height: ISSUE * s, marginTop: -4 * s }]}>
        <Text style={[font('medium'), small, { color: ink }]} numberOfLines={1}>{t(request.daily ? 'Образ дня' : 'Мой образ')}</Text>
        <Text style={[font('medium'), small, { color: ink }]} numberOfLines={1}>{issued}</Text>
      </View>
    </View>
    <View style={[styles.photo, { width: photo.width, height: photo.height, marginTop: 4 * s, borderRadius: RADII.print * s }]}>
      <Image source={{ uri: request.uri }} resizeMode={pictureFit(aspect)} onLoadEnd={() => setLoaded(true)} style={StyleSheet.absoluteFill} />
    </View>
    <View style={[styles.strip, { paddingHorizontal: EDGE * s }]}>
      <View style={{ gap: 6 * s }} onLayout={event => { const next = Math.ceil(event.nativeEvent.layout.height); setWords(value => value === next ? value : next); }}>
        {/* A long name the look was given sets smaller, in three lines at most. */}
        <Text style={[serif('light'), { color: ink, letterSpacing: -0.4 * s }, headline.length > 34 ? { fontSize: 23 * s, lineHeight: 27 * s } : { fontSize: 30 * s, lineHeight: 34 * s }]}
          numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.8}>{headline}</Text>
        {credits ? <Text style={[font('regular'), { color: soft, fontSize: 13 * s, lineHeight: 18 * s }]} numberOfLines={3}>{credits}</Text> : null}
      </View>
    </View>
  </View>;
});

/** The sheet where the choice is made: nothing leaves the device before one of its buttons is tapped. */
function ShareChoiceSheet({ request, visible, login, onClose }: { request: ShareRequest; visible: boolean; login: string; onClose: () => void }) {
  const t = useT();
  const { colors } = useTheme();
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
  return <StudioSheet visible={visible} title={t('Как поделиться?')} onClose={close} dismissOnBackdrop={!busy}>
    <Text style={[font('regular'), styles.note, { color: colors.muted }]}>{t('Сначала посмотри: без твоего выбора ничего не отправится.')}</Text>
    <View style={styles.preview}><View style={styles.frame}>
      <SharePoster ref={poster} request={request} width={Math.min(240, Math.round(height * 0.5 * 9 / 16))} onReady={() => setReady(true)} />
    </View></View>
    {failed ? <Text style={[font('regular'), styles.note, { color: colors.danger }]}>{t('Обложка не получилась. Попробуй ещё раз или отправь только фото.')}</Text> : null}
    {shareFailed ? <Text style={[font('regular'), styles.note, { color: colors.danger }]}>{t('Не удалось открыть меню «Поделиться». Попробуй ещё раз или обнови приложение.')}</Text> : null}
    <PillButton label={t(ready ? 'Сохранить обложку' : 'Собираю обложку…')} disabled={!ready || busy === 'photo'} busy={busy === 'poster'} onPress={() => { void sendPoster(); }} />
    <PillButton variant="secondary" label={t('Только фото')} disabled={busy === 'poster'} busy={busy === 'photo'} onPress={() => { void sendPhoto(); }} />
  </StudioSheet>;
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
  issue: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  photo: { alignSelf: 'center', overflow: 'hidden' },
  strip: { flex: 1, justifyContent: 'center' },
  preview: { alignItems: 'center' },
  frame: { borderRadius: RESULT_RADIUS, overflow: 'hidden' },
  note: { fontSize: 13, lineHeight: 18 }
});
