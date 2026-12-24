// «Советы стилиста»: one short line said by the stylist, made only of what the app knows (the look's own verdict, its
// pieces, the weather). Nothing here is invented: every line is a sentence the look's judgement (domain/outfits
// assessLook) already produced. No React Native here (tests/home-harmony.cjs).
import type { Criterion } from '../../domain/outfits';

/** What a line may be made of: the look's judgement (assessLook), already translated. */
export type StylistFacts = {
  reasons?: string[];
  problems?: string[];
  tips?: string[];
  criteria?: Pick<Criterion, 'key' | 'status' | 'note'>[];
};

/** Longer than this a line is no longer one short line: the next candidate is taken, or the first sentence of it. */
export const STYLIST_MAX = 96;

const firstSentence = (text: string) => {
  const match = text.match(/^(.+?[.!?。！？])(\s|$)/);
  return (match ? match[1] : text).trim();
};

/**
 * The one line, or null when the app has nothing to say. In order: what is wrong (a problem the verdict names is never
 * hidden behind a compliment), the stylist's why (reasons), the colours, the weather, then a tip. Short ones first: the
 * first candidate that fits STYLIST_MAX, else the first sentence of the first one.
 */
export function stylistLine(facts: StylistFacts | null | undefined): string | null {
  if (!facts) return null;
  const note = (key: Criterion['key']) => facts.criteria?.find(criterion => criterion.key === key && criterion.status !== 'unknown')?.note;
  const candidates = [facts.problems?.[0], ...(facts.reasons || []), note('colors'), note('weather'), ...(facts.tips || [])]
    .map(text => (text || '').trim()).filter(Boolean);
  if (!candidates.length) return null;
  const short = candidates.find(text => text.length <= STYLIST_MAX);
  return short ?? firstSentence(candidates[0]);
}

/**
 * What the stylist may say on a finished try-on, from the look's judgement (assessLook) without an occasion: why it works
 * (reasons), its colours and the weather. A try-on is no place to ask for more pieces: what it lacks is left out, the
 * weather's warning aside.
 */
export function resultFacts(judged: Required<Pick<StylistFacts, 'reasons' | 'criteria'>>): StylistFacts {
  const weather = judged.criteria.filter(criterion => criterion.key === 'weather');
  return {
    reasons: judged.reasons,
    criteria: judged.criteria.filter(criterion => criterion.key === 'colors' || criterion.key === 'weather'),
    problems: weather.some(criterion => criterion.status === 'bad') ? weather.map(criterion => criterion.note) : [],
    tips: []
  };
}
