/** The one source of plan names, limits and prices (₽, paid on the website). Used by the landing preview and /pricing. */

export type PlanId = 'free' | 'start' | 'plus';

export interface Plan {
  id: PlanId;
  name: string;
  /** ₽ per month; 0 for the free plan. */
  monthly: number;
  /** ₽ per year (two months free); null for the free plan. */
  yearly: number | null;
  /** Short line under the name. */
  tagline: string;
  features: string[];
}

export const plans: Plan[] = [
  {
    id: 'free',
    name: 'Бесплатно',
    monthly: 0,
    yearly: null,
    tagline: 'Чтобы попробовать',
    features: ['3 примерки', '10 вещей с ровным фото'],
  },
  {
    id: 'start',
    name: 'Старт',
    monthly: 449,
    yearly: 4490,
    tagline: 'Для каждого дня',
    features: ['30 примерок в месяц', 'Безлимитный гардероб'],
  },
  {
    id: 'plus',
    name: 'Плюс',
    monthly: 749,
    yearly: 7490,
    tagline: 'Для тех, кто примеряет много',
    features: ['100 примерок в месяц', 'Безлимитный гардероб', 'Приоритет в очереди'],
  },
];

/** Months a year's payment gives free, from the plan's own prices: 4 490 ₽ a year against 449 ₽ a month → 2. */
export function freeMonths(plan: Plan): number {
  if (plan.yearly === null || plan.monthly <= 0) return 0;
  return Math.max(0, Math.round(12 - plan.yearly / plan.monthly));
}

const MONTHS_IN_WORDS = ['', 'месяц', 'два месяца', 'три месяца', 'четыре месяца'];

/** «два месяца в подарок» for a plan billed yearly; empty when the year saves nothing. */
export function yearlyGift(plan: Plan): string {
  const months = freeMonths(plan);
  if (!months) return '';
  return `${MONTHS_IN_WORDS[months] ?? `${months} месяцев`} в подарок`;
}

/** What a yearly price is for, under the figure on a tag: «в год, два месяца в подарок». */
export function yearlyPer(plan: Plan): string {
  const gift = yearlyGift(plan);
  return gift ? `в год, ${gift}` : 'в год';
}

/** Annual billing, said once for all the paid plans (they share the same gift). */
const paid = plans.find((plan) => freeMonths(plan) > 0);
export const yearlyNote = paid ? `При оплате за год — ${yearlyGift(paid)}` : 'Можно оплатить сразу за год';

/** Shown wherever prices are; no App Store figure on purpose. */
export const appStoreNote = 'В приложении для iPhone подписка дороже на комиссию App Store';

/** 4490 → «4 490 ₽» (U+202F narrow no-break space between thousands, U+00A0 no-break space before ₽). */
export function formatRub(value: number): string {
  const digits = String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${digits} ₽`;
}
