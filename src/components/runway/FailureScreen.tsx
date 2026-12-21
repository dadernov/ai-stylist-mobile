import { useEffect, useRef, useState } from 'react';
import { Image, LayoutChangeEvent, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Users, WifiOff } from 'lucide-react-native';
import { localeFor, useLanguage, useT } from '../../constants/i18n';
import { FailureKind, autoRetrySeconds, humanReason, photoReason, refusedProblems } from '../../domain/tryOnFailure';
import { mainIssue } from '../../domain/photoFitness';
import { knownPhotoIssues, usePhotoWords } from '../PhotoAdvice';
import { Plan } from '../../domain/plan';
import { useImageAspect } from '../studio/useImageAspect';
import { display, font, isCJK } from '../studio/studio';
import { StageButton } from '../stage/StageButton';
import { stageColors, useStageColors } from '../stage/tokens';
import { MoreTryonsAction, useMoreTryons } from '../beta/MoreTryons';

/**
 * The one extra line under a failure, in the interface's language: the refused photo's problems (from the server's 422
 * words, else this photo's own check), or the server's own sentence when it says something the screen does not.
 */
export function useFailureReason() {
  const words = usePhotoWords();
  return (kind: FailureKind, error: string | null | undefined, photoUri: string | null | undefined, plan?: Plan) => {
    if (kind === 'photo') {
      const named = refusedProblems(error).map(code => words.reason(code)).filter(Boolean);
      if (named.length) return named.join(', ');
      return words.reason(mainIssue(knownPhotoIssues(photoUri))) || photoReason(error);
    }
    if (kind === 'server' || (kind === 'limit' && !plan)) return humanReason(error);
    return '';
  };
}

/** How many times each try-on has been sent again by itself while offline: the wait grows (10, 20, 30 s). */
const autoAttempts = new Map<string, number>();

export type FailureScreenProps = {
  kind: FailureKind;
  /** The try-on's id: its automatic retries are counted across the windows it shows in. */
  jobKey: string;
  /** The person's photo: dimmed behind a server failure, framed in the tally's light when it was refused. */
  photoUri?: string | null;
  plan?: Plan;
  /** One more plain line: the server's own words, or the photo's problem («Не видно стоп»). */
  reason?: string;
  /** «Повторить» (server, offline). Without it there is no retry. */
  onRetry?: () => void;
  /** A retry is on its way. */
  retrying?: boolean;
  /** «Заменить фото» (the photo was refused). */
  onReplacePhoto?: () => void;
  /** «Написать в поддержку»; without it the link is not shown. */
  onSupport?: () => void;
  /** On screen and awake: the offline countdown runs only then. */
  active?: boolean;
  /** Force a light (the try-on's runway in the show); by default the theme's. */
  light?: 'show' | 'studio';
  /** Where it is shown, sent with «Запросить ещё примерки» (the limit in the beta). */
  screen?: string;
};

/**
 * A try-on that did not finish, as a screen of its own on the stage: no progress, no percent, no stylist's line, nothing
 * left over from the run. The message in display type, one plain line, one button, and the support link under it.
 *
 * - offline: «Нет сети», the try-on goes again by itself, the seconds counting down large, «Повторить сейчас».
 * - server: «Не получилось», «Лимит не списан», the photo dimmed behind, «Повторить».
 * - limit: «На этот месяц примерки закончились», «0 из 25» large, the renewal date; no retry.
 * - photo: «Это фото не подходит», the refused photo in a frame of tally light, «Заменить фото».
 */
export function FailureScreen({ kind, jobKey, photoUri, plan, reason, onRetry, retrying, onReplacePhoto, onSupport, active = true, light, screen = 'tryon-limit' }: FailureScreenProps) {
  const t = useT();
  const { lang } = useLanguage();
  const theme = useStageColors();
  const c = light ? stageColors(light === 'show') : theme;
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const [hero, setHero] = useState({ width: 0, height: 0 });
  const measure = (event: LayoutChangeEvent) => {
    const { width: w, height: h } = event.nativeEvent.layout;
    setHero(value => (value.width === Math.round(w) && value.height === Math.round(h) ? value : { width: Math.round(w), height: Math.round(h) }));
  };

  // Offline: the try-on is sent again by itself when the count reaches zero; each failed attempt waits longer.
  const attempt = autoAttempts.get(jobKey) || 0;
  const wait = autoRetrySeconds(attempt);
  const [left, setLeft] = useState(wait);
  const fired = useRef(false);
  const counting = kind === 'offline' && Boolean(onRetry) && active && !retrying;
  useEffect(() => { setLeft(wait); fired.current = false; }, [jobKey, kind, wait]);
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => setLeft(value => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [counting]);
  useEffect(() => {
    if (!counting || left > 0 || fired.current) return;
    fired.current = true;
    autoAttempts.set(jobKey, attempt + 1);
    onRetry?.();
  }, [counting, left]);
  const retryNow = () => { autoAttempts.set(jobKey, attempt + 1); fired.current = true; onRetry?.(); };

  const beta = plan?.kind === 'beta';
  // The beta's limit: «Запросить ещё примерки» is the one button, the support window a link under it.
  const more = useMoreTryons(kind === 'limit' ? plan : null, screen);
  const asking = more.status !== 'none';
  const renews = plan?.renewsAt ? new Date(plan.renewsAt).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'long' }) : '';
  const words = (() => {
    switch (kind) {
      case 'offline': return {
        title: t('Нет сети'),
        line: t('Проверь интернет — примерка продолжится сама. Ничего не списано.'),
      };
      case 'limit': return {
        // A layered look costs two: with one left it does not fit, and the screen says that rather than «закончились».
        title: !plan ? t('Примерки закончились') : plan.remaining > 0 ? t('На этот образ не хватает примерок')
          : beta ? t('На этот месяц примерки закончились') : t('На сегодня примерки закончились'),
        line: [plan && plan.remaining > 0 ? t('Образ со слоями стоит две примерки. Убери один слой или дождись новых.') : '',
          renews ? t('Новые будут {date}', { date: renews }) : '', !plan && reason ? reason : '',
          beta && onSupport && !asking ? t('Напиши в поддержку, если нужно больше') : ''].filter(Boolean).join('\n'),
      };
      case 'busy': return {
        title: t('Сейчас много желающих'),
        line: t('Попробуй через минуту. Лимит не списан.'),
      };
      case 'photo': return {
        title: t('Это фото не подходит'),
        line: [reason, t('Лимит не списан. Нужно фото в полный рост: в кадре только ты, видно лицо и стопы.')].filter(Boolean).join('\n'),
      };
      default: return {
        title: t('Не получилось'),
        line: [t('Лимит не списан.'), reason].filter(Boolean).join('\n'),
      };
    }
  })();

  const F = narrow ? 30 : 34;
  const cjk = isCJK(words.title);
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <View style={styles.hero} onLayout={measure}>
        {hero.height > 40 ? <Hero kind={kind} width={hero.width} height={hero.height} photoUri={photoUri} plan={plan} left={left} counting={counting || Boolean(retrying)} c={c} /> : null}
      </View>
      <View style={styles.text}>
        <View style={[styles.tally, { backgroundColor: c.tally, shadowColor: c.tally }]} />
        <Text accessibilityRole="header" numberOfLines={3}
          style={[display(800, words.title), cjk ? { fontSize: F * 0.9, lineHeight: Math.round(F * 1.1) } : { fontSize: F, lineHeight: Math.round(F * 1.06), letterSpacing: -F * 0.012, paddingTop: Math.ceil(F * 0.08) }, { color: c.ink }]}>
          {words.title}
        </Text>
        {words.line ? <Text style={[font('regular'), styles.line, { color: c.soft }]} numberOfLines={5}>{words.line}</Text> : null}
      </View>
      <View style={styles.actions}>
        {kind === 'offline' && onRetry ? <StageButton light={light} label={retrying ? t('Повторяем…') : t('Повторить сейчас')} busy={retrying} onPress={retryNow} /> : null}
        {(kind === 'server' || kind === 'busy') && onRetry ? <StageButton light={light} label={t('Повторить')} busy={retrying} onPress={onRetry} /> : null}
        {kind === 'photo' && onReplacePhoto ? <StageButton light={light} label={t('Заменить фото')} onPress={onReplacePhoto} /> : null}
        {asking ? <MoreTryonsAction more={more} light={light} /> : null}
        {kind === 'limit' && onSupport && !asking ? <StageButton light={light} label={t('Написать в поддержку')} onPress={onSupport} /> : null}
        {(kind !== 'limit' || asking) && onSupport ? <StageButton light={light} variant="link" label={t('Написать в поддержку')} onPress={onSupport} style={styles.link} /> : null}
      </View>
    </View>
  );
}

/** What stands above the words: the seconds to the retry, the count of try-ons, the photo dimmed or framed. */
function Hero({ kind, width, height, photoUri, plan, left, counting, c }: {
  kind: FailureKind; width: number; height: number; photoUri?: string | null; plan?: Plan; left: number; counting: boolean; c: ReturnType<typeof stageColors>;
}) {
  const t = useT();
  const aspect = useImageAspect(kind === 'server' || kind === 'photo' ? photoUri || undefined : undefined);
  if (kind === 'offline') {
    const size = Math.round(Math.min(128, height * 0.62));
    return <View style={styles.center}>
      <WifiOff size={26} strokeWidth={1.4} color={c.soft} />
      {counting ? <>
        <Text style={[display(900), { fontSize: size, lineHeight: Math.round(size * 1.02), paddingTop: Math.ceil(size * 0.1), color: c.ink, fontVariant: ['tabular-nums'], letterSpacing: -size * 0.04 }]}
          accessibilityLabel={t('Повторим через {n} с', { n: left })}>{String(left)}</Text>
        <Text style={[font('regular'), styles.caption, { color: c.soft }]}>{t('секунд до повтора')}</Text>
      </> : null}
    </View>;
  }
  if (kind === 'busy') return <View style={styles.center}><Users size={30} strokeWidth={1.3} color={c.soft} /></View>;
  if (kind === 'limit') {
    if (!plan) return null;
    const size = Math.round(Math.min(120, height * 0.6));
    return <View style={styles.center} accessible accessibilityLabel={t('Осталось {left} из {total}', { left: plan.remaining, total: plan.credits })}>
      <View style={styles.countRow}>
        <Text style={[display(900), { fontSize: size, lineHeight: Math.round(size * 1.02), paddingTop: Math.ceil(size * 0.1), color: c.ink, letterSpacing: -size * 0.04 }]}>{String(plan.remaining)}</Text>
        <Text style={[display(800), { fontSize: Math.round(size * 0.34), lineHeight: Math.round(size * 0.42), color: c.faint, marginLeft: 10, marginBottom: Math.round(size * 0.12) }]}>/{plan.credits}</Text>
      </View>
      <Text style={[font('regular'), styles.caption, { color: c.soft }]}>{t('примерок осталось')}</Text>
    </View>;
  }
  if (!photoUri || !aspect) return null;
  if (kind === 'photo') {
    // The refused photo as a small print, its frame lit by the tally: this is the photo in question.
    const h = Math.min(height - 8, 260);
    const w = Math.round(h * aspect);
    return <View style={styles.center}>
      <View style={[styles.print, { borderColor: c.tally }]}>
        <Image source={{ uri: photoUri }} resizeMode="contain" style={{ width: w, height: h, opacity: 0.9 }} accessibilityLabel={t('Фото для примерки')} />
      </View>
    </View>;
  }
  // The server failed: the photo stays where the look would have been, dimmed, so the place is still the try-on's.
  const h = height;
  const w = Math.min(width, Math.round(h * aspect));
  return <View style={styles.center} pointerEvents="none">
    <Image source={{ uri: photoUri }} resizeMode="contain" style={{ width: w, height: Math.round(w / aspect), opacity: c.show ? 0.22 : 0.3 }} />
  </View>;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minHeight: 0, paddingBottom: 4 },
  hero: { flex: 1, minHeight: 0, marginBottom: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  countRow: { flexDirection: 'row', alignItems: 'flex-end' },
  caption: { fontSize: 14, lineHeight: 19 },
  print: { borderWidth: 1, padding: 6, borderRadius: 2 },
  text: { gap: 8 },
  tally: { width: 6, height: 6, borderRadius: 3, shadowOpacity: 0.9, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  line: { fontSize: 15, lineHeight: 21 },
  actions: { gap: 6, marginTop: 18 },
  link: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
});
