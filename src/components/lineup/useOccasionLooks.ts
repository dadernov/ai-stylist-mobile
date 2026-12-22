import { useEffect, useState } from 'react';
import { WardrobeItem } from '../../data/mock';
import { hasAiConsent } from '../../services/aiConsent';
import { requestStylistLooks, StylistLook, StylistRequest } from '../../services/ai';

export type OccasionLooksState = { status: 'off' | 'loading' | 'ready' | 'failed'; looks: StylistLook[]; retry: () => void };

// The stylist's ideas for each occasion, kept for the day: going back to «Прогулка» after «Работа» shows its looks at
// once, and the stylist is asked once per occasion a day (the server allows a dozen requests a minute; nothing is paid
// per request). The weather drifting by a degree or two over the day asks nothing new: the temperature counts in steps.
const cache = new Map<string, { day: string; looks: StylistLook[] }>();
/** A pause after the last tap on the occasions before asking, so a run through them costs one request. */
const SETTLE_MS = 700;
/**
 * How long the ideas wait for the stylist before the rule-based ones take the stage (the server allows it 60 s, and two
 * tries). An answer that comes later is kept for the day: «Повторить» then shows it at once.
 */
export const STYLIST_PATIENCE_MS = 20000;
const TEMPERATURE_STEP = 4;

const dayOf = (now: Date) => `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
/** What the answer depends on. Profiles arriving in the background do not ask again. */
const wardrobeKey = (items: WardrobeItem[]) => items.map(item => `${item.id}:${item.section}:${item.category}`).sort().join('|');
const keyOf = (login: string | undefined, items: WardrobeItem[], request: StylistRequest) => JSON.stringify([login, wardrobeKey(items),
  { ...request, temperature: request.temperature === null ? null : Math.round(request.temperature / TEMPERATURE_STEP) }]);

/** The day's answer for this occasion, if the stylist gave one today. */
export function cachedOccasionLooks(login: string | undefined, items: WardrobeItem[], request: StylistRequest, now = new Date()) {
  const hit = cache.get(keyOf(login, items, request));
  return hit && hit.day === dayOf(now) ? hit.looks : null;
}

/**
 * The stylist model's ideas for this wardrobe, occasion and weather (the same request as useStylistLooks), cached per
 * occasion for the day. Only with the AI consent given; 'failed' (an error, 503, 429, or no answer within
 * STYLIST_PATIENCE_MS) and 'off' leave the rule-based ideas alone. `retry` asks again after a failure.
 */
export function useOccasionLooks(items: WardrobeItem[], request: StylistRequest, login: string | undefined): OccasionLooksState {
  const key = keyOf(login, items, request);
  const fresh = cachedOccasionLooks(login, items, request);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; status: OccasionLooksState['status']; looks: StylistLook[] }>(fresh ? { key, status: 'ready', looks: fresh } : { key, status: login ? 'loading' : 'off', looks: [] });
  useEffect(() => {
    const hit = cachedOccasionLooks(login, items, request);
    if (hit) { setState({ key, status: 'ready', looks: hit }); return; }
    if (!login || !items.some(item => item.section === 'Верх' || item.section === 'Низ')) { setState({ key, status: 'off', looks: [] }); return; }
    let cancelled = false, settled = false;
    setState({ key, status: 'loading', looks: [] });
    const fail = () => { if (!settled && !cancelled) { settled = true; setState({ key, status: 'failed', looks: [] }); } };
    let patience: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      void (async () => {
        if (!(await hasAiConsent(login))) { if (!cancelled) setState({ key, status: 'off', looks: [] }); return; }
        patience = setTimeout(fail, STYLIST_PATIENCE_MS);
        try {
          const looks = await requestStylistLooks(items, request);
          cache.set(key, { day: dayOf(new Date()), looks });
          if (cache.size > 60) cache.delete(cache.keys().next().value as string);
          if (!settled && !cancelled) { settled = true; setState({ key, status: 'ready', looks }); }
        } catch {
          fail();
        } finally {
          clearTimeout(patience);
        }
      })();
    }, attempt ? 0 : SETTLE_MS);
    return () => { cancelled = true; clearTimeout(timer); clearTimeout(patience); };
  }, [key, attempt]);
  const retry = () => setAttempt(value => value + 1);
  // A state left from the previous occasion is never shown for this one: a cached answer at once, else the search.
  if (state.key !== key) return fresh ? { status: 'ready', looks: fresh, retry } : { status: login ? 'loading' : 'off', looks: [], retry };
  return { status: state.status, looks: state.looks, retry };
}
