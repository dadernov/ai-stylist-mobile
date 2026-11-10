/** Pure decisions of the wardrobe rail (kept apart from React Native for tests). Positions are in pieces, velocities in px/ms. */

/** Below this a release is a placed drop rather than a flick. */
export const FLICK_VELOCITY = 0.25;
/** The hardest flick still lands within this many pieces, and the mounted window covers them. */
export const MAX_FLICK_STEPS = 3;
/** Pieces mounted on either side of the centre: they are decoded before they slide in. */
export const WINDOW_RADIUS = 3;
export const THUMB_PITCH = 70;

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

/** The shorter way along the rail from one index to another; straight when the rail has ends. */
export function shortestDelta(from: number, to: number, count: number) {
  const direct = to - from;
  if (!railLoops(count)) return direct;
  const forward = mod(direct, count);
  return forward > count / 2 ? forward - count : forward;
}

/**
 * The looping strip. Its list is one long run of copies of the section, so a flick never meets an end; only the mounted
 * cells cost anything. A "copy" is a place on that run, and it shows the piece `mod(copy, count)`.
 * The run is long enough that no flick reaches an end: the offset is put back to the middle only at rest.
 */
const STRIP_RUN = 20000;
const STRIP_PADDING = 16;
/** A strip that fits on the screen stands still: nothing to go round. */
export const stripLoops = (count: number, viewWidth: number, pitch = THUMB_PITCH) => count > 0 && count * pitch + STRIP_PADDING * 2 > viewWidth;
export const stripRun = (count: number) => count > 0 ? Math.floor(STRIP_RUN / count) * count : 0;
export const stripMiddle = (index: number, count: number) => Math.floor(stripRun(count) / 2 / Math.max(1, count)) * count + index;
/** The copy of a piece closest to where the strip is. */
export function nearestCopy(from: number, index: number, count: number) {
  const forward = mod(index - from, count);
  return from + (forward > count / 2 ? forward - count : forward);
}
/** The scroll offset that centres a copy, and back: cells are `pitch` wide with the thumbnail in their middle. */
export const copyOffset = (copy: number, viewWidth: number, pitch = THUMB_PITCH) => copy * pitch + pitch / 2 - viewWidth / 2;
export const offsetToCopy = (offset: number, viewWidth: number, pitch = THUMB_PITCH) => (offset + viewWidth / 2 - pitch / 2) / pitch;
/** Further than this many pieces a strip going back to the stage jumps there: a long run of the row back would only look like a mistake. */
export const STRIP_GLIDE_BACK = 4;
/** Where a strip left off its piece goes: the nearest copy of it; `aligned` if it is there already (under a pixel). */
export function stripReturn(place: number, index: number, count: number) {
  const copy = nearestCopy(Math.round(place), index, count);
  const away = Math.abs(copy - place);
  return { copy, animated: away <= STRIP_GLIDE_BACK, aligned: away * THUMB_PITCH < 1 };
}
/** Where a strip at rest should be: the same piece near the middle if it has wandered far; otherwise where it is. */
export function recentred(copy: number, count: number) {
  const middle = stripMiddle(mod(copy, count), count);
  return Math.abs(copy - middle) > stripRun(count) / 4 ? middle : copy;
}

/** Faster than this (pieces a second) the strip is spinning, and the stage drops whatever costs image work. */
export const SPIN_SPEED = 10;
/** Slower than this a spin's tail has the stage's neighbours back, well before it ends; the gap keeps a speed around one line from flickering. */
export const SPIN_CALM_SPEED = 4.5;
export type SpinPhase = 'calm' | 'fast' | 'tail';
/** A spin's phase, from none to fast to its tail; it goes back to calm only by ending, not here. */
export function nextSpinPhase(phase: SpinPhase, speed: number): SpinPhase {
  if (speed > SPIN_SPEED) return 'fast';
  return phase === 'fast' && speed < SPIN_CALM_SPEED ? 'tail' : phase;
}
/** The fastest the stage slides; a strip going faster has the stage skip pieces instead of decoding each. */
export const STAGE_MAX_SPEED = 9;
export const STAGE_SKIP_GAP_MS = 120;
const STAGE_SKIP_AT = 1.5;
export const STRIP_TICK_GAP_MS = 70;

/** The whole number of places between the rail and the strip such that each shows the same piece, as close as can be to where the rail is. */
export function stripShift(stripPlace: number, railNow: number, center: number, index: number, count: number) {
  const base = center - index;
  return base + count * Math.round((railNow - stripPlace - base) / count);
}
/** One step of the stage after the strip: on the strip itself up to its top speed, behind it above that. */
export function stageFollow(shown: number, target: number, dtMs: number, maxSpeed = STAGE_MAX_SPEED) {
  const reach = maxSpeed * Math.min(dtMs, 50) / 1000;
  const gap = target - shown;
  return Math.abs(gap) <= reach ? target : shown + Math.sign(gap) * reach;
}
/** Pieces the stage jumps over now, not often: its place stays, what stands there moves on to what the strip shows. */
export function stageSkip(shown: number, target: number, sinceLastMs: number) {
  const gap = target - shown;
  return Math.abs(gap) < STAGE_SKIP_AT || sinceLastMs < STAGE_SKIP_GAP_MS ? 0 : Math.trunc(gap);
}
/** A tick for a new piece at the middle of the strip: at most one per gap, the ones in between are simply not played. */
export function stripTick(place: number, lastPlace: number, now: number, lastAt: number, gapMs = STRIP_TICK_GAP_MS) {
  const near = Math.round(place);
  return near !== lastPlace && now - lastAt >= gapMs ? near : null;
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

/** A piece is never taller than this many times the widest it may be: a long dress still has paper around it. */
const TALLEST = 1.25;
/**
 * The stage's layout. The pieces stand on one floor line, kept at a fixed height above the stage's foot (a name on two
 * lines makes the stage shorter from the top and never moves the feet); under it lies the contact shadow's room. A piece
 * may be as wide as leaves its neighbours room to peek in, and as tall as the stage allows above the floor, up to TALLEST.
 */
export function showcaseGeometry(stageHeight: number, stageWidth: number, reduced = false) {
  const width = Math.max(140, stageWidth - 90);
  const floor = Math.round(Math.min(36, Math.max(18, width * 0.1)));
  const floorY = Math.max(0, stageHeight - floor);
  // A little paper above the tallest piece, so it never touches the name.
  const air = Math.max(8, Math.round(stageHeight * 0.04));
  const height = Math.max(0, Math.min(floorY - air, width * TALLEST));
  // Flat neighbours need the room that turning and shrinking gives the others.
  return { width, height, floor, top: floorY - height, floorY, stageWidth, pitch: stageWidth * (reduced ? 0.75 : 0.5) };
}

const SIDE_ANGLE = 40;
const SIDE_SCALE = 0.72;
const SIDE_RISE = 10;
/** The neighbours peek in quieter than the piece in focus: the paper shows through them. */
const SIDE_OPACITY = 0.5;
/** A piece holds its true colour around the centre: nearly whole until it is well on its way out. */
const NEAR_CENTRE = 0.4;
const NEAR_OPACITY = 0.95;

/**
 * How one place moves with the position: each is an interpolation's ranges, so all of it runs on the native side.
 * To the right of the centre a piece turns its inner edge away, to the left the same mirrored; farther off it is gone.
 * With reduced motion it only slides and fades.
 */
export function depthKeyframes(at: number, pitch: number, reduced: boolean) {
  const near = [at - 1, at, at + 1];
  const translateX = { inputRange: [at - 1, at + 1], outputRange: [pitch, -pitch] };
  const focus = { inputRange: near, outputRange: [0, 1, 0] };
  if (reduced) return { translateX, focus, opacity: { inputRange: near, outputRange: [0.3, 1, 0.3] } };
  return {
    translateX, focus,
    opacity: { inputRange: [at - 2, at - 1, at - NEAR_CENTRE, at, at + NEAR_CENTRE, at + 1, at + 2], outputRange: [0, SIDE_OPACITY, NEAR_OPACITY, 1, NEAR_OPACITY, SIDE_OPACITY, 0] },
    scale: { inputRange: near, outputRange: [SIDE_SCALE, 1, SIDE_SCALE] },
    rise: { inputRange: near, outputRange: [-SIDE_RISE, 0, -SIDE_RISE] },
    rotateY: { inputRange: near, outputRange: [`${-SIDE_ANGLE}deg`, '0deg', `${SIDE_ANGLE}deg`] }
  };
}
