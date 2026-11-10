import { useEffect, useMemo, useState } from 'react';
import { Image } from 'react-native';

// A picture's shape never changes under its uri: measured once a session for every roll.
const known = new Map<string, number | null>();

/**
 * The shapes (width ÷ height) of a roll's photographs, measured once each in one pass: `undefined` while measured, `null`
 * when the picture can no longer be read (an old link long gone: its look is then printed as a figure, never an empty
 * frame).
 */
export function useShapes(uris: Array<string | null | undefined>) {
  const [measured, setMeasured] = useState(0);
  const key = uris.filter(Boolean).join('|');
  useEffect(() => {
    let alive = true;
    for (const uri of new Set(uris.filter((value): value is string => Boolean(value)))) {
      if (known.has(uri)) continue;
      Image.getSize(uri, (w, h) => {
        known.set(uri, w > 0 && h > 0 ? w / h : null);
        if (alive) setMeasured(n => n + 1);
      }, () => {
        known.set(uri, null);
        if (alive) setMeasured(n => n + 1);
      });
    }
    return () => { alive = false; };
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
