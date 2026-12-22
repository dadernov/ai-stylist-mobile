/** The pure logic of the generation view's reveal: how long it takes and which reveals are owed. */

/** The ground under the before/after wipe: the dots' own, so the frame keeps its colour. */
export const placeholderFill = (isDark: boolean) => (isDark ? '#18181A' : '#F1F0EC');

export const REVEAL_TOTAL_MS = 1500;
/**
 * The generating view holds until the finished picture has been decoded (its probe image loaded): the person's own photo
 * never stands where the result should be. A picture that will not load at all is let through after this long.
 */
export const DECODE_LIMIT_MS = 20000;
/** Once decoded, a finished look on screen stands revealed by now, whatever happens. */
export const REVEAL_WATCHDOG_MS = 4000;
/** Under a flash the runway leaves at the flash's peak (stage/Flash: up in 60 ms), so the look appears as it fades. */
export const FLASH_PEAK_MS = 70;

export type RevealSurface = 'full' | 'mini';

/**
 * Which looks still owe their reveal. A look seen running owes one to the big view and one to the small window, however
 * it finished: on screen, in the corner or while the user was away. Old finished looks were never tracked and owe nothing.
 */
export function createRevealLedger() {
  const owed = new Map<string, Set<RevealSurface>>();
  return {
    track(key: string) { if (!owed.has(key)) owed.set(key, new Set<RevealSurface>(['full', 'mini'])); },
    owes(key: string, surface: RevealSurface) { return Boolean(owed.get(key)?.has(surface)); },
    settle(key: string, surface: RevealSurface) { owed.get(key)?.delete(surface); },
    /** Looked at elsewhere (full screen, from the history): nothing is owed any more. */
    forget(key: string) { owed.get(key)?.clear(); },
  };
}
export const revealLedger = createRevealLedger();
