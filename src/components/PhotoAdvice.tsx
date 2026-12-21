import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Lightbulb } from 'lucide-react-native';
import { useT } from '../constants/i18n';
import { useGround } from './studio/PaperBackdrop';
import { font } from './studio/studio';
import { checkTryOnPhoto, PhotoIssue } from '../services/ai';
import { onAiConsentChange } from '../services/aiConsent';
import { useAiConsent } from './AiConsentContext';
import { isBlockingIssue, PhotoCheckStatus, photoTier, photoVerdict } from '../domain/photoFitness';
import { STAGE } from '../constants/theme';

// One check per photo and session: the answer does not change, and a failed
// check is simply retried next time instead of showing anything (null: it failed).
const checked = new Map<string, Promise<PhotoIssue[] | null>>();
// The answers already in, so a screen opened later knows at once (no «checking» flash for a photo checked before).
const answered = new Map<string, PhotoIssue[]>();

/**
 * The check of this photo: the one already asked for, or a new one. Resolves with the issues, or null when the check
 * itself failed (503, offline): the caller treats that as «Фото не проверено». Only with the AI consent given.
 */
export function checkPhoto(uri: string): Promise<PhotoIssue[] | null> {
  let pending = checked.get(uri);
  if (!pending) {
    pending = checkTryOnPhoto(uri).then(found => { answered.set(uri, found); return found; }, () => { checked.delete(uri); return null; });
    checked.set(uri, pending);
  }
  return pending;
}

/** The answer for this photo if it is already in (no request). */
export const knownPhotoIssues = (uri?: string | null) => (uri ? answered.get(uri) : undefined);

/**
 * The photo check and whether it really ran: `checked` only once the server has answered for this very photo (with the
 * consent given), so a screen may say «проверено» honestly; `issues` is empty until then. `status` says where it is:
 * 'none' (no photo or no consent), 'checking', 'done', 'failed' (the check itself did not answer).
 */
export function usePhotoCheckState(uri?: string | null) {
  const [answer, setAnswer] = useState<{ uri: string; issues: PhotoIssue[] | null } | null>(() => {
    const known = knownPhotoIssues(uri);
    return uri && known ? { uri, issues: known } : null;
  });
  const { allowed } = useAiConsent();
  // The photo goes to the server for this check: only with the consent, and it stops when the consent is withdrawn.
  const [granted, setGranted] = useState(false);
  const [consentKnown, setConsentKnown] = useState(false);
  useEffect(() => {
    let alive = true;
    void allowed().then(value => { if (alive) { setGranted(value); setConsentKnown(true); } }).catch(() => { if (alive) setConsentKnown(true); });
    const off = onAiConsentChange((_, value) => { setGranted(value); setConsentKnown(true); });
    return () => { alive = false; off(); };
  }, [allowed]);
  useEffect(() => {
    const known = knownPhotoIssues(uri);
    setAnswer(uri && known ? { uri, issues: known } : null);
    if (!uri || !granted) return;
    let alive = true;
    checkPhoto(uri).then(found => { if (alive) setAnswer({ uri, issues: found }); });
    return () => { alive = false; };
  }, [uri, granted]);
  const mine = answer && uri && answer.uri === uri && granted ? answer : null;
  const status: PhotoCheckStatus = !uri ? 'none' : mine ? (mine.issues ? 'done' : 'failed') : granted || !consentKnown ? 'checking' : 'none';
  const issues = mine?.issues || [] as PhotoIssue[];
  return { checked: Boolean(mine?.issues), issues, status, verdict: photoVerdict(status, issues) };
}

export function usePhotoCheck(uri?: string | null) {
  return usePhotoCheckState(uri).issues;
}

/**
 * The words for each problem the check finds: `reason`, the problem itself in a few plain words (the line a try-on screen
 * says: «Не видно стоп»), and `advice`, what to do about it in a sentence or two.
 */
export function usePhotoWords() {
  const t = useT();
  const reason: Record<PhotoIssue, string> = {
    person: t('На фото не видно человека'),
    people: t('В кадре несколько человек'),
    head: t('Макушка обрезана'),
    face: t('Не видно лица'),
    feet: t('Не видно стоп'),
    arms: t('Рука поднята к голове'),
    hands: t('Кисти спрятаны в рукавах или карманах'),
    coat: t('Объёмная верхняя одежда скрывает фигуру'),
    small: t('Ты слишком далеко от камеры'),
  };
  const advice: Record<PhotoIssue, string> = {
    person: t('На фото не нашлось человека. Выбери фото, где ты в полный рост.'),
    people: t('В кадре несколько человек. Оставь на фото только себя.'),
    head: t('Макушка обрезана. Оставь немного места над головой.'),
    face: t('Не видно лица. Выбери фото, где ты в полный рост и лицом к камере, иначе лицо может получиться не твоим.'),
    feet: t('Не видно стоп, поэтому обувь не примерится. Сними себя целиком, с полом под ногами.'),
    arms: t('Рука поднята к голове, поэтому куртки и рубашки могут лечь криво. Лучше опусти руки и держи их чуть в стороны от тела.'),
    hands: t('Кисти спрятаны в рукавах или карманах, поэтому на примерке их тоже не будет видно. Лучше фото, где руки свободны.'),
    coat: t('На тебе длинная или объёмная верхняя одежда: под ней не видно фигуру, и на примерке ты выйдешь шире, чем есть. Лучше фото в облегающей одежде.'),
    small: t('Ты далеко от камеры. Подойди ближе, чтобы фигура занимала почти весь кадр.'),
  };
  return {
    reason: (issue?: string) => (issue && issue in reason ? reason[issue as PhotoIssue] : ''),
    advice: (issue?: string) => (issue && issue in advice ? advice[issue as PhotoIssue] : ''),
  };
}

/** The advice on the try-on photo as sentences, one per issue the check found that has advice, the blocking ones first. */
export function usePhotoAdvice(uri?: string | null) {
  const words = usePhotoWords();
  const { checked, issues } = usePhotoCheckState(uri);
  const ordered = [...issues].sort((a, b) => Number(isBlockingIssue(b)) - Number(isBlockingIssue(a)));
  return { checked, blocking: photoTier(issues) === 'blocking', advice: ordered.map(issue => words.advice(issue)).filter(Boolean) };
}

/**
 * Advice on the try-on photo, before a paid try-on shows what went wrong. A note, not a card: it stands on whatever is
 * under it (the page, a paper, a sheet) in that ground's ink. A photo the try-on cannot use says so plainly, with the
 * tally dot; one that may be improved keeps the lamp.
 */
export function PhotoAdvice({ uri }: { uri?: string | null }) {
  const t = useT();
  const { ink, soft } = useGround();
  const { advice, blocking } = usePhotoAdvice(uri);
  if (!advice.length) return null;
  return (
    <View style={styles.box} accessibilityRole="summary">
      <View style={styles.icon}>{blocking ? <View style={[styles.dot, { backgroundColor: STAGE.tally, shadowColor: STAGE.tally }]} />
        : <Lightbulb size={18} strokeWidth={1.6} color={ink} />}</View>
      <View style={styles.texts}>
        <Text style={[font('medium'), styles.title, { color: ink }]}>{blocking ? t('Это фото не подходит для примерки') : t('Фото можно улучшить')}</Text>
        {advice.map(line => <Text key={line} style={[font('regular'), styles.text, { color: soft }]}>{line}</Text>)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 4 },
  icon: { paddingTop: 1, width: 18, alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 6, shadowOpacity: 0.9, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  texts: { flex: 1, gap: 4 },
  title: { fontSize: 15, lineHeight: 20 },
  text: { fontSize: 13, lineHeight: 18 },
});
