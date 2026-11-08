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

/** Annual billing: two months free. */
export const yearlyNote = 'При оплате за год — два месяца в подарок';

/** Shown wherever prices are; no App Store figure on purpose. */
export const appStoreNote = 'В приложении для iPhone подписка дороже на комиссию App Store';

/** 4490 → «4 490 ₽» (U+202F narrow no-break space between thousands, U+00A0 no-break space before ₽). */
export function formatRub(value: number): string {
  const digits = String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${digits} ₽`;
}
