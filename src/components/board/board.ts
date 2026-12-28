// An outfit as a board: every garment on its own tile, all the tiles equal, each garment whole on its tile with the same
// visual weight as the others, its name under it. Nothing overlaps, nothing is turned, nothing is «worn». No React Native here (tests/lineup-board.cjs).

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
/** …and in a narrow cell (three to a row), where «Кожаная куртка» needs a second line. */
export const NAME_HEIGHT_TWO = 34;
export const NAME_TWO_LINES_BELOW = 136;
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
export type BoardGrid = { columns: number; rows: number; cellW: number; cellH: number; names: boolean; pad: number; cells: BoardCell[] };

/**
 * The grid of a board `width` × `height` for `count` pieces: equal cells `gap` apart filling the whole box (nothing ever
 * scrolls inside it), a short last row centred. Each cell keeps a padded box for its garment and, with `names`, a line
 * under it for the name (when the cell is big enough to spare it).
 */
export function boardGrid(count: number, width: number, height: number, { names = false, gap = 8 }: { names?: boolean; gap?: number } = {}): BoardGrid {
  const n = Math.max(0, Math.min(BOARD_MAX, Math.floor(count)));
  const columns = boardColumns(n);
  const rows = Math.max(1, Math.ceil(n / columns));
  const cellW = Math.max(0, (width - gap * (columns - 1)) / columns), cellH = Math.max(0, (height - gap * (rows - 1)) / rows);
  const named = names && cellW >= NAMES_MIN_CELL && cellH >= NAMES_MIN_CELL + NAME_HEIGHT;
  const pad = Math.round(Math.max(2, Math.min(14, Math.min(cellW, cellH) * 0.07)));
  const label = named ? (cellW < NAME_TWO_LINES_BELOW ? NAME_HEIGHT_TWO : NAME_HEIGHT) : 0;
  // The name keeps clear of the tile's round corners.
  const nameInset = Math.min(pad, 10);
  const cells: BoardCell[] = [];
  for (let index = 0; index < n; index++) {
    const row = Math.floor(index / columns), column = index % columns;
    const inRow = Math.min(columns, n - row * columns);
    const x = ((columns - inRow) * (cellW + gap)) / 2 + column * (cellW + gap);
    const y = row * (cellH + gap);
    cells.push({ index, row, column, x, y, w: cellW, h: cellH,
      box: { x: x + pad, y: y + pad, w: Math.max(0, cellW - pad * 2), h: Math.max(0, cellH - pad * 2 - label) },
      name: named ? { x: x + nameInset, y: y + cellH - pad - label + 4, w: Math.max(0, cellW - nameInset * 2), h: label } : null });
  }
  return { columns, rows, cellW, cellH, names: named, pad, cells };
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
