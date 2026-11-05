/** The percent on the picture: an honest estimate from the elapsed time and the server's real stages. It only rises, and only the result itself takes it past the hold. */

/** A typical try-on from the tap to the finished look. */
export const TYPICAL_TRYON_S = 30;
/** Where the estimate stops without a result. */
export const PROGRESS_HOLD = 94;
const CURVE_S = TYPICAL_TRYON_S * 0.55;
const EASE_S = 0.9;

// What the stage proves: at least `floor` is behind us; nothing beyond `ceil` can be claimed from it.
const STAGES: Record<string, { floor: number; ceil: number }> = {
  upload: { floor: 0, ceil: 12 },
  queue: { floor: 4, ceil: 18 },
  layers: { floor: 62, ceil: PROGRESS_HOLD },
  composite: { floor: 84, ceil: PROGRESS_HOLD },
};

/** Where the estimate should be now: quick at first, slower and slower, never at the hold's end by itself. */
export function progressTarget(elapsedSeconds: number, stage?: string | null) {
  const elapsed = Math.max(0, elapsedSeconds);
  const curve = PROGRESS_HOLD * (1 - Math.exp(-elapsed / CURVE_S));
  const limits = (stage && STAGES[stage]) || { floor: stage ? 10 : 0, ceil: PROGRESS_HOLD };
  return Math.max(limits.floor, Math.min(limits.ceil, curve));
}

/** One step towards the target, eased, never back. */
export function progressStep(shown: number, target: number, dtSeconds: number) {
  if (target <= shown) return shown;
  return shown + (target - shown) * (1 - Math.exp(-Math.max(0, dtSeconds) / EASE_S));
}

/** What the pill says. */
export const progressText = (shown: number, finished: boolean) => (finished ? 100 : Math.min(PROGRESS_HOLD, Math.floor(shown)));

/** What each try-on has already shown, so another window, or the same one reopened, never starts lower. */
export function createProgressLedger() {
  const shown = new Map<string, { value: number; at: number }>();
  return {
    advance(key: string, target: number, now: number) {
      const last = shown.get(key);
      // First seen late (reopened mid-way): straight to where it is, nothing to ease from.
      const value = last ? progressStep(last.value, target, (now - last.at) / 1000) : target;
      shown.set(key, { value, at: now });
      return value;
    },
  };
}
export const progressLedger = createProgressLedger();

/** The caption's clock, split for its wording. */
export const elapsedParts = (startedAt: number, now: number) => {
  const total = Math.max(0, Math.floor((now - startedAt) / 1000));
  return { total, minutes: Math.floor(total / 60), seconds: total % 60 };
};
