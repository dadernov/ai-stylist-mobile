// «Разворот»: an outfit shown as a magazine «get the look» board — every garment in its own equal cell of a tidy grid,
// hairlines between the cells, each garment whole in its cell with the same visual weight as the others, its name under
// it. Nothing overlaps, nothing is turned, nothing is «worn». No React Native here (tests/lineup-board.cjs).

type Itemish = { id: string; section?: string; category?: string };

/** Where a piece goes in the board's reading order: the body's order, from the outer layer down to what is carried. */
export type BoardRole = 'outer' | 'layer' | 'top' | 'bottom' | 'shoes' | 'bag' | 'accessory';

/** At most this many pieces on one board (3 × 3 with a cell to spare). */
export const BOARD_MAX = 8;
/** The share of a garment's box its opaque pixels cover: the same for every piece, so a shoe weighs what a coat does. */
export const BOARD_WEIGHT = 0.42;
/** Assumed opaque share of a cut-out not yet measured by the server (no cutoutMeta). */
export const ASSUMED_FILL = 0.55;
/** The height kept under a cell's garment for its name (Golos 12, one line). */
export const NAME_HEIGHT = 20;
/** Names show only on a phone this wide and in cells at least this big: at 320 pt the pictures need the room. */
export const NAMES_MIN_WINDOW = 360;
const NAMES_MIN_CELL = 92;

const ONE_PIECE = new Set(['Платье', 'Сарафан', 'Комбинезон']);
/** Worn over a top though kept among the tops: a cardigan, a waistcoat, a blazer. */
const LAYERS = /кардиган|жилет|жакет|пиджак|болеро|накидк/i;
const ORDER: Record<BoardRole, number> = { outer: 0, layer: 1, top: 2, bottom: 3, shoes: 4, bag: 5, accessory: 6 };

/** A piece's place in the body's order: outerwear, a layer, the top (a dress too), the bottom, shoes, the bag, the rest. */
export function boardRole(item: Itemish): BoardRole {
  const category = item.category || '';
  if (item.section === 'Верхняя одежда') return 'outer';
  if (ONE_PIECE.has(category) || item.section === 'Платья') return 'top';
  if (item.section === 'Верх') return LAYERS.test(category) ? 'layer' : 'top';
  if (item.section === 'Низ') return 'bottom';
  if (item.section === 'Обувь') return 'shoes';
  if (item.section === 'Сумки') return 'bag';
  return 'accessory';
}

/** The pieces in the board's order (the body's; the look's own order among equals), at most BOARD_MAX. */
export function boardPieces<T extends Itemish>(items: T[]): T[] {
  return items.map((item, at) => ({ item, at, rank: ORDER[boardRole(item)] }))
    .sort((a, b) => a.rank - b.rank || a.at - b.at)
    .slice(0, BOARD_MAX)
    .map(entry => entry.item);
}

/** Columns for a board of `count` pieces: one alone, two up to four, three from five (two rows, then three). */
export const boardColumns = (count: number) => count <= 1 ? 1 : count <= 4 ? 2 : 3;

export type BoardRect = { x: number; y: number; w: number; h: number };
export type BoardCell = BoardRect & { index: number; row: number; column: number; box: BoardRect; name: BoardRect | null };
export type BoardLine = { x: number; y: number; w: number; h: number };
export type BoardGrid = { columns: number; rows: number; cellW: number; cellH: number; names: boolean; pad: number; cells: BoardCell[]; lines: BoardLine[] };

/**
 * The grid of a board `width` × `height` for `count` pieces: equal cells filling the whole box (the stage it is given;
 * nothing ever scrolls inside it), a short last row centred, the hairlines between neighbouring cells and between rows.
 * Each cell keeps a padded box for its garment and, with `names`, a line under it for the name (when the cell is big
 * enough to spare it).
 */
export function boardGrid(count: number, width: number, height: number, { names = false, line = 1 }: { names?: boolean; line?: number } = {}): BoardGrid {
  const n = Math.max(0, Math.min(BOARD_MAX, Math.floor(count)));
  const columns = boardColumns(n);
  const rows = Math.max(1, Math.ceil(n / columns));
  const w = Math.max(0, width), h = Math.max(0, height);
  const cellW = w / columns, cellH = h / rows;
  const named = names && cellW >= NAMES_MIN_CELL && cellH >= NAMES_MIN_CELL + NAME_HEIGHT;
  const pad = Math.round(Math.max(2, Math.min(14, Math.min(cellW, cellH) * 0.07)));
  const label = named ? NAME_HEIGHT : 0;
  // The name takes a little more of the cell's width than the garment does.
  const nameInset = Math.min(pad, 6);
  const cells: BoardCell[] = [];
  const lines: BoardLine[] = [];
  for (let row = 0; row < rows; row++) {
    const first = row * columns;
    const inRow = Math.min(columns, n - first);
    if (inRow <= 0) break;
    const offset = ((columns - inRow) * cellW) / 2;
    const y = row * cellH;
    for (let column = 0; column < inRow; column++) {
      const x = offset + column * cellW;
      const boxH = Math.max(0, cellH - pad * 2 - label);
      cells.push({ index: first + column, row, column, x, y, w: cellW, h: cellH,
        box: { x: x + pad, y: y + pad, w: Math.max(0, cellW - pad * 2), h: boxH },
        name: named ? { x: x + nameInset, y: y + cellH - pad - label, w: Math.max(0, cellW - nameInset * 2), h: label } : null });
      // The hairlines stop short of the board's outer edge: a grid drawn in the air, not a table.
      const top = row === 0 ? pad : 0, bottom = row === rows - 1 ? pad : 0;
      if (column > 0) lines.push({ x: x - line / 2, y: y + top, w: line, h: cellH - top - bottom });
    }
    if (row > 0) lines.push({ x: pad, y: y - line / 2, w: Math.max(0, w - pad * 2), h: line });
  }
  return { columns, rows, cellW, cellH, names: named, pad, cells, lines };
}

/**
 * A garment's drawn size in a box `bw` × `bh`: as large as fits whole (contain), but no larger than makes its opaque
 * pixels cover `k` of the box: scale = min(contain, √(k · box area / (fill · w · h))). `aspect` is the picture's width ÷
 * height, `fill` the opaque share of the picture (cutoutMeta), so a thin heel and a full coat read with equal weight.
 */
export function garmentFit(aspect: number | null | undefined, fill: number | null | undefined, bw: number, bh: number, k = BOARD_WEIGHT) {
  const a = typeof aspect === 'number' && aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  const f = typeof fill === 'number' && fill > 0.02 && fill <= 1 ? fill : ASSUMED_FILL;
  if (bw <= 0 || bh <= 0) return { w: 0, h: 0 };
  // In units of a picture 1 tall: w = a, h = 1, its area a.
  const contain = Math.min(bw / a, bh);
  const weighted = Math.sqrt((k * bw * bh) / (f * a));
  const s = Math.min(contain, weighted);
  return { w: a * s, h: s };
}

/** A garment's rect centred in its box (drawn with explicit width and height, resizeMode contain). */
export function garmentRect(box: BoardRect, aspect: number | null | undefined, fill: number | null | undefined, k = BOARD_WEIGHT): BoardRect {
  const size = garmentFit(aspect, fill, box.w, box.h, k);
  return { x: box.x + (box.w - size.w) / 2, y: box.y + (box.h - size.h) / 2, w: size.w, h: size.h };
}

/** A photograph with its own ground (not a cut-out) as a small print in its cell: at most 72 % of the box, whole. */
export function printRect(box: BoardRect, aspect: number | null | undefined): BoardRect {
  const a = typeof aspect === 'number' && aspect > 0 && Number.isFinite(aspect) ? aspect : 0.8;
  const bw = box.w * 0.72, bh = box.h * 0.8;
  const w = Math.min(bw, bh * a), h = w / a;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** What a piece's picture says about its shape: the server's measure (cutoutMeta) when known, else the picture's own. */
export function pieceShape(meta: { w?: number; h?: number; fill?: number } | null | undefined, measuredAspect: number | null | undefined) {
  if (meta && typeof meta.w === 'number' && typeof meta.h === 'number' && meta.w > 0 && meta.h > 0) {
    return { aspect: meta.w / meta.h, fill: typeof meta.fill === 'number' && meta.fill > 0 ? meta.fill : ASSUMED_FILL, known: true };
  }
  return { aspect: typeof measuredAspect === 'number' && measuredAspect > 0 ? measuredAspect : null, fill: ASSUMED_FILL, known: typeof measuredAspect === 'number' && measuredAspect > 0 };
}

// --- The line-up of boards in «Идеи» -------------------------------------------------------------------------------

/**
 * The stage of the line-up `width` × `height` (it runs edge to edge): the board in the screen's 20 pt gutters, filling the
 * stage's height; the next board waits one stage width away (only a swipe brings it in, nothing peeks at the edges).
 */
export function lineupGeometry(width: number, height: number) {
  const gutter = 20;
  // A breath under what is above the stage (the look of the day's window), a little more than under the board.
  const top = Math.round(Math.max(4, Math.min(12, height * 0.03)));
  const boardWidth = Math.max(0, width - gutter * 2);
  const boardHeight = Math.max(0, height - top - 2);
  return { width, height, gutter, boardLeft: gutter, boardTop: top, boardWidth, boardHeight, pitch: Math.max(1, Math.round(width)) };
}

/**
 * How one exit moves with the line-up's position (all on the native side): it slides one stage width a place, dimming
 * as it leaves the light. Reduced motion: nothing slides, the exits cross-fade in place.
 */
export function lineupKeyframes(at: number, pitch: number, dim: number, reduced: boolean) {
  if (reduced) {
    const e = 0.001;
    const steps = [at - 1.5, at - 0.5 - e, at - 0.5 + e, at + 0.5 - e, at + 0.5 + e, at + 1.5];
    return {
      translateX: { inputRange: steps, outputRange: [pitch, pitch, 0, 0, -pitch, -pitch] },
      opacity: { inputRange: [at - 1, at - 0.5, at, at + 0.5, at + 1], outputRange: [0, 0, 1, 0, 0] }
    };
  }
  return {
    translateX: { inputRange: [at - 2, at - 1, at, at + 1, at + 2], outputRange: [2 * pitch, pitch, 0, -pitch, -2 * pitch] },
    opacity: { inputRange: [at - 2, at - 1, at, at + 1, at + 2], outputRange: [0, dim, 1, dim, 0] }
  };
}

/** A release faster than this (px/ms) is a flick: it moves on whatever the distance. */
export const LINEUP_FLICK = 0.2;
/** A slow drag this far towards the next exit is enough to bring it in. */
export const LINEUP_COMMIT = 0.3;

/**
 * Where the line-up lands when the finger lifts: always on an exit, never between two. A flick goes on to the next exit
 * in its direction (from wherever the stage is), a slow drag past LINEUP_COMMIT of the way brings the next one in, a
 * shorter one goes back. `velocityX` is the finger's (px/ms, left is negative: the line-up then moves on).
 */
export function lineupSnap({ position, origin, velocityX, max }: { position: number; origin: number; velocityX: number; max: number }) {
  const clamp = (n: number) => Math.max(0, Math.min(max, n));
  if (Math.abs(velocityX) >= LINEUP_FLICK) {
    const direction = velocityX < 0 ? 1 : -1;
    const next = direction > 0 ? Math.floor(position + 1e-6) + 1 : Math.ceil(position - 1e-6) - 1;
    return clamp(next);
  }
  const base = Math.floor(position), share = position - base;
  if (position >= origin) return clamp(share >= LINEUP_COMMIT ? base + 1 : base);
  return clamp(share <= 1 - LINEUP_COMMIT ? base : base + 1);
}
