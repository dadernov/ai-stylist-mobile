/** Pure decisions of the wardrobe rail (kept apart from React Native for tests). Positions are in pieces, velocities in px/ms. */

/** Below this a release is a placed drop rather than a flick. */
export const FLICK_VELOCITY = 0.25;
/** The hardest flick still lands within this many pieces, and the mounted window covers them. */
export const MAX_FLICK_STEPS = 3;
/** Pieces mounted on either side of the centre: they are decoded before they slide in. */
export const WINDOW_RADIUS = 3;

export const mod = (value: number, count: number) => count > 0 ? ((value % count) + count) % count : 0;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Three pieces or more go round; with two the same piece on both sides would look like a mistake, so the rail has ends. */
export const railLoops = (count: number) => count >= 3;

/** The positions the rail can rest at, given which position shows which list index. */
export function railBounds(center: number, index: number, count: number) {
  if (railLoops(count)) return { min: -Infinity, max: Infinity };
  const min = center - index;
  return { min, max: min + Math.max(0, count - 1) };
}

/** The positions to mount: every one holds a piece, none when the list is empty. */
export function railWindow(center: number, index: number, count: number, radius = WINDOW_RADIUS) {
  if (count <= 0) return [];
  const { min, max } = railBounds(center, index, count);
  const slots: number[] = [];
  for (let at = Math.max(min, center - radius); at <= Math.min(max, center + radius); at++) slots.push(at);
  return slots;
}

/** Past an end of the rail the drag gives only a little, and never as far as the next place. */
export function rubberBand(position: number, min: number, max: number, reach = 0.22) {
  if (position < min) return min - reach * (1 - Math.exp((position - min) / reach));
  if (position > max) return max + reach * (1 - Math.exp((max - position) / reach));
  return position;
}

/**
 * Where a release lands. `velocityX` is the finger's (right is positive: the rail then runs backwards);
 * `anchor` is where the rail was already heading when this drag began, so a flick made during the previous
 * one's landing counts on top of it instead of being lost; `origin` is the position the drag began from.
 */
export function snapTarget({ position, velocityX, anchor, origin, min, max }:
  { position: number; velocityX: number; anchor: number; origin: number; min: number; max: number }) {
  const speed = Math.abs(velocityX);
  if (speed < FLICK_VELOCITY) return clamp(Math.round(position), min, max);
  const direction = velocityX < 0 ? 1 : -1;
  const net = position - origin;
  const sameWay = net === 0 || Math.sign(net) === direction;
  const extra = speed >= 4.5 ? 2 : speed >= 3 ? 1 : 0;
  const near = direction > 0 ? Math.ceil(position) : Math.floor(position);
  const first = !sameWay ? near : direction > 0 ? Math.max(near, anchor + 1) : Math.min(near, anchor - 1);
  const limit = Math.round(position) + direction * MAX_FLICK_STEPS;
  const target = first + direction * extra;
  return clamp(direction > 0 ? Math.min(target, limit) : Math.max(target, limit), min, max);
}

/** The place to tick for when the rail comes close to a new centre; null while nothing new has arrived. */
export function centreTick(position: number, last: number, radius = 0.3) {
  const near = Math.round(position);
  return near !== last && Math.abs(position - near) <= radius ? near : null;
}

/**
 * The largest box of this width ÷ height within `side` × `height` (a square unless a height is given), so a piece stands
 * on the floor at its full size. An unmeasured picture is a square.
 */
export function fitBox(aspect: number | null | undefined, side: number, height = side) {
  const ratio = aspect && aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  return ratio >= side / height ? { width: side, height: side / ratio } : { width: height * ratio, height };
}

/** The place nearest to a position, within the rail's ends. */
export const nearestPlace = (position: number, min: number, max: number) => clamp(Math.round(position), min, max);

/** How long the native side's reports of the rail's previous life can still arrive after JS has put it elsewhere. */
export const ECHO_DISCARD_MS = 80;

/** Whether a position reported by the native side counts: under a finger JS knows better, and just after a jump it is out of date. */
export const echoCounts = ({ dragging, now, staleUntil }: { dragging: boolean; now: number; staleUntil: number }) =>
  !dragging && now >= staleUntil;

/** Where the focus goes when its piece has left the list: the piece that took its place, or the new last one. */
export const neighbourIndex = (lastIndex: number, count: number) => Math.max(0, Math.min(lastIndex, count - 1));

/** Where GarmentImage lays a photo with its own ground (a print) in a box it was not made for, as shares of that box. */
export const PRINT_FRAME = { width: 0.84, height: 0.92 };
export function printRect(box: { width: number; height: number }) {
  const width = box.width * PRINT_FRAME.width;
  const height = box.height * PRINT_FRAME.height;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}
/** The white border of a print, by its shorter side: 6 px at stage size, thinner on a small one, never gone. */
export const printBorder = (shortSide: number) => Math.max(2, Math.min(6, Math.round(shortSide * 0.04)));

/** A glyph of the serif's width as a share of its size, on average and a little over (Cyrillic is wide). */
const GLYPH_EM = 0.6;
/** A name's size such that its longest word fits the width: a word is never broken across lines. At most `size`, at least `min`. */
export function wordFitSize(text: string, width: number, size: number, min = Math.round(size * 0.75)) {
  const longest = Math.max(0, ...text.split(/\s+/).map(word => word.length));
  if (!longest || !(width > 0)) return size;
  return Math.max(min, Math.min(size, Math.floor(width / (longest * GLYPH_EM))));
}
/** Longer than this, a name over the stage is set a step smaller, so it still reads as a title on two lines. */
const LONG_NAME = 22;
/** The size of the name over the stage, for the width of its line: 32 (30 on a phone under 360 pt), a step smaller when long. */
export function stageNameSize(name: string, width: number) {
  const base = width < 328 ? 30 : 32;
  return wordFitSize(name, width, name.length > LONG_NAME ? base - 4 : base);
}
