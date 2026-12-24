// What the try-on tab opens on, and a finished look's one line. No React Native here (tests/tryon-screen.cjs runs it in node).

type JournalEntry = { id: string; status: string; createdAt: number; context?: string; result?: { imageUri: string; updatedAt: number } };

/** How recently a try-on must have ended for the screen to open on it rather than on the chooser. */
export const FRESH_EXIT_MS = 15 * 60 * 1000;

/**
 * What the screen shows when it opens: the newest try-on while it runs, while its reveal is still owed here, or
 * for a few minutes after it ended; otherwise the garment chooser (null).
 */
export function openingExit(jobs: JournalEntry[], now: number, owesReveal: (id: string) => boolean): string | null {
  const newest = jobs[0];
  if (!newest) return null;
  if (newest.status === 'pending' || owesReveal(newest.id)) return newest.id;
  const ended = newest.result?.updatedAt ?? newest.createdAt;
  return now - ended <= FRESH_EXIT_MS && now >= ended - 60 * 1000 ? newest.id : null;
}

/** A finished look's one plain line: what it is made of, each kind once, in words («Рубашка, джинсы, туфли»). */
export const piecesLine = (kinds: string[]) =>
  [...new Set(kinds.filter(Boolean).map(kind => kind.toLocaleLowerCase()))].join(', ').replace(/^./, first => first.toLocaleUpperCase());
