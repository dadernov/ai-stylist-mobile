// «Подиум»: the one rule for exit numbers, everywhere a try-on is counted (the runway, its result, the exits sheet, the
// share card, the contact sheet's notes, the journal and the backstage pass). No React Native here (tests/exits.cjs).
//
// Only a finished try-on with its picture is an exit. Exits are numbered by when they were started, oldest first (01 is
// the first look that ever came out; a tie keeps the journal's own order, which is newest first, so the later in it is
// the earlier exit). The next exit is their count plus one; a try-on still running shows the number it will take, and
// several running ones take the next numbers in the order they were started. A failed try-on, or one waiting for a retry,
// is not an exit and has no number.
//
// A garment's place in the collection is a different counter: it is «Вещь 07», never «Выход 07».
import { formatExit } from './numbers';

export type ExitJob = { id: string; status: string; createdAt: number; result?: { imageUri?: string } | null };

/** A finished try-on with its picture: an exit. */
export const isExit = (job: ExitJob) => job.status === 'succeeded' && Boolean(job.result?.imageUri);

/** Oldest first; a tie keeps the journal's order (newest first), so the later in the journal comes first. */
const started = <T extends ExitJob>(jobs: T[], keep: (job: T) => boolean) => jobs
  .map((job, at) => ({ job, at })).filter(({ job }) => keep(job))
  .sort((a, b) => (a.job.createdAt || 0) - (b.job.createdAt || 0) || b.at - a.at);

/** Every exit's number by its id. */
export function exitNumbers<T extends ExitJob>(jobs: T[]): Map<string, number> {
  return new Map(started(jobs, isExit).map(({ job }, n) => [job.id, n + 1]));
}

/** How many exits there have been (the backstage pass's big number, the last exit's number). */
export const exitCount = (jobs: ExitJob[]) => jobs.reduce((n, job) => n + (isExit(job) ? 1 : 0), 0);

/** The number the next exit will take. */
export const nextExit = (jobs: ExitJob[]) => exitCount(jobs) + 1;

/**
 * A try-on's number: an exit's own, the number a running one will take, 0 for one that failed or waits for a retry (no
 * number: show a dash or nothing).
 */
export function jobNumber(jobs: ExitJob[], id: string | undefined): number {
  if (!id) return 0;
  const exits = exitNumbers(jobs);
  if (exits.has(id)) return exits.get(id)!;
  const running = started(jobs, job => job.status === 'pending');
  const at = running.findIndex(({ job }) => job.id === id);
  return at < 0 ? 0 : exits.size + at + 1;
}

/** The exit whose picture this is (a share card knows only the picture); 0 when no exit has it. */
export function exitOfPicture(jobs: ExitJob[], uri: string | undefined): number {
  if (!uri) return 0;
  const job = jobs.find(one => isExit(one) && one.result?.imageUri === uri);
  return job ? exitNumbers(jobs).get(job.id) ?? 0 : 0;
}

/** An exit number as shown, padded alike across the journal (to the next exit's width); «—» for no number. */
export const exitText = (n: number, jobs: ExitJob[]) => (n > 0 ? formatExit(n, nextExit(jobs)) : '—');
