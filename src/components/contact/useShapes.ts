import { useEffect, useMemo, useState } from 'react';
import { Image } from 'react-native';

// A picture's shape never changes under its uri: measured once a session for every roll.
const known = new Map<string, number | null>();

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
    const queue = [...new Set(uris.filter((value): value is string => Boolean(value)))].filter(uri => !known.has(uri));
    let running = 0;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const report = () => {
      if (flush || !alive) return;
      flush = setTimeout(() => { flush = null; if (alive) setMeasured(n => n + 1); }, BATCH_MS);
    };
    const next = () => {
      while (alive && running < AT_ONCE && queue.length) {
        const uri = queue.shift()!;
        if (known.has(uri)) continue;
        running += 1;
        const done = (shape: number | null) => { known.set(uri, shape); running -= 1; report(); next(); };
        Image.getSize(uri, (w, h) => done(w > 0 && h > 0 ? w / h : null), () => done(null));
      }
    };
    next();
    return () => { alive = false; if (flush) clearTimeout(flush); };
  }, [key]);
  return useMemo(() => (uri?: string | null) => (uri ? known.get(uri) : null), [key, measured]);
}

/** The day a frame was made, as film prints it on its edge: «09.11», the year only when it isn't this one («09.11.25»). */
export function frameDate(timestamp: number, now = Date.now()) {
  const date = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}${sameYear ? '' : `.${pad(date.getFullYear() % 100)}`}`;
}
