import type { WardrobeItem } from '../../data/mock';
import { isLegwear } from '../../domain/legwear';

/** Where a piece of a look stands on the stage: its cell in px from the stage's top-left. */
export type PlacedPiece = { id: string; x: number; y: number; w: number; h: number; rotate: string };

/** Width ÷ height of each piece's picture, by item id (a cut-out is cropped to the garment by the server). */
export type Aspects = Record<string, number | undefined>;

const ONE_PIECES = new Set(['Платье', 'Сарафан', 'Комбинезон']);
const isOnePiece = (item: WardrobeItem) => ONE_PIECES.has(item.category);

// Where a piece is worn, top to bottom: the order of the flat lay.
const rank = (item: WardrobeItem) =>
  item.section === 'Верхняя одежда' ? 0 : isOnePiece(item) ? 1 : item.section === 'Верх' ? 2 : item.section === 'Низ' ? 3
    : item.section === 'Обувь' ? 4 : item.section === 'Сумки' ? 5 : 6;
/** A photo with its own ground is shown as a card of this shape. */
export const CARD_ASPECT = 0.8;

// The strict grid: the same cell for every piece, nothing tilted, nothing over another.
const GRID_PAD = 14;
const GRID_GUTTER = 10;
const GRID_LOW_STAGE = 200;   // one row, or two pieces: a taller stage would stand half empty
const GRID_TALL_STAGE = 290;  // two rows of pieces large enough to tell apart
const GRID_MAX_WIDE = 1.15;   // a cell is about square or a little tall: a garment contain-fits it well
const GRID_MAX_TALL = 1.25;
const GRID_MAX_SHARE = 0.62;  // of the stage's width: a lone piece stands in the middle, not filling it

// The column counts allowed for a number of pieces; the one giving the largest cell on the stage wins.
const gridColumns = (n: number) => n <= 2 ? [n] : n === 3 ? [3, 2] : n === 4 ? [2] : n <= 6 ? [3, 2] : n <= 8 ? [4, 3] : [Math.ceil(Math.sqrt(n)), Math.ceil(Math.sqrt(n)) + 1];

const gridShown = (items: WardrobeItem[]) => items.filter(item => !isLegwear(item));

/** How many pieces of these the grid shows: tights are worn under and not shown. */
export const gridCount = (items: WardrobeItem[]) => gridShown(items).length;

/** The stage for a grid of up to `count` pieces. It depends only on the count, never on the pictures. */
export const gridStageHeight = (count: number) => (count >= 4 ? GRID_TALL_STAGE : GRID_LOW_STAGE);

/**
 * Lays a look out as a strict grid: identical cells on shared rows and columns, zero rotation, even gutters, in the
 * order worn, with the last incomplete row centred. The box of each piece is its cell, to be contain-fitted. It takes
 * no aspects on purpose: a picture's size arriving late cannot move anything. `sideInset` keeps every cell that far
 * from the sides, for controls standing there.
 */
export function gridLook(items: WardrobeItem[], width: number, height: number, { sideInset = 0 }: { sideInset?: number } = {}): PlacedPiece[] {
  const shown = gridShown(items);
  if (!shown.length || width <= 0 || height <= 0) return [];
  const ordered = shown.map((item, order) => ({ item, order, r: rank(item) })).sort((a, b) => a.r - b.r || a.order - b.order);
  const n = ordered.length;

  let best: { cols: number; rows: number; w: number; h: number } | undefined;
  for (const cols of gridColumns(n)) {
    const rows = Math.ceil(n / cols);
    const roomW = (width - 2 * Math.max(GRID_PAD, sideInset) - GRID_GUTTER * (cols - 1)) / cols;
    const roomH = (height - 2 * GRID_PAD - GRID_GUTTER * (rows - 1)) / rows;
    const w = Math.floor(Math.min(roomW, width * GRID_MAX_SHARE, roomH * GRID_MAX_WIDE));
    const h = Math.floor(Math.min(roomH, w * GRID_MAX_TALL));
    // A garment contain-fits by the cell's shorter side, so that is what "largest" means here.
    const side = Math.min(w, h), bestSide = best ? Math.min(best.w, best.h) : -Infinity;
    if (!best || side > bestSide || (side === bestSide && w * h > best.w * best.h)) best = { cols, rows, w, h };
  }
  const { cols, rows, w, h } = best!;
  if (w < 1 || h < 1) return [];

  const top = Math.round((height - (rows * h + GRID_GUTTER * (rows - 1))) / 2);
  return ordered.map(({ item }, i) => {
    const row = Math.floor(i / cols), col = i % cols;
    const inRow = Math.min(cols, n - row * cols);
    const left = Math.round((width - (inRow * w + GRID_GUTTER * (inRow - 1))) / 2);
    return { id: item.id, x: left + col * (w + GRID_GUTTER), y: top + row * (h + GRID_GUTTER), w, h, rotate: '0deg' };
  });
}

// --- The collage: a look as cut-outs laid on its paper ------------------------------------------------------------
// «Обложка» lays a look out like a stylist's flat lay: the clothes overlap a little, top or dress the largest, shoes and
// bag smaller and on the floor in front. Like the grid it takes no picture sizes: each kind of piece has a box of its
// usual shape (a cut-out is cropped to the garment), so a picture arriving late moves nothing.

/** What a piece is in the collage: it decides its box, its place and what stands in front of what. */
export type CollageKind = 'outer' | 'layer' | 'top' | 'dress' | 'long' | 'short' | 'shoes' | 'boots' | 'bag' | 'clutch' | 'extra';

/** A piece of the collage: its box in px from the stage's top-left, listed back to front. */
export type CollagePiece = { id: string; x: number; y: number; w: number; h: number; kind: CollageKind };

// Each kind's box in units of a top's height: its height and its usual width ÷ height. The top or the dress is the
// largest piece: trousers are drawn a little shorter than life, an outer layer no larger than the top.
const KIND_BOX: Record<CollageKind, { h: number; a: number }> = {
  outer: { h: 1, a: 0.8 },
  layer: { h: 0.96, a: 0.82 },
  top: { h: 1, a: 0.82 },
  dress: { h: 1.66, a: 0.5 },
  long: { h: 1.38, a: 0.4 },
  short: { h: 0.82, a: 0.86 },
  shoes: { h: 0.4, a: 1.55 },
  boots: { h: 0.56, a: 0.95 },
  bag: { h: 0.58, a: 0.9 },
  clutch: { h: 0.34, a: 1.7 },
  extra: { h: 0.4, a: 1.1 }
};
const SHORT_BOTTOMS = new Set(['Юбка', 'Мини-юбка', 'Миди-юбка', 'Шорты']);
const BOOTS = new Set(['Ботинки', 'Сапоги']);
const CLOTHES: CollageKind[] = ['outer', 'layer', 'top', 'dress', 'long', 'short'];
// How far a garment reaches over the one beside it, of the narrower one's width.
const OVERLAP = 0.3;
// How the pieces stand back to front: the clothes behind the top or dress, shoes and bag in front of them.
const DEPTH: Record<CollageKind, number> = { outer: 0, layer: 1, long: 2, short: 2, top: 3, dress: 3, bag: 4, clutch: 4, shoes: 5, boots: 5, extra: 6 };

const kindOf = (item: WardrobeItem): CollageKind =>
  item.section === 'Верхняя одежда' ? 'outer'
    : isOnePiece(item) || item.section === 'Платья' ? 'dress'
    : item.section === 'Верх' ? 'top'
    : item.section === 'Низ' ? (SHORT_BOTTOMS.has(item.category) ? 'short' : 'long')
    : item.section === 'Обувь' ? (BOOTS.has(item.category) ? 'boots' : 'shoes')
    : item.section === 'Сумки' ? (item.category === 'Клатч' ? 'clutch' : 'bag')
    : 'extra';

type Box = { id: string; kind: CollageKind; x: number; y: number; w: number; h: number };
const boxOf = (id: string, kind: CollageKind): Box => ({ id, kind, x: 0, y: 0, h: KIND_BOX[kind].h, w: KIND_BOX[kind].h * KIND_BOX[kind].a });

// Which pieces a crowded look keeps: the clothes first, then the shoes, the bag, anything else.
const keepRank = (kind: CollageKind) => CLOTHES.includes(kind) ? 0 : kind === 'shoes' || kind === 'boots' ? 1 : kind === 'bag' || kind === 'clutch' ? 2 : 3;

/** The pieces of a look the collage shows, in its order: tights are worn under and not shown, nor more than six. */
export const collageShown = (items: WardrobeItem[]) => items.filter(item => !isLegwear(item))
  .map((item, order) => ({ item, order, rank: keepRank(kindOf(item)) }))
  .sort((a, b) => a.rank - b.rank || a.order - b.order).slice(0, 6)
  .sort((a, b) => a.order - b.order).map(({ item }) => item);

/**
 * Lays a look out as a collage on its paper. The clothes stand in a row from left to right, outer layer, top or dress,
 * bottom, each reaching a little over the one before it; the bottom starts lower, as it is worn. The shoes stand on the
 * floor in front, under the first garment when there is room, else at the foot of the last; the bag beside the last;
 * anything else at the top corner. The whole is scaled to fit the stage with `pad` around it and centred. Boxes are to
 * be contain-fitted; listed back to front. Nothing is tilted.
 */
export function collageLook(items: WardrobeItem[], width: number, height: number, { pad = 12 }: { pad?: number } = {}): CollagePiece[] {
  const shown = collageShown(items);
  if (!shown.length || width <= 0 || height <= 0) return [];
  const pieces = shown.map(item => ({ item, kind: kindOf(item) }));
  // A second top is worn over the first: a layer, to its left.
  let tops = 0;
  for (const piece of pieces) if (piece.kind === 'top' && tops++ > 0) piece.kind = 'layer';
  // The lead is the largest garment: the dress, else the top; a look of other things is led by its largest kind.
  const LEADS: CollageKind[] = ['dress', 'top', 'outer', 'layer', 'long', 'short', 'bag', 'boots', 'shoes', 'clutch', 'extra'];
  const leadIndex = Math.max(0, LEADS.map(kind => pieces.findIndex(piece => piece.kind === kind)).find(at => at >= 0) ?? 0);
  const lead = pieces[leadIndex];
  const isChain = (kind: CollageKind) => CLOTHES.includes(kind);
  const isBottom = (kind: CollageKind) => kind === 'long' || kind === 'short';
  // Left to right: the outer layer, the layer worn over the top, the lead, the bottom.
  const place = (kind: CollageKind) => (kind === 'outer' ? 0 : kind === 'layer' ? 1 : isBottom(kind) ? 3 : 2);
  const chainPieces = pieces.filter((piece, at) => at === leadIndex || isChain(piece.kind))
    .sort((a, b) => (a === lead ? 2 : place(a.kind)) - (b === lead ? 2 : place(b.kind)));
  const smalls = pieces.filter(piece => !chainPieces.includes(piece));

  // The row of clothes.
  const chain: Box[] = [];
  const layered = chainPieces.some(piece => piece.kind === 'outer' || piece.kind === 'layer');
  for (const piece of chainPieces) {
    const box = boxOf(piece.item.id, piece.kind);
    const before = chain[chain.length - 1];
    box.x = before ? before.x + before.w - OVERLAP * Math.min(before.w, box.w) : 0;
    // A layered lead sits a little lower than its layers; a bottom starts lower than the top it is worn with, a skirt
    // lower than trousers (it begins at the hem).
    const leadBox = chain.find(other => other.id === lead.item.id);
    if (piece === lead) box.y = layered ? (lead.kind === 'top' ? 0.08 : 0.04) : 0;
    else if (piece.kind === 'layer') box.y = 0.04;
    else if (isBottom(piece.kind) && leadBox && ['top', 'layer', 'outer'].includes(leadBox.kind)) box.y = leadBox.y + (piece.kind === 'long' ? 0.24 : 0.56);
    chain.push(box);
  }
  const first = chain[0], last = chain[chain.length - 1];
  const floor = Math.max(...chain.map(box => box.y + box.h));
  const top = Math.min(...chain.map(box => box.y));

  // Shoes on the floor: under the first garment when it leaves room there, else at the foot of the last.
  const out: Box[] = [...chain];
  let shoesLeft = false;
  let shoes: Box | undefined;
  const shoePiece = smalls.find(piece => piece.kind === 'shoes' || piece.kind === 'boots');
  if (shoePiece) {
    shoes = boxOf(shoePiece.item.id, shoePiece.kind);
    shoesLeft = chain.length > 1 && floor - (first.y + first.h) >= shoes.h * 0.7;
    shoes.y = floor - shoes.h;
    shoes.x = shoesLeft ? first.x + (first.w - shoes.w) * 0.3 : last.x + last.w - shoes.w * 0.3;
    out.push(shoes);
  }
  // The bag beside the last garment: low when the shoes are under the first, above the shoes when they are here.
  const bagPiece = smalls.find(piece => piece.kind === 'bag' || piece.kind === 'clutch');
  if (bagPiece) {
    const bag = boxOf(bagPiece.item.id, bagPiece.kind);
    bag.x = last.x + last.w - bag.w * 0.25;
    bag.y = shoes && !shoesLeft ? shoes.y - bag.h + 0.06 : floor - bag.h - 0.1;
    out.push(bag);
  }
  const rest = smalls.filter(piece => piece !== shoePiece && piece !== bagPiece);
  // A second pair or bag stands on the floor too, before the first garment.
  let floorLeft = Math.min(first.x, shoes && shoesLeft ? shoes.x : first.x);
  for (const piece of rest.filter(other => other.kind !== 'extra')) {
    const box = boxOf(piece.item.id, piece.kind);
    box.x = floorLeft - box.w * 0.7;
    box.y = floor - box.h;
    floorLeft = box.x;
    out.push(box);
  }
  // Anything else at the top corners: the right one first, then the left, then down the right edge.
  rest.filter(other => other.kind === 'extra').forEach((piece, n) => {
    const box = boxOf(piece.item.id, piece.kind);
    const right = n % 2 === 0;
    box.x = right ? last.x + last.w - box.w * 0.5 : first.x - box.w * 0.5;
    box.y = top - 0.02 + Math.floor(n / 2) * (box.h + 0.06);
    out.push(box);
  });

  // Scaled to fit with `pad` around, centred; a lone piece does not fill the stage.
  const left = Math.min(...out.map(box => box.x)), right = Math.max(...out.map(box => box.x + box.w));
  const upper = Math.min(...out.map(box => box.y)), lower = Math.max(...out.map(box => box.y + box.h));
  const roomW = Math.max(1, width - 2 * pad), roomH = Math.max(1, height - 2 * pad);
  let k = Math.min(roomW / (right - left), roomH / (lower - upper));
  if (out.length === 1) k = Math.min(k, (width * 0.62) / out[0].w, (height * 0.86) / out[0].h);
  const offsetX = (width - (right - left) * k) / 2 - left * k;
  const offsetY = (height - (lower - upper) * k) / 2 - upper * k;
  const round = (n: number) => Math.round(n * 10) / 10;
  return out
    .map((box, order) => ({ box, order }))
    .sort((a, b) => DEPTH[a.box.kind] - DEPTH[b.box.kind] || (a.box.id === lead.item.id ? 1 : 0) - (b.box.id === lead.item.id ? 1 : 0) || a.order - b.order)
    .map(({ box }) => ({ id: box.id, kind: box.kind, x: round(offsetX + box.x * k), y: round(offsetY + box.y * k), w: round(box.w * k), h: round(box.h * k) }));
}
