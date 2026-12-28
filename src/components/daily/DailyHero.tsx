import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertCircle, CloudSun, EyeOff, Heart, Share2 } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { useTheme } from '../../constants/ThemeContext';
import { lookFromJob } from '../../domain/favorites';
import { failureKind } from '../../domain/tryOnFailure';
import { Plan } from '../../domain/plan';
import { successHaptic } from '../../services/haptics';
import { AppPressable } from '../AppPressable';
import { usePlan } from '../beta/PlanContext';
import { useGenerationDock } from '../GenerationDock';
import { LookActionRow } from '../LookVote';
import { Board } from '../board/Board';
import { tryOnLine } from '../tryon/statusLine';
import { useFailureReason } from '../tryon/FailureScreen';
import { useSaveLook } from '../SaveLook';
import { useShareChoice } from '../SharePoster';
import { Flash } from '../kit/Flash';
import { Button } from '../kit/Button';
import { EmptyState } from '../kit/EmptyState';
import { IconButton } from '../kit/IconButton';
import { RADIUS, TYPE } from '../../constants/theme';
import { alpha, usePalette } from '../kit/palette';
import { PieceStrip, STRIP_H } from '../kit/PieceStrip';
import { display, fitLines, font } from '../kit/text';
import { useReducedMotion } from '../kit/motion';
import { DevelopingImage } from '../studio/DevelopingImage';
import { useImageAspect } from '../studio/useImageAspect';
import { DailyHeroInput } from './heroInput';
import { useDailyTryOn } from './useDailyTryOn';
import { StartSteps } from '../start/StartSteps';

const NATIVE = Platform.OS !== 'web';
/** The title block over the hero: «Образ дня» and the weather line under it. */
const TITLE_H = 38 + 24;
/**
 * Under the board (or the try-on running in its place): the name and the line take three lines together (a long name
 * two and the line one, else one and two), then the buttons. The same height either way: nothing moves.
 */
const TEXT_H = 28 + 4 + 42;
const BELOW_BOARD = 14 + TEXT_H + 14 + 52 + 14;
/** Under the photo: the name (one or two lines) and one line sit over the photo's faded foot, then the buttons. */
const BELOW_PHOTO = 56 + 4 + 21 + 16 + 52 + 14;
const OVERLAP = 30;
/** The strip of the look's pieces laid over the photo's foot, on a phone with the room for it. */
const STRIP_FROM = 460;
/** A name that will not fit one line at 22 pt (Golos semibold runs about half its size a letter): it takes two. */
const nameLines = (title: string, width: number) => (title.length * 11.6 > width ? 2 : 1);

/**
 * «Образ дня» at the top of the home (direction A, with B's in-place try-on). It is one screen high and the feed's
 * heading peeks under it.
 *
 * - photo: a finished try-on of exactly today's outfit (today or earlier, bags and accessories aside): the person in it,
 *   edge to edge and under the status bar, a soft shade into the stage at its foot, the look's pieces in a strip over it,
 *   its name and one plain line, «В избранное» and share. A tap on the photo opens the try-on (До | После, Скачать).
 * - board: the look as its board (equal cells), its name and why it works, one primary «Примерить» (and the heart). The
 *   tap starts the try-on through the dock in place: the board cross-fades into the running try-on (DevelopingImage, the
 *   honest status line under it), which holds until the picture is decoded, then the flash and the photo.
 * - generating, also when the beta put it on by itself (useDailyTryOn, behind canAutoTryOn).
 * - failed: the board again with «Примерить» and why (nothing was charged).
 * - «Сегодня без образа дня» with the closest fix; every look put aside; no clothes yet; the day's choice being read.
 */
export function DailyHero({ input, login, items, modelUri }: { input: DailyHeroInput; login: string; items: WardrobeItem[]; modelUri?: string }) {
  const t = useT();
  const c = usePalette();
  const { isDark } = useTheme();
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const dock = useGenerationDock();
  const plan = usePlan().plan ?? undefined;
  const reasonOf = useFailureReason();
  const ready = input.state === 'ready' && Boolean(input.selection?.length);
  const tryon = useDailyTryOn({ login, items, outfit: ready ? input.selection : null, modelUri });
  const job = ready ? tryon.job : undefined;
  const phase = ready ? tryon.phase : null;

  // Geometry: the hero is one screen high (the feed's heading peeks under it on a usual phone).
  const titleTop = input.topInset + 12;
  const peek = input.viewport >= 640 ? 54 : 0;
  const heroHeight = Math.max(420, input.viewport - peek);
  const stageTop = titleTop + TITLE_H + 10;
  const boardHeight = Math.max(200, heroHeight - stageTop - BELOW_BOARD);
  const photoHeight = Math.max(300, heroHeight - BELOW_PHOTO + OVERLAP);
  // A one-line name sits lower, by the line it does not take: the buttons stay where they are.
  const photoTextTop = photoHeight - OVERLAP + (nameLines(input.title, width - 40) > 1 ? 0 : 28);


  // The board gives way to the running try-on in its place (a cross-fade), and the try-on to the photo under the flash.
  const running = phase === 'generating';
  const fade = useRef(new Animated.Value(running ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { fade.setValue(running ? 1 : 0); return; }
    Animated.timing(fade, { toValue: running ? 1 : 0, duration: 450, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }).start();
  }, [running, reduced]);
  const [flashShot, setFlashShot] = useState(0);
  // The picture's shape is read while it develops, so the photo stands at once when the flash goes off.
  useImageAspect(job?.result?.imageUri);
  // One frame for every state, the flash always its last child: it plays on across the switch from the try-on to the photo.
  const frame = (height: number, body: ReactNode) => <View style={{ height }}>{body}<Flash fire={flashShot} /></View>;

  const title = (
    <View style={[styles.titleBlock, { top: titleTop, paddingRight: 20 + input.helpRoom }]} pointerEvents="box-none">
      <Text accessibilityRole="header" allowFontScaling={false} style={[TYPE.screen, display(t('Образ дня')), width < 360 && styles.titleNarrow, { color: c.ink }]}
        {...fitLines(t('Образ дня'), 1, 0.8)}>{t('Образ дня')}</Text>
      {input.state === 'empty' || input.state === 'cantDress' ? null : input.weatherLine ? (
        <AppPressable accessibilityRole="button" accessibilityLabel={`${t('Погода и стиль')}: ${input.weatherLine}`} hitSlop={10} onPress={input.onWeather} style={styles.subPress}>
          <Text style={[font('regular'), styles.sub, { color: phase === 'photo' ? c.ink : c.soft }]} numberOfLines={1}>{input.weatherLine}</Text>
        </AppPressable>
      ) : input.weatherLoading ? (
        <Text style={[font('regular'), styles.sub, { color: c.soft }]} numberOfLines={1}>{t('Определяем погоду…')}</Text>
      ) : (
        <AppPressable accessibilityRole="button" hitSlop={10} onPress={input.onEnableWeather} style={styles.subPress}>
          <Text style={[font('medium'), styles.sub, styles.link, { color: c.ink }]} numberOfLines={1}>{t('Включить погоду')}</Text>
        </AppPressable>
      )}
    </View>
  );

  // No clothes, or nothing to dress in.
  if (input.state === 'empty' || input.state === 'cantDress') {
    // Not a dead end: what is still missing, each step a tap away, and the ready-made garments for whoever has nothing at hand.
    return <View style={{ minHeight: input.viewport, paddingTop: titleTop + 38 + 6, paddingHorizontal: 20, paddingBottom: 24 }}>
      {title}
      <Text style={[font('regular'), styles.startText, { color: c.soft }]}>{t('Каждый день здесь будет готовый образ из твоих вещей, сразу на тебе. Для этого нужно немного:')}</Text>
      <StartSteps items={items} modelUri={modelUri} />
    </View>;
  }
  // Nothing fits well enough today, or every look of the day put aside: said calmly, with the one thing that helps.
  if (input.state === 'miss' || input.state === 'exhausted') {
    const miss = input.state === 'miss';
    return frame(stageTop + 250, <>
      {title}
      <View style={[styles.calm, { top: stageTop }]}>
        <EmptyState icon={miss ? CloudSun : EyeOff} title={miss ? t('Сегодня без образа дня') : t('Все образы дня скрыты')} hint={miss ? input.fix : t('Их можно вернуть.')}
          actionLabel={miss ? (input.fixAdds ? t('Добавить') : t('Погода и стиль')) : t('Вернуть')}
          onAction={miss ? (input.fixAdds ? input.onWardrobe : input.onTuning) : input.onRestore} />
      </View>
    </>);
  }

  if (phase === 'photo' && job?.result) {
    return frame(heroHeight, <>
      <HeroPhoto uri={job.result.imageUri} width={width} height={photoHeight} topInset={input.topInset} onOpen={() => dock.open(job.id)} />
      {photoHeight >= STRIP_FROM ? <PieceStrip items={input.selection!} width={width - 40} style={[styles.strip, { top: photoTextTop - 14 - STRIP_H }]} /> : null}
      {title}
      <View style={[styles.below, { top: photoTextTop }]}>
        <AppPressable accessibilityRole="button" feedback={false} accessibilityLabel={`${input.title}. ${input.line}`} accessibilityHint={t('Открыть образ')} onPress={input.onOpen}>
          <Text style={[TYPE.title, display(input.title), { color: c.ink }]} numberOfLines={2}>{input.title}</Text>
          <Text style={[font('regular'), styles.photoLine, { color: c.soft }]} numberOfLines={1}>{input.line || input.selection!.map(item => item.name).join(', ')}</Text>
        </AppPressable>
        <PhotoActions job={job} login={login} title={input.title} items={input.selection!} />
      </View>
    </>);
  }

  // The board, or the try-on running in its place; while the day's choice is read, the same frame waits empty.
  const twoLines = ready && nameLines(input.title, width - 40) > 1;
  const lineText = !ready ? t('Смотрим, что у тебя есть…')
    : running && job ? tryOnLine(job.id, job.progress, t)
    : phase === 'failed' && job ? failedLine(job, t, reasonOf, modelUri, plan)
    : input.line;
  return frame(heroHeight, <>
    {title}
    <View style={[styles.stage, { top: stageTop, height: boardHeight }]}>
      {ready ? <Animated.View pointerEvents={running ? 'none' : 'box-none'} style={[StyleSheet.absoluteFill, { opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
        <Board items={input.selection!} width={width - 40} height={boardHeight} onPiece={() => input.onOpen()} accessibilityLabel={input.title} />
      </Animated.View> : null}
      {running && job ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <DevelopingImage key={job.id} revealKey={job.id} photoUri={job.progress?.previewUrl || job.sourceUri || modelUri || null} resultUri={job.status === 'succeeded' ? job.result?.imageUri || null : null}
          developing={job.status === 'pending'} isDark={isDark} startedAt={job.createdAt} stage={job.progress?.stage} garments={input.selection!.map(item => item.imageUri)} flashCut
          // The picture decoded: the flash goes off and the photo takes the hero under it.
          onRevealStart={() => { setFlashShot(shot => shot + 1); successHaptic(); }} onRevealEnd={tryon.onRevealed}>
          {job.result ? <Image source={{ uri: job.result.imageUri }} resizeMode="contain" style={StyleSheet.absoluteFill} /> : null}
        </DevelopingImage>
      </Animated.View> : null}
    </View>
    <View style={[styles.below, { top: stageTop + boardHeight + 14 }]}>
      <AppPressable accessibilityRole="button" feedback={false} disabled={!ready} accessibilityLabel={ready ? `${input.title}. ${lineText}` : lineText}
        accessibilityHint={ready ? t('Открыть образ') : undefined} onPress={input.onOpen}>
        <View style={styles.textBlock}>
          <Text style={[TYPE.title, display(input.title), { color: ready ? c.ink : c.faint }]} numberOfLines={twoLines ? 2 : 1}>{ready ? input.title : ' '}</Text>
          <View style={styles.lineRow}>
            {phase === 'failed' ? <AlertCircle size={15} strokeWidth={1.75} color={c.accent} /> : null}
            <Text accessibilityLiveRegion={running ? 'polite' : undefined} style={[font('regular'), styles.line, { color: phase === 'failed' ? c.ink : c.soft }]} numberOfLines={twoLines ? 1 : 2}>{lineText}</Text>
          </View>
        </View>
      </AppPressable>
      <View style={styles.actions}>
        {!ready ? null : running && job ? (
          <Button variant="secondary" label={t('Открыть примерку')} onPress={() => dock.open(job.id)} />
        ) : input.save ? (
          <LookActionRow look={input.save} onAdded={input.onSaved}>
            <Button label={t('Примерить')} onPress={input.onTryOn} />
          </LookActionRow>
        ) : null}
      </View>
    </View>
  </>);
}

type Reason = ReturnType<typeof useFailureReason>;
/** Why the day's try-on did not finish, in the words of the try-on's own error screens: nothing was charged. */
function failedLine(job: { status: 'pending' | 'succeeded' | 'failed' | 'retry'; error?: string }, t: (key: string, vars?: Record<string, string | number>) => string, reasonOf: Reason, modelUri?: string, plan?: Plan) {
  const kind = failureKind({ status: job.status, error: job.error, plan });
  if (kind === 'limit') return t('Примерки закончились');
  // A photo the try-on could not use says what is wrong with it; anything else, plainly, without the server's words.
  const reason = kind === 'photo' ? reasonOf(kind, job.error, modelUri, plan) : '';
  return reason ? `${t('Не получилось. Лимит не списан.')} ${reason}` : t('Не получилось. Лимит не списан.');
}

/** The finished look edge to edge, its top under the status bar; a soft shade at the top for the title and into the stage at its foot. */
function HeroPhoto({ uri, width, height, topInset, onOpen }: { uri: string; width: number; height: number; topInset: number; onOpen: () => void }) {
  const t = useT();
  const c = usePalette();
  const aspect = useImageAspect(uri);
  // Covers the box without distortion: the picture's own shape scaled up, the head kept (the crop falls mostly to the feet).
  // It starts under the status bar, so the head is never behind the island; the page's colour runs into its top edge.
  const rect = useMemo(() => {
    const shape = aspect || 3 / 4;
    const room = height - topInset;
    const scale = Math.max(width / shape, room);
    const w = scale * shape, h = scale;
    return { left: (width - w) / 2, top: topInset - Math.min(topInset, (h - room) * 0.18), width: w, height: h };
  }, [aspect, width, height, topInset]);
  const clear = alpha(c.ground, 0);
  const veil = alpha(c.ground, 0.8);
  return (
    <View style={[styles.photo, { height }]}>
      <AppPressable feedback={false} accessibilityRole="imagebutton" accessibilityLabel={t('Открыть примерку')} onPress={onOpen} style={StyleSheet.absoluteFill}>
        {aspect !== undefined ? <Image source={{ uri }} resizeMode="stretch" fadeDuration={0} style={{ position: 'absolute', ...rect }} /> : null}
      </AppPressable>
      {rect.top > 0 ? <LinearGradient pointerEvents="none" colors={[c.ground, clear]} style={[styles.shadeTop, { top: rect.top, height: 36 }]} /> : null}
      <LinearGradient pointerEvents="none" colors={[veil, clear]} style={[styles.shadeTop, { height: topInset + 120 }]} />
      <LinearGradient pointerEvents="none" colors={[clear, c.ground]} locations={[0, 0.92]} style={[styles.shadeBottom, { height: Math.round(height * 0.42) }]} />
    </View>
  );
}

/** «В избранное» (the heart, «В избранном» once kept) and share, for the photo of the day. */
function PhotoActions({ job, login, title, items }: { job: Parameters<typeof lookFromJob>[0]; login: string; title: string; items: WardrobeItem[] }) {
  const t = useT();
  const look = useMemo(() => lookFromJob(job), [job.id, job.result?.imageUri]);
  const favorite = useSaveLook(look);
  const sharing = useShareChoice(login);
  const uri = job.result?.imageUri;
  return (
    <View style={[styles.actions, styles.photoActions]}>
      <Button label={t(favorite.saved ? 'В избранном' : 'В избранное')} icon={Heart} marked={favorite.saved} busy={favorite.busy} variant={favorite.saved ? 'secondary' : 'primary'}
        onPress={() => { void favorite.toggle(); }} style={styles.grow} />
      <IconButton icon={Share2} size={52} label={t('Поделиться')} onPress={() => { if (uri) sharing.offer({ uri, items, title }); }} />
      {sharing.sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  titleBlock: { position: 'absolute', left: 20, right: 0, zIndex: 2 },
  titleNarrow: { fontSize: 27 },
  subPress: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 24, justifyContent: 'center' },
  sub: { fontSize: 15, lineHeight: 21 },
  link: { textDecorationLine: 'underline' },
  calm: { position: 'absolute', left: 20, right: 20 },
  startText: { fontSize: 15, lineHeight: 21, marginBottom: 14 },
  stage: { position: 'absolute', left: 20, right: 20, borderRadius: RADIUS.card, borderCurve: 'continuous', overflow: 'hidden' },
  below: { position: 'absolute', left: 20, right: 20 },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 4 },
  line: { flex: 1, fontSize: 15, lineHeight: 21 },
  photoLine: { fontSize: 15, lineHeight: 21, marginTop: 4 },
  actions: { marginTop: 14, minHeight: 52 },
  photoActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  grow: { flex: 1 },
  photo: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  shadeTop: { position: 'absolute', left: 0, right: 0, top: 0 },
  shadeBottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  strip: { position: 'absolute', left: 20 },
  textBlock: { height: TEXT_H },
});
