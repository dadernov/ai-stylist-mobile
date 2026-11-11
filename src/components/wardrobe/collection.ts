// «Подиум», Гардероб = the collection: the order and numbers of the garments, the stage's layout and how a place moves.
// No React Native here (tests/stage-collection.cjs runs it in node). Positions are in places, as in railMotion.ts.

/**
 * The wardrobe's sections in show order: a garment's number in the collection is its place in this order (the wardrobe,
 * the try-on's strip and picker, the line-up all number by it).
 */
export const COLLECTION_SECTIONS = ['Верх', 'Низ', 'Обувь', 'Сумки', 'Аксессуары', 'Верхняя одежда'];

/** Places mounted each side of the one in the light: the neighbours at both edges, and one more coming in. */
export const COLLECTION_RADIUS = 2;

/**
 * The collection in show order: the sections in `order` first (each in the wardrobe's own order), any other section after
 * them in the order it is first met. A garment's exit number is its place here, from 1: stable while the wardrobe is.
 */
export function collectionOrder<T extends { section?: string }>(items: T[], order: string[]) {
  const names = [...order];
  for (const item of items) if (!names.includes(item.section || '')) names.push(item.section || '');
  return names.flatMap(name => items.filter(item => (item.section || '') === name));
}

/** The sections of a collection in show order: where each starts and ends (0-based, inclusive) and how many it has. */
export function sectionRuns<T extends { section?: string }>(collection: T[]) {
  const runs: Array<{ section: string; from: number; to: number; count: number }> = [];
  collection.forEach((item, at) => {
    const section = item.section || '';
    const last = runs[runs.length - 1];
    if (last && last.section === section) { last.to = at; last.count += 1; }
    else runs.push({ section, from: at, to: at, count: 1 });
  });
  return runs;
}

/** The collection has ends: the positions it can rest at, given which position shows which list index. */
export function collectionBounds(center: number, index: number, count: number) {
  const min = center - index;
  return { min, max: min + Math.max(0, count - 1) };
}

/** The positions to mount around the centre, within the ends. */
export function collectionWindow(center: number, index: number, count: number, radius = COLLECTION_RADIUS) {
  if (count <= 0) return [];
  const { min, max } = collectionBounds(center, index, count);
  const places: number[] = [];
  for (let at = Math.max(min, center - radius); at <= Math.min(max, center + radius); at++) places.push(at);
  return places;
}

/** The side gutter of the screen: nothing but the garment in the light touches the edge. */
export const GUTTER = 20;

/**
 * The stage's layout for a stage `width` × `height` (the area between the category words and the name). The garment
 * stands on a floor line near the bottom, leaving room under it for its pool of light and reflection; the giant number
 * sits behind it at the top left, inside the gutter (never cut by the edge), about a third of the stage tall, so the
 * garment covers part of it; the neighbours hang at both edges, one pitch out.
 */
export function collectionGeometry(width: number, height: number) {
  const below = Math.round(Math.max(22, Math.min(40, height * 0.07)));
  const floorY = Math.max(60, height - below);
  const subjectHeight = Math.max(40, floorY - Math.round(height * 0.04));
  const subjectWidth = Math.floor(Math.min(width * 0.62, subjectHeight * 0.95));
  return {
    width, height, floorY, below, subjectWidth, subjectHeight,
    subjectLeft: (width - subjectWidth) / 2,
    subjectTop: floorY - subjectHeight,
    /** The digits of the giant number: up to this tall and this wide, from this top, this far in from the left edge. */
    numberHeight: Math.floor(Math.min(height * 0.32, width * 0.4)),
    numberWidth: Math.round(width * 0.6),
    numberTop: Math.round(Math.max(4, height * 0.02)),
    numberLeft: GUTTER,
    /** One place along the stage: a neighbour stands this far out, half in the light at the edge. */
    pitch: Math.round(width * 0.6)
  };
}

/** The category words over the stage: «Все» and the sections the wardrobe has, in the wardrobe's order. */
export function categoryWords<T extends { section?: string }>(items: T[], order: string[]) {
  const names = order.filter(name => items.some(item => item.section === name));
  for (const item of items) if (item.section && !order.includes(item.section) && !names.includes(item.section)) names.push(item.section);
  return ['Все', ...names];
}

/**
 * The plain line under a garment's name: what it is, its colour and season, in sentence case («Рубашка · молочный ·
 * круглый год»). Empty facts are left out; only the first word keeps its capital.
 */
export function factsLine(parts: Array<string | null | undefined>) {
  const kept = parts.filter((part): part is string => Boolean(part && part.trim()));
  return kept.map((part, at) => (at === 0 ? part : part.charAt(0).toLocaleLowerCase() + part.slice(1))).join(' · ');
}

/** How dim a neighbour at the edge of the light is, in the show and in the studio (its opacity). */
export const NEIGHBOUR_OPACITY = { show: 0.3, studio: 0.45 } as const;

/**
 * How one place moves with the position, as interpolation ranges (all on the native side): it slides one pitch a place,
 * the one in the light whole, a neighbour dimmed (`dim` is its opacity) and a little smaller, two places out gone.
 * With reduced motion it only slides and dims.
 */
export function collectionKeyframes(at: number, pitch: number, dim: number, reduced: boolean) {
  const inputRange = [at - 2, at - 1, at, at + 1, at + 2];
  const translateX = { inputRange, outputRange: [2 * pitch, pitch, 0, -pitch, -2 * pitch] };
  const opacity = { inputRange, outputRange: [0, dim, 1, dim, 0] };
  if (reduced) return { translateX, opacity };
  return { translateX, opacity, scale: { inputRange, outputRange: [0.86, 0.92, 1, 0.92, 0.86] } };
}

/**
 * Where a tap lands on the stage: the middle band is the garment in the light, the bands either side its neighbours
 * (relative places −1 and +1) when they exist. In px from the stage's left edge, side by side, never overlapping.
 */
export function collectionBands(width: number, subjectWidth: number, hasPrevious: boolean, hasNext: boolean) {
  const left = (width - subjectWidth) / 2, right = left + subjectWidth;
  const bands: Array<{ d: number; left: number; right: number }> = [];
  if (hasPrevious) bands.push({ d: -1, left: 0, right: left });
  bands.push({ d: 0, left, right });
  if (hasNext) bands.push({ d: 1, left: right, right: width });
  return bands;
}
