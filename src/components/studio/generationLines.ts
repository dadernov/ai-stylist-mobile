/**
 * The runway while a try-on is made: which part of the show the real server stage is, and the line under the picture
 * that changes every few seconds. What is happening is said once, over the picture (runway/statusLine: «Примеряем»);
 * the line in the picture is the stylist's remarks only, which claim nothing, so two status lines never stand together.
 */

/** How long a line stays before the next one. */
export const LINE_MS = 4500;

/** The part of the show a stage is: the light finds the photo and reads the garments, they go on, the picture develops. */
export type RunwayPhase = 'reading' | 'dressing' | 'finishing';
/** The stage lines' groups, one per server stage (an older per-garment stage counts as the look going on). */
export type LineGroup = 'start' | 'upload' | 'queue' | 'outfit' | 'layers' | 'composite';

/** Without a stage the estimate is all there is: past this percent the look is going on (the server is past its queue). */
export const NO_STAGE_DRESSING_AT = 35;

export function lineGroup(stage: string | null | undefined, percent = 0): LineGroup {
  if (!stage) return percent >= NO_STAGE_DRESSING_AT ? 'outfit' : 'start';
  if (stage === 'upload' || stage === 'queue' || stage === 'layers' || stage === 'composite') return stage;
  return 'outfit';
}

export function runwayPhase(stage: string | null | undefined, percent = 0): RunwayPhase {
  const group = lineGroup(stage, percent);
  if (group === 'composite') return 'finishing';
  if (group === 'outfit' || group === 'layers') return 'dressing';
  return 'reading';
}


/** The stylist's remarks: true whenever they are read (RU keys; ≤ 40 characters). Some are the older tips, shortened. */
export const STYLIST_LINES = [
  'Подиум твой. Вещи тоже твои',
  'Хороший образ стоит минуты',
  'Мода проходит, стиль остаётся',
  'Лучший аксессуар — уверенность',
  'Плечи расправь: ты на подиуме',
  'Каждый выход — маленькая премьера',
  'Смотри сначала на образ целиком',
  'Картинка покажет силуэт, не размер',
  'Обувь решает: строго или легко',
  'Один акцент — и образ собран',
  'Монохром вытягивает силуэт',
  'Подиум любит тех, кто не спешит',
];

/** No line in the picture says what is happening any more (the status over it does): every step is a remark. */
export const isStageStep = (_step: number) => false;

/** The remark at a step: never the same twice in a row, whatever the stage does; `group` no longer changes the words. */
export function lineAt(step: number, _group: LineGroup, seed = 0): string {
  const at = (seed + Math.max(0, step)) % STYLIST_LINES.length;
  return STYLIST_LINES[at];
}

/** A new stage moves the remarks on by one at once, so the picture answers the change too. */
export const nextStageStep = (step: number) => step + 1;

/** The runway's light by phase: how much of the photo the dark (or the studio's white) still hides. */
export const VEIL = { reading: 0.9, dressing: 0.72, finishing: 0.5 } as const;

/** One loop of the runway's clock, per phase: the spot sweeping the photo, the garments going on, the light breathing. */
export function loopMs(phase: RunwayPhase, garments: number) {
  if (phase === 'dressing') return Math.max(2600, Math.min(5, garments) * 1500 + 800);
  if (phase === 'finishing') return 2400;
  return 2600;
}

/**
 * Garment `index` of `count` going onto the figure during one loop of the dressing clock (0 to 1): it waits lit in the
 * line, travels to the figure while it shrinks and fades, and all come back together at the loop's end.
 */
export function travelRange(index: number, count: number) {
  const span = 0.86 / Math.max(1, count);
  // Strictly increasing points: the native interpolation is not asked to divide by a zero-length step.
  const from = span * index + 0.02;
  const to = from + span;
  return {
    input: [0, from, to, 0.9, 0.9001, 1],
    move: [0, 0, 1, 1, 0, 0],
    opacity: [1, 1, 0, 0, 0, 1],
  };
}

/** The light opening a little as each garment reaches the figure: a multiplier of the veil over one dressing loop. */
export function arrivalPulse(count: number) {
  const input = [0];
  const output = [1];
  for (let index = 0; index < Math.max(1, count); index++) {
    const reach = travelRange(index, count).input[2];
    input.push(reach - 0.04, reach, reach + 0.08);
    output.push(1, 0.78, 1);
  }
  input.push(1); output.push(1);
  return { input, output };
}

/** The garment cards under the figure: few, small, sized from the frame's width. */
export function thumbLayout(width: number, count: number) {
  const shown = Math.min(5, Math.max(0, count));
  const size = Math.round(Math.max(26, Math.min(44, width * 0.12)));
  const gap = Math.round(size * 0.22);
  const row = shown * size + Math.max(0, shown - 1) * gap;
  return { shown, size, height: Math.round(size * 1.2), gap, left: (width - row) / 2 };
}

/** A number from a try-on's id: each look starts its remarks at its own place, the same in every window. */
export function lineSeed(key: string | undefined) {
  let hash = 7;
  for (const letter of key || '') hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
  return hash;
}
