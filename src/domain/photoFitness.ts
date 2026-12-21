/**
 * Whether the person's photo can carry a try-on, from the codes of the server's photo check (/tryon-photo-check,
 * ai-server/photo_check.issues). Two tiers, decided here and nowhere else in the app:
 *
 * - blocking: the try-on cannot start (the owner's «строгий блок»): `person` (nobody found), `face` (no face, or a head
 *   turned away or cut off), `people` (more than one person), `head` (the top of the head cut off), `feet` (the feet cut
 *   off), `small` (the figure too far away, under about half the frame's height).
 * - warning: it may start after a clear word: `arms` (a hand raised to the head), `hands` (hands hidden in sleeves or
 *   pockets), `coat` (a long or bulky coat hides the figure).
 *
 * The server keeps the same lists (ai-server/photo_check.py BLOCKING and WARNING; /tryon-photo-check also answers
 * `blocking: [...]`) and answers a try-on on such a photo with 422 `{ detail, photoProblems }` before anything is charged,
 * so no client can spend on it.
 */

/** Mirror of ai-server/photo_check.py BLOCKING = ('person', 'face', 'people', 'head', 'feet', 'small'). */
export const BLOCKING_PHOTO_ISSUES = ['person', 'face', 'people', 'head', 'feet', 'small'] as const;
/** Mirror of ai-server/photo_check.py WARNING = ('arms', 'hands', 'coat'): advice the try-on may go ahead without. */
export const WARNING_PHOTO_ISSUES = ['arms', 'hands', 'coat'] as const;

export type PhotoTier = 'ok' | 'warning' | 'blocking';
/** What the app knows of the check for this photo: not asked (no photo, no consent), running, answered, or it failed. */
export type PhotoCheckStatus = 'none' | 'checking' | 'done' | 'failed';
/**
 * The verdict a screen acts on. `checking`: wait a moment; `unchecked`: the check could not run (503, offline, no consent),
 * the try-on is allowed and the screen says «Фото не проверено».
 */
export type PhotoVerdict = { tier: PhotoTier | 'checking' | 'unchecked'; issues: string[]; issue?: string };

const blocking = new Set<string>(BLOCKING_PHOTO_ISSUES);
const warning = new Set<string>(WARNING_PHOTO_ISSUES);
// The one problem said first: the most basic one (nobody in the photo before the feet).
const ORDER: string[] = [...BLOCKING_PHOTO_ISSUES, ...WARNING_PHOTO_ISSUES];

export const isBlockingIssue = (issue: string) => blocking.has(issue);

/** The tier of a check's answer: any blocking code blocks; any known warning warns; unknown codes are ignored. */
export function photoTier(issues: readonly string[] | null | undefined): PhotoTier {
  const found = issues || [];
  if (found.some(issue => blocking.has(issue))) return 'blocking';
  if (found.some(issue => warning.has(issue))) return 'warning';
  return 'ok';
}

/** The problem a screen names in its one line: the first blocking one, else the first warning. */
export function mainIssue(issues: readonly string[] | null | undefined): string | undefined {
  const found = new Set(issues || []);
  return ORDER.find(issue => found.has(issue));
}

export function photoVerdict(status: PhotoCheckStatus, issues: readonly string[] | null | undefined): PhotoVerdict {
  if (status === 'checking') return { tier: 'checking', issues: [] };
  if (status !== 'done') return { tier: 'unchecked', issues: [] };
  const known = (issues || []).filter(issue => blocking.has(issue) || warning.has(issue));
  return { tier: photoTier(known), issues: known, issue: mainIssue(known) };
}

/** A try-on may be sent on this verdict (after a tap the user made knowing it): never on a blocking photo, nor mid-check. */
export const canStartOn = (verdict: PhotoVerdict) => verdict.tier !== 'blocking' && verdict.tier !== 'checking';
/** A try-on may start by itself, with nothing said first (the first run, a tap with nothing to choose): a clean photo only. */
export const startsByItself = (verdict: PhotoVerdict, { warningsToo = false } = {}) =>
  verdict.tier === 'ok' || (warningsToo && verdict.tier === 'warning');

/** The codes the server sent with a 422 refusal (`photoProblems`), kept to the ones the app knows. */
export const knownProblems = (codes: unknown): string[] =>
  Array.isArray(codes) ? codes.filter((code): code is string => typeof code === 'string' && (blocking.has(code) || warning.has(code))) : [];
