import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Lightbulb } from 'lucide-react-native';
import { useT } from '../constants/i18n';
import { useGround } from './studio/PaperBackdrop';
import { font } from './studio/studio';
import { checkTryOnPhoto, PhotoIssue } from '../services/ai';
import { onAiConsentChange } from '../services/aiConsent';
import { useAiConsent } from './AiConsentContext';

// One check per photo and session: the answer does not change, and a failed
// check is simply retried next time instead of showing anything (null: it failed).
const checked = new Map<string, Promise<PhotoIssue[] | null>>();

/**
 * The photo check and whether it really ran: `checked` only once the server has answered for this very photo (with the
 * consent given), so a screen may say «проверено» honestly; `issues` is empty until then.
 */
export function usePhotoCheckState(uri?: string | null) {
  const [answer, setAnswer] = useState<{ uri: string; issues: PhotoIssue[] } | null>(null);
  const { allowed } = useAiConsent();
  // The photo goes to the server for this check: only with the consent, and it stops when the consent is withdrawn.
  const [granted, setGranted] = useState(false);
  useEffect(() => {
    let alive = true;
    void allowed().then(value => { if (alive) setGranted(value); }).catch(() => {});
    const off = onAiConsentChange((_, value) => setGranted(value));
    return () => { alive = false; off(); };
  }, [allowed]);
  useEffect(() => {
    setAnswer(null);
    if (!uri || !granted) return;
    let alive = true;
    let pending = checked.get(uri);
    if (!pending) {
      pending = checkTryOnPhoto(uri).catch(() => { checked.delete(uri); return null; });
      checked.set(uri, pending);
    }
    pending.then(found => { if (alive && found) setAnswer({ uri, issues: found }); });
    return () => { alive = false; };
  }, [uri, granted]);
  const mine = answer && uri && answer.uri === uri && granted ? answer : null;
  return { checked: Boolean(mine), issues: mine ? mine.issues : [] as PhotoIssue[] };
}

export function usePhotoCheck(uri?: string | null) {
  return usePhotoCheckState(uri).issues;
}

/** The advice on the try-on photo as sentences, one per issue the check found that has advice. */
export function usePhotoAdvice(uri?: string | null) {
  const t = useT();
  const { checked, issues } = usePhotoCheckState(uri);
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
  return { checked, advice: issues.filter(issue => issue in advice).map(issue => advice[issue]) };
}

/**
 * Advice on the try-on photo, before a paid try-on shows what went wrong. A note, not a card: it stands on whatever is
 * under it (the page, a paper, a sheet) in that ground's ink.
 */
export function PhotoAdvice({ uri }: { uri?: string | null }) {
  const t = useT();
  const { ink, soft } = useGround();
  const { advice } = usePhotoAdvice(uri);
  if (!advice.length) return null;
  return (
    <View style={styles.box} accessibilityRole="summary">
      <View style={styles.icon}><Lightbulb size={18} strokeWidth={1.6} color={ink} /></View>
      <View style={styles.texts}>
        <Text style={[font('medium'), styles.title, { color: ink }]}>{t('Фото можно улучшить')}</Text>
        {advice.map(line => <Text key={line} style={[font('regular'), styles.text, { color: soft }]}>{line}</Text>)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 4 },
  icon: { paddingTop: 1 },
  texts: { flex: 1, gap: 4 },
  title: { fontSize: 15, lineHeight: 20 },
  text: { fontSize: 13, lineHeight: 18 },
});
