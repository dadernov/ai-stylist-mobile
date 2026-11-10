// «Примерочная», the wardrobe rail: how the garments hang along the brass rod. No React Native here (tests/room-rail.cjs
// runs it in node). Positions are in places along the rail, as in railMotion.ts.

/** The hanger picture's shares (see materials.ts HANGER_GEOMETRY): the hook's bend, the neckline. */
const HOOK_Y = 0.1;
const NECK_Y = 0.44;
const HANGER_ASPECT = 480 / 306;

/** Neighbours shown each side of the garment in focus, at most (fewer when the wardrobe is small). */
export const HANG_RADIUS = 4;

/**
 * The look of each place by its distance from the centre (0 = in focus): how far out it hangs (a share of the stage's
 * width; the steps shrink, as a rail does going away), how far it is turned (edge-on to you, like clothes on a real rod),
 * how small it is, how much darker in the evening and by day, and whether it is still there.
 */
export const HANG = {
  spread: [0, 0.29, 0.385, 0.465, 0.54],
  angle: [0, 58, 62, 64, 66],
  scale: [1, 0.86, 0.82, 0.79, 0.76],
  dimEvening: [0, 0.46, 0.5, 0.54, 0.56],
  dimDay: [0, 0.08, 0.12, 0.15, 0.18],
  opacity: [1, 1, 1, 0.92, 0],
  /** How much of the settle sway each place takes. */
  sway: [1, 0.7, 0.55, 0.45, 0.4]
} as const;

/** With reduced motion the neighbours only slide (flat, farther out) and fade. */
const FLAT_SPREAD = [0, 0.66, 1.3, 1.9, 2.5];
const FLAT_OPACITY = [1, 0.55, 0, 0, 0];

/**
 * Where a tap lands on the rail: one vertical band per hanging place, side by side and never overlapping, so a tap (or a
 * test's click) always reaches the place it is over even where the turned garments overlap. The centre band is the
 * hanger's width; each neighbour's band runs to halfway to the next one out, and the last runs to the stage's edge.
 * `places` are distances from the centre (…, -1, 0, 1, …); bands are in px from the stage's left edge.
 */
export function hitBands(width: number, hangerWidth: number, places: number[], reduced = false) {
  const spread = reduced ? FLAT_SPREAD : HANG.spread;
  const x = (d: number) => width / 2 + Math.sign(d) * (spread[Math.min(Math.abs(d), spread.length - 1)] ?? 0) * width;
  const half = hangerWidth / 2;
  const bands: Array<{ d: number; left: number; right: number }> = [];
  for (const d of places) {
    if (d === 0) { bands.push({ d, left: width / 2 - half, right: width / 2 + half }); continue; }
    const outward = Math.sign(d);
    const inner = Math.abs(d) === 1 ? width / 2 + outward * half : (x(d - outward) + x(d)) / 2;
    const farther = places.includes(d + outward);
    const outer = farther ? (x(d) + x(d + outward)) / 2 : outward > 0 ? width : 0;
    const left = Math.max(0, Math.min(inner, outer)), right = Math.min(width, Math.max(inner, outer));
    if (right - left >= 1) bands.push({ d, left, right });
  }
  return bands;
}

/** How many neighbours a side, so that no garment shows twice at once: 2r + 1 places for `count` things on a loop. */
export function hangRadius(count: number, loops: boolean) {
  if (!loops) return HANG_RADIUS;
  return Math.max(0, Math.min(HANG_RADIUS, Math.floor((count - 1) / 2)));
}

type AngleRange = { inputRange: number[]; outputRange: string[] };

/**
 * How one place on the rail moves with the position, as interpolation ranges (all of it runs on the native side).
 * `translateX` in px for a stage `width` wide; `rotateY` turns a piece right of the centre with its inner edge away (negative
 * angles) and the left ones mirrored; `scale` and the dims are symmetric. With reduced motion only translateX and opacity.
 */
export function hangKeyframes(at: number, width: number, reduced: boolean) {
  const spread = reduced ? FLAT_SPREAD : HANG.spread;
  const n = HANG.spread.length - 1;
  const inputRange = Array.from({ length: n * 2 + 1 }, (_, i) => at - n + i);
  // d: where the place hangs relative to the centre at each input (positive = right of it).
  const ds = inputRange.map(p => at - p);
  const pick = (values: readonly number[]) => ds.map(d => values[Math.min(values.length - 1, Math.abs(d))]);
  const translateX = { inputRange, outputRange: ds.map(d => Math.sign(d) * spread[Math.abs(d)] * width) };
  const opacity = { inputRange, outputRange: pick(reduced ? FLAT_OPACITY : HANG.opacity) };
  const focus = { inputRange: [at - 1, at, at + 1], outputRange: [0, 1, 0] };
  if (reduced) return { translateX, opacity, focus };
  return {
    translateX, opacity, focus,
    rotateY: { inputRange, outputRange: ds.map(d => `${d === 0 ? 0 : -Math.sign(d) * HANG.angle[Math.abs(d)]}deg`) } as AngleRange,
    scale: { inputRange, outputRange: pick(HANG.scale) },
    dimEvening: { inputRange, outputRange: pick(HANG.dimEvening) },
    dimDay: { inputRange, outputRange: pick(HANG.dimDay) },
    sway: { inputRange, outputRange: pick(HANG.sway) }
  };
}

/**
 * The stage's layout for a stage `width` × `height`: the rod near the top, the hangers hooked on it, the garments below.
 * The hanger in focus is about half the stage wide (less on a short stage); the garment may hang down to just above the
 * stage's foot. Everything in px, relative to the stage; `slot*` is one hanging place (hanger + garment) before transforms.
 */
export function railGeometry(width: number, height: number) {
  const hangerWidth = Math.round(Math.max(88, Math.min(width * 0.47, height * 0.46, 240)));
  const hangerHeight = hangerWidth / HANGER_ASPECT;
  const rodHeight = Math.round(Math.max(7, Math.min(12, width * 0.028)));
  const rodY = Math.round(Math.max(6, Math.min(14, height * 0.03)));
  const slotTop = rodY + rodHeight / 2 - hangerHeight * HOOK_Y;
  const neck = hangerHeight * NECK_Y;
  const air = Math.max(6, Math.round(height * 0.025));
  const garmentHeight = Math.max(40, height - slotTop - neck - air);
  const slotHeight = neck + garmentHeight;
  return {
    width, height, hangerWidth, hangerHeight, rodY, rodHeight, slotTop, slotHeight,
    slotLeft: (width - hangerWidth) / 2,
    /** The garment's top inside the slot, and the room it may take. */
    neck, garmentHeight, garmentWidth: hangerWidth * 1.22,
    /** From the slot's middle to its top: the pivot every place turns, scales and sways about (the hook on the rod). */
    pivot: slotHeight / 2,
    /** How far the rail moves under a finger for one place: the first neighbour's distance. */
    pitch: width * HANG.spread[1]
  };
}

/** How a piece hangs: clothes on the wooden hanger; bags, shoes and accessories from a brass S-hook. */
export function mountFor(section?: string): 'hanger' | 'hook' {
  return section === 'Сумки' || section === 'Обувь' || section === 'Аксессуары' ? 'hook' : 'hanger';
}

/**
 * The closet view («Все вещи»): rows of small hangers on rods. How many hang on one rod for a sheet `inner` px wide (at
 * least 3, about 104 px each), and each one's width.
 */
export function closetColumns(inner: number, gap = 10) {
  const columns = Math.max(3, Math.min(6, Math.floor((inner + gap) / (104 + gap))));
  return { columns, cell: Math.floor((inner - gap * (columns - 1)) / columns) };
}

/**
 * The closet's rods: the whole wardrobe in rows of `columns`, sorted by section (the known sections in `order` first, any
 * other after them in the order it is first met, a piece's own order kept within its section). The first piece of each
 * section carries its section's name and size, for the divider tag hung on the rod above it.
 */
export function closetRows<T extends { section?: string }>(items: T[], order: string[], columns: number) {
  const names = [...order];
  for (const item of items) if (!names.includes(item.section || '')) names.push(item.section || '');
  const sorted = names.flatMap(name => items.filter(item => (item.section || '') === name));
  const sizes = new Map(names.map(name => [name, items.filter(item => (item.section || '') === name).length]));
  const cells = sorted.map((item, at) => {
    const section = item.section || '';
    const first = at === 0 || (sorted[at - 1].section || '') !== section;
    return { item, tag: first ? { section, count: sizes.get(section) ?? 0 } : null };
  });
  const rows: Array<{ key: string; cells: typeof cells }> = [];
  for (let start = 0; start < cells.length; start += columns) rows.push({ key: String(start), cells: cells.slice(start, start + columns) });
  return rows;
}
