/**
 * The waiting scene's geometry (DressingStage): the look's garments on a slow turntable, one at a time in the light, and
 * the same garments as an even grid before and after it. Pure numbers for the native driver: one clock, tables read by it.
 */
import { boardColumns, boardGrid } from '../board/board';

/** One beat: the next garment comes into the light and the stylist's phrase changes, together. */
export const BEAT_MS = 4000;
/** How long the turn itself takes; the rest of the beat stands still. */
export const TURN_MS = 1250;
/** Points of the table per garment step: enough for a round path from straight lines. */
const SAMPLES = 12;
/** The angle between neighbours: enough of each shows beside the one in the light. */
const NEIGHBOUR = (84 / 180) * Math.PI;

export type Pose = { x: number; y: number; scale: number; opacity: number };

/** Where a garment is on the turntable, `offset` steps from the front (0: in the light; it wraps round). */
export function ringPose(offset: number, count: number, radius: number): Pose {
  if (count < 2) return { x: 0, y: 0, scale: 1, opacity: 1 };
  // The nearer way round; the neighbours always stand at the same angle, however many garments there are.
  let away = ((offset % count) + count) % count;
  if (away > count / 2) away -= count;
  const angle = Math.max(-Math.PI, Math.min(Math.PI, away * (count === 2 ? Math.PI : NEIGHBOUR)));
  // 1 at the front, 0 at the back.
  const near = (Math.cos(angle) + 1) / 2;
  return {
    x: Math.sin(angle) * radius,
    y: -(1 - near) * radius * 0.16,
    scale: 0.4 + 0.6 * near ** 1.4,
    // The one in the light is the only whole one: its neighbours are a hint, the far side is not there.
    opacity: near ** 2.6
  };
}

export type PoseTable = { input: number[]; x: number[]; y: number[]; scale: number[]; opacity: number[] };

/** Garment `index` over one whole round of the clock (0 to `count`, one unit a garment). */
export function ringTable(index: number, count: number, radius: number): PoseTable {
  const table: PoseTable = { input: [], x: [], y: [], scale: [], opacity: [] };
  const points = Math.max(1, count) * SAMPLES;
  for (let point = 0; point <= points; point++) {
    const clock = point / SAMPLES;
    const pose = ringPose(index - clock, count, radius);
    table.input.push(clock);
    table.x.push(pose.x); table.y.push(pose.y); table.scale.push(pose.scale); table.opacity.push(pose.opacity);
  }
  return table;
}

/** The garment in the light on a beat, and how near each one stands to it (the drawing order: the nearest on top). */
export const frontAt = (beat: number, count: number) => (count ? ((beat % count) + count) % count : 0);
export function depthOf(index: number, front: number, count: number) {
  const away = Math.abs(index - front);
  return count - Math.min(away, count - away);
}

/** The room a garment has when it stands in the light, and how much of it its opaque pixels may cover (board.ts garmentFit). */
export const lightBox = (width: number, height: number) => ({ width: Math.round(Math.min(width * 0.78, height * 0.86)), height: Math.round(height * 0.88) });
export const LIGHT_WEIGHT = 0.46;

/** The look standing whole: the board's even cells in the middle of the scene, taller where there is room for it (one row, three in a row). */
export function standGrid(count: number, width: number, height: number, gutter = 20, gap = 12) {
  const columns = boardColumns(count), rows = Math.max(1, Math.ceil(count / columns));
  const cellW = (width - gutter * 2 - gap * (columns - 1)) / columns;
  const tall = Math.min(height - 24, rows * cellW * (rows === 1 ? 2.3 : columns > 2 ? 1.7 : 1.4) + gap * (rows - 1));
  return { cells: boardGrid(count, width - gutter * 2, tall, { gap }).cells, top: (height - tall) / 2 };
}
