/**
 * While a try-on is made: which part of the work the real server stage is, and the stylist's phrase that changes with
 * every garment in the light. What is happening is said once, under the hairline (tryon/statusLine: «Примеряем»); the
 * phrases claim nothing, so two status lines never stand together.
 */

/** The part of the work a stage is: the photo and the garments are read, they go on, the picture develops. */
export type DressingPhase = 'reading' | 'dressing' | 'finishing';
/** The stage lines' groups, one per server stage (an older per-garment stage counts as the look going on). */
export type LineGroup = 'start' | 'upload' | 'queue' | 'outfit' | 'layers' | 'composite';

/** Without a stage the estimate is all there is: past this percent the look is going on (the server is past its queue). */
export const NO_STAGE_DRESSING_AT = 35;

export function lineGroup(stage: string | null | undefined, percent = 0): LineGroup {
  if (!stage) return percent >= NO_STAGE_DRESSING_AT ? 'outfit' : 'start';
  if (stage === 'upload' || stage === 'queue' || stage === 'layers' || stage === 'composite') return stage;
  return 'outfit';
}

export function dressingPhase(stage: string | null | undefined, percent = 0): DressingPhase {
  const group = lineGroup(stage, percent);
  if (group === 'composite') return 'finishing';
  if (group === 'outfit' || group === 'layers') return 'dressing';
  return 'reading';
}

/** The stylist's remarks: true whenever they are read (RU keys; ≤ 40 characters). Some are the older tips, shortened. */
export const STYLIST_LINES = [
  'Вещи старые, образ новый',
  'Хороший образ стоит минуты',
  'Мода проходит, стиль остаётся',
  'Лучший аксессуар — уверенность',
  'Плечи расправь: так сядет лучше',
  'Закатай рукав, и рубашка оживёт',
  'Смотри сначала на образ целиком',
  'Картинка покажет силуэт, не размер',
  'Обувь решает: строго или легко',
  'Один акцент — и образ собран',
  'Монохром вытягивает силуэт',
  'Хорошие вещи сочетаются сами',
];

/** The phrase at a step: never the same twice in a row. */
export function lineAt(step: number, seed = 0): string {
  const at = (seed + Math.max(0, step)) % STYLIST_LINES.length;
  return STYLIST_LINES[at];
}

/** A number from a try-on's id: each look starts its remarks at its own place, the same in every window. */
export function lineSeed(key: string | undefined) {
  let hash = 7;
  for (const letter of key || '') hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
  return hash;
}
