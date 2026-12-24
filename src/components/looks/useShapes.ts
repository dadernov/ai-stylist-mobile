import { useEffect, useMemo, useState } from 'react';
import { Image } from 'react-native';

// A picture's shape never changes under its uri: measured once a session for every roll.
const known = new Map<string, number | null>();
/** When a picture could not be read: a file still being written, or no network a moment ago, is read again later. */
const failedAt = new Map<string, number>();
const RETRY_MS = 20_000;

/** At most this many pictures are measured at once (a long roll would otherwise read every file together). */
const AT_ONCE = 4;
/** Measurements that came in are reported together after this pause: one render for a batch, not one per picture. */
const BATCH_MS = 60;

/**
 * The shapes (width ÷ height) of a roll's photographs, measured once each: `undefined` while measured, `null` when the
 * picture can no longer be read (an old link long gone: its look is then printed as a figure, never an empty frame). At
 * most four are read at a time, and the answers re-render the roll once per batch.
 */
export function useShapes(uris: Array<string | null | undefined>) {
  const [measured, setMeasured] = useState(0);
  const key = uris.filter(Boolean).join('|');
  useEffect(() => {
    let alive = true;
    const now = Date.now();
    const queue = [...new Set(uris.filter((value): value is string => Boolean(value)))]
      .filter(uri => !known.has(uri) || (known.get(uri) === null && now - (failedAt.get(uri) ?? 0) > RETRY_MS));
    let running = 0;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const report = () => {
      if (flush || !alive) return;
      flush = setTimeout(() => { flush = null; if (alive) setMeasured(n => n + 1); }, BATCH_MS);
    };
    const next = () => {
      while (alive && running < AT_ONCE && queue.length) {
        const uri = queue.shift()!;
        if (known.get(uri)) continue;
        running += 1;
        const done = (shape: number | null) => {
          known.set(uri, shape);
          if (shape === null) failedAt.set(uri, Date.now()); else failedAt.delete(uri);
          running -= 1; report(); next();
        };
        Image.getSize(uri, (w, h) => done(w > 0 && h > 0 ? w / h : null), () => done(null));
      }
    };
    next();
    return () => { alive = false; if (flush) clearTimeout(flush); };
  }, [key]);
  return useMemo(() => (uri?: string | null) => (uri ? known.get(uri) : null), [key, measured]);
}

/** The day a look was tried on, as its grid says it: «9 ноября», the year only when it isn't this one. */
export function lookDay(timestamp: number, locale: string, now = Date.now()) {
  const date = new Date(timestamp);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
}
