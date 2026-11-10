import type { ViewInstance } from 'react-native';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { Image, PixelRatio, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { WardrobeItem } from '../data/mock';
import { STAGE } from '../constants/theme';
import { Lang, localeFor, useLanguage, useT } from '../constants/i18n';
import { useTheme } from '../constants/ThemeContext';
import { decodeDailyLook, isDailyLook, localDay } from '../domain/dailyLook';
import { accountKey } from '../services/accountStorage';
import { loadValidated } from '../services/storage';
import { shareLocalFile, shareTryOn } from '../services/tryOnExport';
import { coverLines } from './ResultKit';
import { useTryOnJobs } from './TryOnJobsContext';
import { fitRect, pictureFit } from './studio/imageFit';
import { StudioSheet } from './studio/StudioSheet';
import { useImageAspect } from './studio/useImageAspect';
import { Wordmark, WORDMARK_RATIO } from './studio/Wordmark';
import { font, mono } from './studio/studio';
import { ExitNumber } from './stage/ExitNumber';
import { exitOfPicture, exitText } from './stage/exits';
import { STAGE_IMAGES } from './stage/images';
import { StageButton } from './stage/StageButton';
import { exitPlacement } from './runway/runway';

/** What can be shared: the finished try-on and the look's garments. */
export type ShareRequest = { uri: string; items: WardrobeItem[]; title: string; daily?: boolean };

const OUTPUT_WIDTH = 1080;
// iOS does not always report the end of loading a local file: the poster does not wait for it for ever.
const LOAD_PATIENCE = 2500;
// In units of a 360-wide card (640 tall): the side margin, the wordmark's top and width, the air under it.
const EDGE = 20;
const TOP = 20;
const MARK = 122;
const UNDER_MARK = 16;
// The least the foot keeps for the caption, and the air above and below it there.
const STRIP_MIN = 96;
const FOOT_AIR = 16;
// The tallest the exit number's digits may be on the card.
const DIGITS = 96;

/** The issue's date in words: «10 ноября 2026», «November 10, 2026», «2026年11月10日». */
export function issueDate(at: number, lang: Lang) {
  const date = new Date(at);
  // A cover writes the Russian year bare, without «г.».
  if (lang === 'ru') return `${date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })} ${date.getFullYear()}`;
  return date.toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * The look as a 9:16 show card, the same in either theme: the show's black, the TryLook wordmark in Inter Tight at the
 * top with what the card is («Мой образ», «Образ дня») in mono, the try-on as large as the card allows (never cropped,
 * never under a word), its exit number huge at the photo's lower-left edge when the journal knows it, and beside it the
 * look's name and a mono line with the date. Everything scales with `width`: it is shown small and captured at full size.
 */
export const SharePoster = forwardRef<ViewInstance, { request: ShareRequest; width: number; exit?: string; onReady?: () => void }>(function SharePoster({ request, width, exit, onReady }, ref) {
  const t = useT();
  const { lang } = useLanguage();
  const s = width / 360;
  const height = width * 16 / 9;
  const ink = STAGE.text;
  const soft = STAGE.textSoft;
  const cover = coverLines(request.title, request.items, t('и'));
  const headline = cover.title || t('Мой образ');
  // The issue is the day the card is made, said in the language the app speaks now.
  const [madeAt] = useState(Date.now);
  const issued = issueDate(madeAt, lang);
  const aspect = useImageAspect(request.uri);
  // The number, in card units: it rises over the photo's lower edge by a third of its digits; the caption stands beside it.
  const place = exit ? exitPlacement(exit, 360, DIGITS, 0.3) : null;
  // The caption's words are measured: a long name takes its room from the photo, never from the margin.
  const [words, setWords] = useState(0);
  const head = TOP * s + MARK * s * WORDMARK_RATIO + UNDER_MARK * s;
  const foot = Math.max(STRIP_MIN * s, words + FOOT_AIR * 2 * s, place ? (place.below + FOOT_AIR) * s : 0);
  const photo = fitRect(aspect || 3 / 4, width, height - head - foot);
  const captionLeft = place ? place.captionLeft * s : EDGE * s;
  // Ready once the card is laid out as it will be captured: the photo loaded (or waited for long enough), its shape known
  // (measuring always answers in time) and the caption measured, so the photo has taken its final size.
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setLoaded(true), LOAD_PATIENCE); return () => clearTimeout(timer); }, []);
  const laidOut = loaded && words > 0 && aspect !== undefined;
  const told = useRef(false);
  useEffect(() => { if (laidOut && !told.current) { told.current = true; onReady?.(); } }, [laidOut]);
  const note = { fontSize: 10 * s, lineHeight: 14 * s, letterSpacing: 1.4 * s };
  return <View ref={ref} collapsable={false} style={{ width, height, overflow: 'hidden', backgroundColor: STAGE.black }}>
    <View style={[styles.head, { top: TOP * s, left: EDGE * s, right: EDGE * s }]}>
      <Wordmark width={MARK * s} color={ink} />
      <Text style={[mono(500), note, styles.caps, { color: soft, flexShrink: 1 }]} numberOfLines={1}>{t(request.daily ? 'Образ дня' : 'Мой образ')}</Text>
    </View>
    <View style={{ position: 'absolute', left: photo.x, top: head, width: photo.width, height: photo.height, overflow: 'hidden' }}>
      <Image source={{ uri: request.uri }} resizeMode={pictureFit(aspect)} onLoadEnd={() => setLoaded(true)} style={StyleSheet.absoluteFill} />
      {place ? <Image source={STAGE_IMAGES.shadeCornerBottomLeftDark.source} resizeMode="stretch" fadeDuration={0}
        style={{ position: 'absolute', left: -photo.x, top: photo.height - place.rise * 3.4 * s, width: place.width * 1.55 * s, height: place.rise * 3.4 * s }} /> : null}
    </View>
    {place && exit ? <ExitNumber value={exit} height={DIGITS * s} maxWidth={360 * 0.38 * s} roll={false} color={ink}
      style={{ position: 'absolute', left: place.left * s, top: head + photo.height + place.top * s }} /> : null}
    <View style={{ position: 'absolute', left: captionLeft, right: EDGE * s, top: head + photo.height + FOOT_AIR * s }}
      onLayout={event => { const next = Math.ceil(event.nativeEvent.layout.height); setWords(value => value === next ? value : next); }}>
      {/* A long name the look was given sets smaller, in three lines at most. */}
      <Text style={[font('semibold'), { color: ink, letterSpacing: -0.3 * s }, headline.length > 30 ? { fontSize: 19 * s, lineHeight: 23 * s } : { fontSize: 24 * s, lineHeight: 28 * s }]}
        numberOfLines={3}>{headline}</Text>
      <View style={[styles.line, { marginTop: 8 * s, gap: 7 * s }]}>
        <View style={{ width: 6 * s, height: 6 * s, borderRadius: 3 * s, backgroundColor: STAGE.tally }} />
        <Text style={[mono(500), note, styles.caps, { color: soft, flexShrink: 1 }]} numberOfLines={2}>{issued}</Text>
      </View>
    </View>
  </View>;
});

/** The sheet where the choice is made: nothing leaves the device before one of its buttons is tapped. */
function ShareChoiceSheet({ request, visible, login, onClose }: { request: ShareRequest; visible: boolean; login: string; onClose: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  // The exit this look was, when the journal has its picture: the card carries its number.
  const { jobs } = useTryOnJobs();
  const exitAt = exitOfPicture(jobs, request.uri);
  const exit = exitAt ? exitText(exitAt, jobs) : undefined;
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
      <SharePoster ref={poster} request={request} exit={exit} width={Math.min(240, Math.round(height * 0.5 * 9 / 16))} onReady={() => setReady(true)} />
    </View></View>
    {failed ? <Text style={[font('regular'), styles.note, { color: colors.danger }]}>{t('Обложка не получилась. Попробуй ещё раз или отправь только фото.')}</Text> : null}
    {shareFailed ? <Text style={[font('regular'), styles.note, { color: colors.danger }]}>{t('Не удалось открыть меню «Поделиться». Попробуй ещё раз или обнови приложение.')}</Text> : null}
    <StageButton label={t(ready ? 'Сохранить обложку' : 'Собираю обложку…')} disabled={!ready || busy === 'photo'} busy={busy === 'poster'} onPress={() => { void sendPoster(); }} />
    <StageButton variant="secondary" label={t('Только фото')} disabled={busy === 'poster'} busy={busy === 'photo'} onPress={() => { void sendPhoto(); }} />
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
  head: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  caps: { textTransform: 'uppercase' },
  line: { flexDirection: 'row', alignItems: 'center' },
  preview: { alignItems: 'center' },
  // The card in the sheet: squared, a hairline round it so its black reads on the show's graphite.
  frame: { borderRadius: 2, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(242,240,235,0.2)' },
  note: { fontSize: 13, lineHeight: 18 }
});
