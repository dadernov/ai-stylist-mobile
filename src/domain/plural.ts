// The one plural rule of the app (no React Native here: tests run it in node). Russian has three forms by the last
// digits («1 вещь», «2 вещи», «5 вещей», «21 вещь»); English and Chinese have one for exactly one and another for the
// rest («1 piece», «21 pieces»). A caller hands the three Russian source keys; English picks `one` or `many`.

export type PluralForm = 'one' | 'few' | 'many';
export type PluralForms<T> = { one: T; few: T; many: T };

/** The form a count takes in a language: ru by its last digits, en and zh by whether it is exactly one. */
export function pluralForm(n: number, lang: string): PluralForm {
  const count = Math.abs(Math.trunc(n));
  if (lang !== 'ru') return count === 1 ? 'one' : 'many';
  const mod10 = count % 10, mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'one';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
  return 'many';
}

/** The one of `forms` a count takes in `lang`: plural(21, 'en', keys) is the `many` key, plural(21, 'ru', keys) the `one`. */
export const plural = <T,>(n: number, lang: string, forms: PluralForms<T>): T => forms[pluralForm(n, lang)];
