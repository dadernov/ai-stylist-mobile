// Where a cut-out's garment really is inside its picture. No React Native here (tests/lineup-figure.cjs runs it in node).
//
// A cut-out comes with transparent margins that are rarely even: the server crops to the garment with a 4 % margin, but
// faint matting, a shadow it kept or a picture added from elsewhere leave more room on one side than the other, and a
// garment photographed at an angle (jeans laid diagonally) fills its box crookedly. The figure therefore lays each piece
// out by its opaque box, not by the picture's, and straightens a long garment that lies tilted.
//
// The picture is read once, small (at most GRID px a side), as its alpha channel (useGarmentBounds does the reading).

/** The side of the small grid a picture is read at. */
export const GRID = 72;
/** What counts as garment: alpha above this (of 255). Faint matting at the edge does not. */
const SOLID = 56;

/**
 * The opaque box of a picture: `x0…x1`, `y0…y1` as fractions of the picture's width and height (the box drawn upright),
 * plus, for a garment lying tilted, the turn that stands it upright (`tilt`, degrees, clockwise on screen) and its box once
 * turned (`turned`: offsets of its edges from the picture's centre, in picture widths). `elongation`: how much longer the
 * garment is than wide along its own axis (a tilt is only trusted for an elongated shape).
 */
export type GarmentBounds = {
  x0: number; y0: number; x1: number; y1: number;
  tilt: number;
  elongation: number;
  turned: { left: number; top: number; right: number; bottom: number } | null;
};

/** Upright, a full picture: what is assumed until the picture is read, and for a picture that can't be. */
export const FULL_BOUNDS: GarmentBounds = { x0: 0, y0: 0, x1: 1, y1: 1, tilt: 0, elongation: 1, turned: null };

/**
 * Without a reading (no pixel access on this device): the server's own crop is 4 % of the longer side on every side, so
 * that much is trimmed and no more. Conservative: a picture with wider margins stays a little small, never cut.
 */
export function assumedBounds(aspect: number | null | undefined): GarmentBounds {
  const a = typeof aspect === 'number' && aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  // The margin is 4 % of the garment's longer side: as a share of the picture's width and of its height.
  const m = 0.04 / 1.08;
  const mx = a >= 1 ? m : m / a, my = a >= 1 ? m * a : m;
  return { x0: mx, y0: my, x1: 1 - mx, y1: 1 - my, tilt: 0, elongation: 1, turned: null };
}

/** The size of the grid a picture of `width` × `height` is read at. */
export function gridSize(width: number, height: number) {
  const k = GRID / Math.max(1, width, height);
  return { w: Math.max(1, Math.round(width * k)), h: Math.max(1, Math.round(height * k)) };
}

/**
 * The bounds from a small picture's pixels (`rgba`: 4 bytes a pixel, `w` × `h`; or one alpha byte a pixel with
 * `stride` 1). Null when nothing in it is opaque (an empty or fully transparent picture).
 */
export function boundsFromPixels(pixels: ArrayLike<number>, w: number, h: number, stride = 4, alphaAt = 3): GarmentBounds | null {
  const at = (x: number, y: number) => pixels[(y * w + x) * stride + (stride === 1 ? 0 : alphaAt)];
  // Rows and columns that hold garment: a speck of matting (fewer than two pixels) does not count.
  const rows = new Array<number>(h).fill(0), cols = new Array<number>(w).fill(0);
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) > SOLID) { rows[y]++; cols[x]++; n++; sx += x; sy += y; }
  }
  if (n < 4) return null;
  const first = (counts: number[]) => counts.findIndex(c => c >= 2);
  const last = (counts: number[]) => counts.length - 1 - [...counts].reverse().findIndex(c => c >= 2);
  const fx = first(cols), lx = last(cols), fy = first(rows), ly = last(rows);
  if (fx < 0 || fy < 0) return null;
  const box = { x0: fx / w, x1: (lx + 1) / w, y0: fy / h, y1: (ly + 1) / h };
  // Its axis, from the second moments of what is opaque (y grows downwards, as on the screen).
  const cx = sx / n, cy = sy / n;
  let xx = 0, yy = 0, xy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) > SOLID) { const dx = x - cx, dy = y - cy; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
  }
  xx /= n; yy /= n; xy /= n;
  const spread = Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
  const major = (xx + yy) / 2 + spread, minor = Math.max(1e-6, (xx + yy) / 2 - spread);
  const elongation = Math.sqrt(major / minor);
  // The major axis' angle on the screen (clockwise from the x axis), and how far it leans off the nearest upright or level.
  const theta = (Math.atan2(2 * xy, xx - yy) / 2) * (180 / Math.PI);
  const lean = theta - Math.round(theta / 90) * 90;
  // The turn that stands it upright, and its box once turned (about the picture's centre, in picture widths).
  const tilt = -lean;
  let turned: GarmentBounds['turned'] = null;
  if (Math.abs(tilt) >= 0.5) {
    const r = (tilt * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (at(x, y) <= SOLID) continue;
      // The pixel's centre about the picture's centre, in grid px; turned clockwise on the screen by `tilt`.
      const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2;
      const tx = px * cos - py * sin, ty = px * sin + py * cos;
      if (tx < left) left = tx; if (tx > right) right = tx; if (ty < top) top = ty; if (ty > bottom) bottom = ty;
    }
    turned = { left: (left - 0.5) / w, right: (right + 0.5) / w, top: (top - 0.5) / w, bottom: (bottom + 0.5) / w };
  }
  return { ...box, tilt, elongation, turned };
}

/** Garments that hang long and can be stood upright when they lie tilted (a top's sleeves make its axis unreliable). */
const STRAIGHTENED = new Set(['long', 'dress', 'jumpsuit', 'short']);
/** A tilt smaller than this is left as photographed; a larger one is a garment on its side, not a tilt. */
const TILT_MIN = 4, TILT_MAX = 35;

/**
 * How a piece is drawn from its bounds: the shape of its opaque box (once stood upright, for a long garment that lies
 * tilted), and the turn to give its picture. `aspect` is the picture's own width ÷ height.
 */
export function garmentShape(bounds: GarmentBounds, aspect: number, role: string) {
  const turn = STRAIGHTENED.has(role) && bounds.turned && Math.abs(bounds.tilt) >= TILT_MIN && Math.abs(bounds.tilt) <= TILT_MAX && bounds.elongation >= 1.8;
  if (turn && bounds.turned) {
    const { left, right, top, bottom } = bounds.turned;
    // Offsets in picture widths: the box is (right − left) wide and (bottom − top) tall, in the same unit.
    return { aspect: (right - left) / Math.max(1e-6, bottom - top), turn: bounds.tilt,
      // The opaque box in the turned picture, in picture widths about its centre.
      box: { left, top, right, bottom } };
  }
  const h = 1 / Math.max(1e-6, aspect);
  // Upright: the same box in picture widths about the centre.
  const box = { left: bounds.x0 - 0.5, right: bounds.x1 - 0.5, top: (bounds.y0 - 0.5) * h, bottom: (bounds.y1 - 0.5) * h };
  return { aspect: (box.right - box.left) / Math.max(1e-6, box.bottom - box.top), turn: 0, box };
}

/**
 * Where to draw a picture so that its opaque box fills `target` (px): the picture's own rect (left, top, width, height;
 * before the turn, which goes about its centre) and the turn in degrees.
 */
export function pictureRect(target: { x: number; y: number; w: number; h: number }, shape: ReturnType<typeof garmentShape>, aspect: number) {
  const { box } = shape;
  const unit = target.w / Math.max(1e-6, box.right - box.left);
  const width = unit, height = unit / Math.max(1e-6, aspect);
  // The box's centre lies (cx, cy) picture widths from the picture's centre.
  const cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2;
  const centreX = target.x + target.w / 2 - cx * unit, centreY = target.y + target.h / 2 - cy * unit;
  return { left: centreX - width / 2, top: centreY - height / 2, width, height, turn: shape.turn };
}
