/** Pure decisions of the wardrobe rail (kept apart from React Native for tests). Positions are in pieces, velocities in px/ms. */

/** Below this a release is a placed drop rather than a flick. */
export const FLICK_VELOCITY = 0.25;
/** The hardest flick still lands within this many pieces, and the mounted window covers them. */
export const MAX_FLICK_STEPS = 3;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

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
/** The white border of a print, by its shorter side: 6 px at stage size, thinner on a small one, never gone. */
export const printBorder = (shortSide: number) => Math.max(2, Math.min(6, Math.round(shortSide * 0.04)));
