/** The pure logic of the generation picture: a matrix of dots whose size and brightness follow slowly drifting soft blobs. The shader and the still fallback draw the same field. */

export const DOT_COLUMNS = 28;
/** Under this spacing dots merge: a small window has fewer of them, not smaller ones. */
const MIN_PITCH = 6;
const BLOBS = 5;
/** Below this many cells from the edge the cloud fades out: the rim stays tiny and dim. */
const RIM_CELLS = 4;
export const DOT_MIN_RADIUS = 0.045;
export const DOT_MAX_RADIUS = 0.235;
export const DOT_MIN_ALPHA = 0.2;

export type DotGrid = { pitch: number; columns: number; rows: number; originX: number; originY: number };

/** The matrix for a frame of this size, centred; 28 across on a full-size picture, its rows following the picture's shape. */
export function dotGrid(width: number, height: number): DotGrid {
  const pitch = Math.max(width / (DOT_COLUMNS + 1), MIN_PITCH);
  const columns = Math.max(1, Math.floor(width / pitch + 1e-6) - 1);
  const rows = Math.max(1, Math.floor(height / pitch + 1e-6) - 1);
  return { pitch, columns, rows, originX: (width - columns * pitch) / 2, originY: (height - rows * pitch) / 2 };
}

/** A number from a try-on's id: each look has its own cloud, the same in every window it is watched in. */
export function dotSeed(key: string | undefined) {
  let hash = 7;
  for (const letter of key || '') hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
  return hash;
}

/** The blobs at a moment, as x, y (0 to 1 of the frame), radius (of its shorter side), weight, four numbers each. Unhurried: tens of seconds per crossing. */
export function blobsAt(seconds: number, seed = 0) {
  const out: number[] = [];
  for (let i = 0; i < BLOBS; i++) {
    const phase = seed * 0.37 + i * 2.399;
    const x = 0.5 + 0.34 * Math.sin(seconds / (9 + i * 2.3) + phase);
    const y = 0.5 + 0.36 * Math.cos(seconds / (11 + i * 1.7) + phase * 1.3);
    const radius = 0.25 + 0.08 * Math.sin(seconds / (7 + i) + phase * 0.7);
    const weight = 0.55 + 0.32 * Math.sin(seconds / (6 + i * 1.3) + phase * 2.1);
    out.push(x, y, radius, weight);
  }
  return out;
}

const smooth = (from: number, to: number, value: number) => {
  const at = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return at * at * (3 - 2 * at);
};

/** One dot of the matrix: its centre, radius and brightness. A dot in the very corner is left out, as the frame's corner would cut it. */
export function dotAt(column: number, row: number, grid: DotGrid, width: number, height: number, blobs: number[]) {
  const x = grid.originX + (column + 0.5) * grid.pitch;
  const y = grid.originY + (row + 0.5) * grid.pitch;
  const side = Math.min(width, height);
  let sum = 0;
  for (let i = 0; i < BLOBS; i++) {
    const dx = (x - blobs[i * 4] * width) / (blobs[i * 4 + 2] * side);
    const dy = (y - blobs[i * 4 + 1] * height) / (blobs[i * 4 + 2] * side);
    sum += blobs[i * 4 + 3] * Math.exp(-(dx * dx + dy * dy));
  }
  const edge = Math.min(column, row, grid.columns - 1 - column, grid.rows - 1 - row);
  const glow = smooth(0.1, 1.05, sum) * smooth(0, RIM_CELLS, edge);
  const corner = (column === 0 || column === grid.columns - 1) && (row === 0 || row === grid.rows - 1);
  return { x, y, glow, radius: corner ? 0 : grid.pitch * (DOT_MIN_RADIUS + (DOT_MAX_RADIUS - DOT_MIN_RADIUS) * glow), alpha: corner ? 0 : DOT_MIN_ALPHA + (1 - DOT_MIN_ALPHA) * Math.pow(glow, 0.6) };
}

/** Light dots on a near-black ground, dark ones on a pale ground. */
export const dotColors = (isDark: boolean) => (isDark
  ? { dot: [0.96, 0.96, 0.95], ground: [0.094, 0.094, 0.098], dotCss: '#F5F5F2', groundCss: '#18181A' }
  : { dot: [0.1, 0.105, 0.115], ground: [0.945, 0.94, 0.925], dotCss: '#1A1B1D', groundCss: '#F1F0EC' });

/** What the shader wants, flat and in its order. `reveal` runs from 0 to 1. */
export function dotUniforms(width: number, height: number, isDark: boolean, blobs: number[], reveal: number) {
  const grid = dotGrid(width, height);
  const colors = dotColors(isDark);
  return [width, height, grid.originX, grid.originY, grid.pitch, grid.columns, grid.rows, ...colors.dot, ...colors.ground, reveal, ...blobs];
}

/**
 * One fill per frame: the JS side only sets uniforms, however many dots there are. The output is see-through where the picture has come:
 * in the reveal the brightest dots open first, each growing past its cell with the picture under the canvas showing inside, until nothing of the ground is left.
 */
export const DOT_SKSL = `
uniform float2 uSize;
uniform float2 uOrigin;
uniform float uPitch;
uniform float2 uCells;
uniform float3 uDot;
uniform float3 uGround;
uniform float uReveal;
uniform float4 uBlobs[${BLOBS}];

float soft(float from, float to, float value) {
  float at = clamp((value - from) / (to - from), 0.0, 1.0);
  return at * at * (3.0 - 2.0 * at);
}

half4 main(float2 p) {
  float2 cell = floor((p - uOrigin) / uPitch);
  float2 center = uOrigin + (cell + 0.5) * uPitch;
  float side = min(uSize.x, uSize.y);
  float sum = 0.0;
  for (int i = 0; i < ${BLOBS}; i++) {
    float2 d = (center - uBlobs[i].xy * uSize) / (uBlobs[i].z * side);
    sum += uBlobs[i].w * exp(-dot(d, d));
  }
  float2 far = uCells - 1.0 - cell;
  float edge = min(min(cell.x, cell.y), min(far.x, far.y));
  float glow = soft(0.1, 1.05, sum) * soft(0.0, ${RIM_CELLS.toFixed(1)}, edge);
  float outside = (edge < 0.0) ? 1.0 : 0.0;
  float corner = ((cell.x == 0.0 || far.x == 0.0) && (cell.y == 0.0 || far.y == 0.0)) ? 1.0 : 0.0;
  float absent = max(outside, corner);
  float radius = (1.0 - absent) * uPitch * (${DOT_MIN_RADIUS} + ${(DOT_MAX_RADIUS - DOT_MIN_RADIUS).toFixed(3)} * glow);
  float alpha = ${DOT_MIN_ALPHA} + ${(1 - DOT_MIN_ALPHA).toFixed(2)} * pow(glow, 0.6);

  float local = clamp(uReveal * 1.6 - 0.6 * (1.0 - glow), 0.0, 1.0);
  float grow = local * local * (3.0 - 2.0 * local);
  float opened = soft(0.0, 0.3, local);
  float r = mix(radius, uPitch * 0.8, grow);
  float blur = 0.45 + r * 0.1;
  float inside = 1.0 - soft(r - blur, r + blur, length(p - center));
  float fade = 1.0 - soft(0.9, 1.0, uReveal);

  float3 lit = mix(uGround, uDot, alpha);
  float keep = 1.0 - opened;
  float3 color = uGround * (1.0 - inside) + lit * inside * keep;
  float cover = (1.0 - inside) + inside * keep;
  return half4(half3(color * fade), half(cover * fade));
}`;
