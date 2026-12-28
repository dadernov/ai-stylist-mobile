// The account's try-on budget as the server tells it in /auth/me (`plan`), and how it reads in Profile. No React Native
// here: tests/beta.cjs runs it in node.
//
// beta: a manual grant (25 try-ons for 30 days to start), renewed in full when the period ends;
// free: the old daily default, renewed every day.

import { plural } from './plural';

export type PlanKind = 'beta' | 'free';
export type Plan = {
  kind: PlanKind;
  /** The whole allowance of the period. */
  credits: number;
  used: number;
  remaining: number;
  /** When the allowance starts again in full (ms since the epoch); absent if the server did not say. */
  renewsAt?: number;
};

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null);

/** A time from the server: an ISO string, or seconds / milliseconds since the epoch. */
export function decodeTime(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value < 1e12 ? Math.round(value * 1000) : Math.round(value);
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

/** `plan` of /auth/me; null for an older server (no plan) or anything unreadable. */
export function decodePlan(value: unknown): Plan | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const kind = raw.kind === 'beta' || raw.kind === 'free' ? raw.kind : null;
  const credits = count(raw.credits);
  if (!kind || credits === null) return null;
  const used = count(raw.used) ?? 0;
  const remaining = Math.min(credits, count(raw.remaining) ?? Math.max(0, credits - used));
  const renewsAt = decodeTime(raw.renewsAt);
  return { kind, credits, used, remaining, ...(renewsAt ? { renewsAt } : {}) };
}

/** «12 января» in the interface's locale: a date within the coming months needs no year (12 January next year included). */
export function renewDate(at: number, locale: string, now = Date.now()) {
  const date = new Date(at);
  const near = at >= now - 86_400_000 && at - now < 300 * 86_400_000;
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long', ...(near ? {} : { year: 'numeric' }) });
}

type T = (key: string, vars?: Record<string, string | number>) => string;

/** «Осталось 23 примерки из 25»: what is left, said as try-ons, in the plural the count takes. */
export const planLeft = (plan: Pick<Plan, 'remaining' | 'credits'>, t: T, lang: string) => t(plural(plan.remaining, lang, {
  one: 'Осталась {left} примерка из {total}', few: 'Осталось {left} примерки из {total}', many: 'Осталось {left} примерок из {total}' }), { left: plan.remaining, total: plan.credits });

/**
 * The two lines Profile shows: the headline («Осталось 23 примерки») and of how many, until when («из 25, до 12 января»; for
 * the daily default «из 5 на сегодня»). When none is left the headline says so and the second line says when they come back.
 */
export function planLines(plan: Plan, t: T, locale: string, now = Date.now()): { headline: string; detail: string } {
  const date = plan.renewsAt ? renewDate(plan.renewsAt, locale, now) : '';
  if (plan.remaining <= 0) {
    return {
      headline: t('Примерки закончились'),
      detail: plan.kind === 'beta' ? (date ? t('Снова будут {date}', { date }) : t('Если нужно больше — напиши нам')) : t('Снова будут завтра'),
    };
  }
  return {
    // The server's numbers as they are; that a look of several layers takes two is said where the limit is explained.
    headline: t(plural(plan.remaining, locale.slice(0, 2), { one: 'Осталась {left} примерка', few: 'Осталось {left} примерки', many: 'Осталось {left} примерок' }), { left: plan.remaining }),
    detail: plan.kind === 'free' ? t('из {total} на сегодня', { total: plan.credits }) : date ? t('из {total}, до {date}', { total: plan.credits, date }) : t('из {total} на месяц', { total: plan.credits }),
  };
}

/** Nothing left in this period: the try-on button stands disabled and says so. Unknown (null/undefined) holds nothing back. */
export const planExhausted = (plan?: Plan | null) => Boolean(plan && plan.remaining <= 0);
