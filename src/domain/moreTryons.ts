// «Запросить ещё примерки» (the closed beta) and the beta reminder: the pure rules, no React Native (tests/beta.cjs runs
// them in node).
import { Plan } from './plan';

/** The message the owner gets: always in Russian (he reads it), marked by the `kind` field for the server and Telegram. */
export const MORE_TRYONS_TEXT = 'Прошу ещё примерок';
export const MORE_TRYONS_KIND = 'more_tryons';
/** Without a renewal date a request is remembered this long. */
const UNDATED_MS = 30 * 86_400_000;

/** What the phone remembers once the request has gone: the plan period it was for, and when. */
export type MoreAsked = { period: string; at: number };

/**
 * The plan period a request belongs to: its renewal date and allowance. A new period, or more try-ons granted in this one
 * (`manage.py grant … --credits 40` keeps the date), makes a new request possible once they run out again.
 */
export const planPeriod = (plan: Plan) => `${plan.renewsAt ? String(plan.renewsAt) : 'undated'}:${plan.credits}`;

/** The button belongs to the beta only; the free plan keeps its own words (no request). */
export const canAskForMore = (plan?: Plan | null): plan is Plan => Boolean(plan && plan.kind === 'beta');

/** Already asked in this plan period: the button stands as «Запрос отправлен». */
export function askedThisPeriod(asked: MoreAsked | null | undefined, plan: Plan | null | undefined, now = Date.now()) {
  if (!asked || !plan) return false;
  if (asked.period !== planPeriod(plan)) return false;
  return plan.renewsAt ? true : now - asked.at < UNDATED_MS;
}

export function decodeAsked(raw: unknown): MoreAsked | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  return typeof value.period === 'string' && typeof value.at === 'number' && Number.isFinite(value.at) ? { period: value.period, at: value.at } : null;
}

/**
 * The beta reminder at a cold launch: the full three steps the first time an account sees it (or when the welcome says
 * something new: another edition), the short one («Это бета») every launch after that.
 */
export function reminderKind(seen: string | null, edition: string): 'full' | 'short' {
  return seen === edition ? 'short' : 'full';
}
