/**
 * Several gallery photos added at once: one at a time, as the host is small.
 *
 * waiting -> analyzing -> done (the item is in the wardrobe); analyzing -> failed -> (retry) waiting.
 * Nothing here pays for anything: a card keeps its cut-out until the person presses «Выровнять фото» on it.
 */
export type AddStage = 'waiting' | 'analyzing' | 'done' | 'failed' | 'cancelled';
export type AddError = 'network' | 'unread' | 'photo' | 'consent' | 'tooLarge';
export type AddEntry = { id: string; uri: string; stage: AddStage; itemId?: string; review?: boolean; error?: AddError };

export const MAX_BATCH = 10;

const isActive = (entry: AddEntry) => entry.stage === 'waiting' || entry.stage === 'analyzing';
/** The server turned the file down for its size: the same bytes would fail again, so it is not offered for a retry. */
export const canRetry = (entry: AddEntry) => entry.stage === 'failed' && entry.error !== 'tooLarge';
const holdsPlace = (entry: AddEntry) => isActive(entry) || canRetry(entry);
export const queueActive = (queue: AddEntry[]) => queue.some(isActive);
/** How many more photos fit in the batch under way; a failed one keeps its place, it can still be retried. */
export const roomInQueue = (queue: AddEntry[]) => Math.max(0, MAX_BATCH - queue.filter(holdsPlace).length);

const change = (queue: AddEntry[], id: string, next: (entry: AddEntry) => AddEntry) => queue.map(entry => (entry.id === id ? next(entry) : entry));

/** A new batch starts clean once the last one is over, but for what can still be retried; what does not fit is left out and counted. */
export function enqueue(queue: AddEntry[], uris: string[], makeId: (index: number) => string) {
  const kept = queueActive(queue) ? queue : queue.filter(holdsPlace);
  const taken = uris.slice(0, roomInQueue(kept));
  const added: AddEntry[] = taken.map((uri, index) => ({ id: makeId(index), uri, stage: 'waiting' }));
  return { queue: [...kept, ...added], dropped: uris.length - taken.length };
}

/** The next to run: none while another one is under way. */
export const nextToRun = (queue: AddEntry[]) => (queue.some(entry => entry.stage === 'analyzing') ? null : queue.find(entry => entry.stage === 'waiting') ?? null);

export const markAnalyzing = (queue: AddEntry[], id: string) => change(queue, id, entry => ({ ...entry, stage: 'analyzing', error: undefined }));

/** In the wardrobe from here on. */
export const markLanded = (queue: AddEntry[], id: string, itemId: string, review: boolean) =>
  change(queue, id, entry => ({ ...entry, stage: 'done', itemId, review }));

export const markFailed = (queue: AddEntry[], id: string, error: AddError) =>
  change(queue, id, entry => (entry.stage === 'analyzing' || entry.stage === 'waiting' ? { ...entry, stage: 'failed', error } : entry));

/** What a failed request means for its photo. A refusal for size stands even when the app left the screen meanwhile. */
export const requestOutcome = (status: number | undefined, away: boolean): AddError | 'interrupted' =>
  status === 413 ? 'tooLarge' : away ? 'interrupted' : 'network';

/** The long side a batch photo is kept at, as the single add's picker bounds it; null when it is within that already. */
export const UPLOAD_LONG_SIDE = 4096;
export function uploadResize(width: number, height: number, max = UPLOAD_LONG_SIDE): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= max) return null;
  return width >= height ? { width: max } : { height: max };
}

/** Cut off by the app leaving the screen: runs again by itself. */
export const markInterrupted = (queue: AddEntry[], id: string) =>
  change(queue, id, entry => (entry.stage === 'analyzing' ? { ...entry, stage: 'waiting' } : entry));

export const retryEntry = (queue: AddEntry[], id: string) =>
  change(queue, id, entry => (canRetry(entry) ? { ...entry, stage: 'waiting', error: undefined } : entry));

export const retryFailed = (queue: AddEntry[], error?: AddError) =>
  queue.map(entry => (canRetry(entry) && (!error || entry.error === error) ? { ...entry, stage: 'waiting' as const, error: undefined } : entry));

/** Stops what has not landed. An item in the wardrobe stays. */
export const cancelQueue = (queue: AddEntry[]) =>
  queue.map(entry => (entry.stage === 'waiting' || entry.stage === 'analyzing' || entry.stage === 'failed' ? { ...entry, stage: 'cancelled' as const } : entry));

/** After the app was closed: nothing is running any more. */
export const recoverQueue = (queue: AddEntry[]) => queue.map(entry => (entry.stage === 'analyzing' ? { ...entry, stage: 'waiting' as const } : entry));

/** The strip closed: only what still runs stays. Closing is offered once nothing runs. */
export const clearFinished = (queue: AddEntry[]) => queue.filter(isActive);

export function queueSummary(queue: AddEntry[]) {
  const count = (stage: AddStage) => queue.filter(entry => entry.stage === stage).length;
  const cancelled = count('cancelled');
  return { total: queue.length - cancelled, landed: queue.filter(entry => entry.itemId).length, failed: count('failed'), retryable: queue.filter(canRetry).length, waiting: count('waiting'), cancelled,
    review: queue.filter(entry => entry.review).length, active: queueActive(queue) };
}

/** `reanchor`: a written-down path goes stale when the app's folder moves on an update (services/photos); no path left drops the entry. */
export function decodeAddQueue(value: unknown, reanchor: (uri: string) => string | undefined = uri => uri): AddEntry[] {
  if (!Array.isArray(value)) return [];
  // 'flat' is from before flats went behind their button: that photo had landed.
  const stages: string[] = ['waiting', 'analyzing', 'flat', 'done', 'failed', 'cancelled'];
  return value.filter(entry => entry && typeof entry.id === 'string' && typeof entry.uri === 'string' && stages.includes(entry.stage))
    .map(entry => ({ entry, uri: reanchor(entry.uri) })).filter(({ uri }) => Boolean(uri))
    .map(({ entry, uri }) => ({ id: entry.id, uri: uri as string, stage: (entry.stage === 'flat' ? 'done' : entry.stage) as AddStage,
      itemId: typeof entry.itemId === 'string' ? entry.itemId : undefined, review: entry.review === true || undefined,
      error: ['network', 'unread', 'photo', 'consent', 'tooLarge'].includes(entry.error) ? entry.error : undefined }));
}

/** The server was not sure of the garment, or could not cut it out: the person is asked to look. */
export const needsCheck = (reading: { needsReview?: boolean; backgroundRemoved?: boolean }) => Boolean(reading.needsReview) || reading.backgroundRemoved === false;
