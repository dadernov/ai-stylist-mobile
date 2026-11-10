// «Подиум», Идеи = today's line-up: an outfit composed as a standing figure, and the line-up's own maths.
// No React Native here (tests/lineup-figure.cjs runs it in node).
//
// The figure is built in body units: the shoulders at y = 0, the floor at y = 1, the body's axis at x = 0. Each garment
// goes where it is worn: a top or a dress from the shoulders, the bottom from the waist (overlapping the top's hem), the
// shoes on the floor, the bag beside the body at hand height, a hat where the head would be, a scarf at the neck, a belt
// at the waist. Every box keeps its picture's own shape (width ÷ height), so a contain-fitted image fills it exactly.
// A garment photographed with its own ground (not a cut-out) never goes inside the figure: it stands beside it on the
// floor as a small white-framed print. The whole is then scaled into its box with the floor on the box's bottom edge
// and the body's axis in the middle.

/** What a piece is in the figure: where it is worn, and so where it goes and what stands in front of what. */
export type FigureRole =
  | 'outer' | 'layer' | 'top' | 'dress' | 'jumpsuit' | 'long' | 'short'
  | 'shoes' | 'boots' | 'bag' | 'clutch' | 'backpack'
  | 'hat' | 'glasses' | 'ears' | 'scarf' | 'neck' | 'belt' | 'gloves' | 'wrist' | 'extra' | 'print';

/** A piece as the figure needs it: its role, its picture's shape (unknown until measured) and whether it is a cut-out. */
export type FigurePiece = { id: string; role: FigureRole; aspect?: number | null; cutout: boolean; picture: boolean };

/** A piece placed in the box: px from the box's top-left, listed back to front. `print`: a framed photograph. */
export type FigureBox = { id: string; role: FigureRole; x: number; y: number; w: number; h: number; print: boolean };

export type FigureLayout = {
  boxes: FigureBox[];
  /** The body's axis (px from the left) and the floor line (the box's bottom). */
  axis: number;
  floor: number;
  /** One body unit in px: the shoulders-to-floor height of the figure. */
  scale: number;
  /** What stands on the floor (shoes, prints, else the figure's lowest garments): where the contact shadows go. */
  feet: Array<{ x: number; w: number }>;
  /** The figure's own width on the floor line, for the pool of light under it. */
  base: { x: number; w: number };
};

// --- Roles -----------------------------------------------------------------------------------------------------------

type Itemish = { id: string; section?: string; category?: string; imageUri?: string };

const ONE_PIECE = new Set(['Платье', 'Сарафан']);
const LAYERS = /кардиган|жилет|жакет|пиджак|болеро|накидк/i;

/** The role of one piece of a look (the second top of a look is its layer: see figurePieces). */
export function figureRole(item: Itemish): FigureRole | null {
  const category = item.category || '';
  const lower = category.toLocaleLowerCase('ru');
  if (category === 'Колготки') return null;
  if (item.section === 'Верхняя одежда') return 'outer';
  if (category === 'Комбинезон') return 'jumpsuit';
  if (ONE_PIECE.has(category) || item.section === 'Платья') return 'dress';
  if (item.section === 'Верх') return 'top';
  if (item.section === 'Низ') return /юбк|шорт/.test(lower) ? 'short' : 'long';
  if (item.section === 'Обувь') return /ботин|сапог|ботфорт|челси|угг/.test(lower) ? 'boots' : 'shoes';
  if (item.section === 'Сумки') return /клатч/.test(lower) ? 'clutch' : /рюкзак/.test(lower) ? 'backpack' : 'bag';
  if (/шапк|кепк|шляп|панам|берет|бейсбол|капор/.test(lower)) return 'hat';
  if (/очки/.test(lower)) return 'glasses';
  if (/серьг|клипс/.test(lower)) return 'ears';
  if (/шарф|платок|палантин|снуд/.test(lower)) return 'scarf';
  if (/колье|ожерел|бусы|цепоч|кулон|подвес|чокер/.test(lower)) return 'neck';
  if (/ремен|пояс/.test(lower)) return 'belt';
  if (/перчат|варежк|митен/.test(lower)) return 'gloves';
  if (/часы|браслет/.test(lower)) return 'wrist';
  return 'extra';
}

/** The usual shape of each role's picture, until the real one is measured. */
export const ROLE_ASPECT: Record<FigureRole, number> = {
  outer: 0.78, layer: 0.8, top: 0.86, dress: 0.48, jumpsuit: 0.42, long: 0.42, short: 0.86,
  shoes: 1.5, boots: 0.9, bag: 0.95, clutch: 1.7, backpack: 0.8,
  hat: 1.4, glasses: 2.6, ears: 0.6, scarf: 0.5, neck: 0.9, belt: 4, gloves: 0.9, wrist: 1.2, extra: 1, print: 0.8
};

// Which pieces a crowded look keeps (six at most): the clothes, then the shoes, the bag, the rest.
const KEEP: Partial<Record<FigureRole, number>> = { outer: 0, layer: 0, top: 0, dress: 0, jumpsuit: 0, long: 0, short: 0, shoes: 1, boots: 1, bag: 2, clutch: 2, backpack: 2 };
export const FIGURE_MAX = 6;

/**
 * The pieces of a look as the figure shows them, in the look's order: tights are worn under (not shown), six at most.
 * A photograph with its own ground, or a piece with no picture, is a print beside the figure.
 */
export function figurePieces<T extends Itemish>(items: T[], aspects: Record<string, number | null | undefined> = {}, isCutout: (uri?: string) => boolean = () => true): FigurePiece[] {
  const placed = items.map((item, order) => ({ item, order, role: figureRole(item) }))
    .filter((entry): entry is { item: T; order: number; role: FigureRole } => entry.role !== null);
  const kept = [...placed].sort((a, b) => (KEEP[a.role] ?? 3) - (KEEP[b.role] ?? 3) || a.order - b.order).slice(0, FIGURE_MAX)
    .sort((a, b) => a.order - b.order);
  // Two tops: the one worn over the other (a cardigan, a waistcoat) is the layer; else the second one.
  const tops = kept.filter(entry => entry.role === 'top');
  if (tops.length > 1) {
    const over = tops.find(entry => LAYERS.test(entry.item.category || '')) ?? tops[1];
    over.role = 'layer';
  }
  return kept.map(({ item, role }) => {
    const picture = Boolean(item.imageUri);
    const cutout = picture && isCutout(item.imageUri);
    return { id: item.id, role: cutout ? role : 'print', aspect: aspects[item.id], cutout, picture };
  });
}

// --- The body -------------------------------------------------------------------------------------------------------

/** Heights on the body, shoulders 0 to floor 1. */
export const BODY = { neck: -0.02, waist: 0.28, hand: 0.4, ankle: 0.95, floor: 1, headTop: -0.24 } as const;

// Back to front.
const DEPTH: Record<FigureRole, number> = {
  outer: 0, layer: 1, long: 2, short: 2, jumpsuit: 3, dress: 3, top: 4, belt: 5, scarf: 6, neck: 6,
  bag: 7, clutch: 7, backpack: 7, gloves: 7, wrist: 7, extra: 7, shoes: 8, boots: 8, hat: 9, glasses: 9, ears: 9, print: 10
};

type Unit = { id: string; role: FigureRole; x: number; y: number; w: number; h: number; print: boolean; order: number };

const clampShape = (aspect: number | null | undefined, role: FigureRole) => {
  const a = typeof aspect === 'number' && Number.isFinite(aspect) && aspect > 0 ? aspect : ROLE_ASPECT[role];
  return Math.min(6, Math.max(0.15, a));
};

/** A box of this shape: as tall as `h`, then shrunk (keeping its shape) to at most `maxW` wide and `maxH` tall. */
function sized(a: number, h: number, maxW: number, maxH = Infinity) {
  let w = h * a;
  const k = Math.min(1, maxW / w, maxH / h);
  w *= k; h *= k;
  return { w, h };
}

/** A box of this shape as wide as `w` (the body's width at the shoulders or hips), its height within [minH, maxH]. */
function byWidth(a: number, w: number, minH: number, maxH: number, maxW = Infinity) {
  let h = Math.min(maxH, Math.max(minH, w / a));
  return sized(a, h, maxW);
}

/**
 * The figure for these pieces in a box `width` × `height`: the floor on the box's bottom edge, the body's axis in the
 * middle, everything inside the box, each box its picture's shape. `pad` keeps that much free at the top and sides.
 */
export function figureLayout(pieces: FigurePiece[], width: number, height: number, { pad = 0 }: { pad?: number } = {}): FigureLayout {
  const empty: FigureLayout = { boxes: [], axis: width / 2, floor: height, scale: 0, feet: [], base: { x: width / 2, w: 0 } };
  if (!pieces.length || width <= 0 || height <= 0) return empty;
  const units: Unit[] = [];
  const add = (piece: FigurePiece, order: number, box: { x: number; y: number; w: number; h: number }) =>
    units.push({ id: piece.id, role: piece.role, print: piece.role === 'print', order, ...box });
  const of = (role: FigureRole) => pieces.map((piece, order) => ({ piece, order })).filter(entry => entry.piece.role === role);

  // The torso: the outer layer behind, a layer, the top in front; or a dress / a jumpsuit.
  for (const { piece, order } of of('outer')) {
    const { w, h } = byWidth(clampShape(piece.aspect, 'outer'), 0.42, 0.36, 0.86, 0.62);
    add(piece, order, { x: -w / 2, y: -0.03, w, h });
  }
  for (const { piece, order } of of('layer')) {
    const { w, h } = byWidth(clampShape(piece.aspect, 'layer'), 0.4, 0.32, 0.6, 0.56);
    add(piece, order, { x: -w / 2, y: -0.02, w, h });
  }
  for (const { piece, order } of of('dress')) {
    const { w, h } = byWidth(clampShape(piece.aspect, 'dress'), 0.42, 0.42, 0.84, 0.6);
    add(piece, order, { x: -w / 2, y: -0.01, w, h });
  }
  for (const { piece, order } of of('jumpsuit')) {
    const { w, h } = sized(clampShape(piece.aspect, 'jumpsuit'), BODY.ankle + 0.01, 0.52);
    add(piece, order, { x: -w / 2, y: -0.01, w, h });
  }
  for (const { piece, order } of of('top')) {
    const { w, h } = byWidth(clampShape(piece.aspect, 'top'), 0.38, 0.28, 0.46, 0.56);
    add(piece, order, { x: -w / 2, y: -0.01, w, h });
  }
  // The bottom hangs from the waist, a little under the hem of the top worn over it, so the two overlap there.
  const over = units.filter(unit => unit.role === 'top' || unit.role === 'layer');
  const hem = over.length ? Math.max(...over.map(unit => unit.y + unit.h)) : null;
  const waist = hem === null ? BODY.waist : Math.min(BODY.waist, hem - 0.07);
  for (const { piece, order } of of('long')) {
    // Trousers reach the ankle: their length is the body's, their width the picture's.
    const { w, h } = sized(clampShape(piece.aspect, 'long'), BODY.ankle - waist, 0.44);
    add(piece, order, { x: -w / 2, y: waist, w, h });
  }
  for (const { piece, order } of of('short')) {
    // A skirt or shorts are as wide as the hips: their length is the picture's.
    const { w, h } = byWidth(clampShape(piece.aspect, 'short'), 0.38, 0.2, 0.66, 0.5);
    add(piece, order, { x: -w / 2, y: waist, w, h });
  }
  const torso = units.slice();
  const half = torso.length ? Math.max(...torso.map(unit => Math.max(-unit.x, unit.x + unit.w))) : 0.18;
  // The body itself is narrower than its widest garment (sleeves, a coat's flare): what is held stands at its side.
  const side = Math.max(0.16, Math.min(half, 0.26));

  // Small things, where they are worn. The right side at hand height is the bag's, the left one the gloves'.
  let rightAtHand = side, leftAtHand = -side;
  for (const { piece, order } of pieces.map((piece, order) => ({ piece, order }))) {
    const a = clampShape(piece.aspect, piece.role);
    if (piece.role === 'bag' || piece.role === 'clutch' || piece.role === 'backpack') {
      const tall = piece.role === 'clutch' ? 0.1 : piece.role === 'backpack' ? 0.26 : 0.2;
      const { w, h } = sized(a, tall, 0.3);
      const first = rightAtHand === side;
      // The first bag in the right hand, a second in the left.
      const x = first ? rightAtHand - w * 0.2 : leftAtHand - w * 0.8;
      if (first) rightAtHand = x + w; else leftAtHand = x;
      add(piece, order, { x, y: piece.role === 'clutch' ? BODY.hand - 0.02 : BODY.hand - 0.06, w, h });
    } else if (piece.role === 'gloves' || piece.role === 'wrist') {
      const { w, h } = sized(a, piece.role === 'gloves' ? 0.13 : 0.06, 0.18);
      const x = leftAtHand - w * 0.8;
      leftAtHand = x;
      add(piece, order, { x, y: BODY.hand - 0.02, w, h });
    } else if (piece.role === 'hat') {
      const { w, h } = sized(a, 0.12, 0.28);
      add(piece, order, { x: -w / 2, y: -0.12 - h, w, h });
    } else if (piece.role === 'glasses') {
      const { w, h } = sized(a, 0.05, 0.18);
      add(piece, order, { x: -w / 2, y: -0.12, w, h });
    } else if (piece.role === 'ears') {
      const { w, h } = sized(a, 0.07, 0.12);
      add(piece, order, { x: -w / 2, y: -0.1, w, h });
    } else if (piece.role === 'scarf') {
      const { w, h } = byWidth(a, 0.2, 0.1, 0.4, 0.3);
      add(piece, order, { x: -w / 2, y: BODY.neck, w, h });
    } else if (piece.role === 'neck') {
      const { w, h } = byWidth(a, 0.14, 0.06, 0.2, 0.2);
      add(piece, order, { x: -w / 2, y: 0.01, w, h });
    } else if (piece.role === 'belt') {
      const { w, h } = sized(a, 0.05, 0.4);
      add(piece, order, { x: -w / 2, y: waist - h / 2 + 0.01, w, h });
    } else if (piece.role === 'extra') {
      const { w, h } = sized(a, 0.12, 0.2);
      const x = leftAtHand - w * 0.85;
      leftAtHand = x;
      add(piece, order, { x, y: 0.06, w, h });
    }
  }

  // Shoes on the floor: the first pair under the body, any other beside it.
  const lowest = units.length ? Math.max(...units.map(unit => unit.y + unit.h)) : 0.6;
  let leftOnFloor = -side, rightOnFloor = side;
  of('shoes').concat(of('boots')).sort((p, q) => p.order - q.order).forEach(({ piece, order }, n) => {
    const { w, h } = sized(clampShape(piece.aspect, piece.role), piece.role === 'boots' ? 0.16 : 0.09, 0.3);
    if (n === 0) { add(piece, order, { x: -w / 2, y: BODY.floor - h, w, h }); return; }
    const x = leftOnFloor - w - 0.03;
    leftOnFloor = x;
    add(piece, order, { x, y: BODY.floor - h, w, h });
  });
  const shod = units.some(unit => unit.role === 'shoes' || unit.role === 'boots');
  // Without shoes the floor is just under the lowest garment: nothing hangs over an empty floor.
  const floor = shod || !units.length ? BODY.floor : Math.min(BODY.floor, lowest + 0.05);

  // Photographs stand on the floor beside the figure, right then left, as small prints.
  const prints = of('print');
  if (prints.length) {
    const figure = units.length > 0;
    const left0 = figure ? Math.min(...units.map(unit => unit.x), leftOnFloor) : 0;
    const right0 = figure ? Math.max(...units.map(unit => unit.x + unit.w), rightOnFloor) : 0;
    const tall = figure ? 0.3 : prints.length === 1 ? 0.56 : prints.length === 2 ? 0.5 : prints.length === 3 ? 0.42 : 0.34;
    const boxes = prints.map(({ piece }) => sized(Math.min(1.3, Math.max(0.62, clampShape(piece.aspect, 'print'))), tall, figure ? 0.3 : 0.5));
    if (figure) {
      let right = right0 + 0.05, left = left0 - 0.05;
      prints.forEach(({ piece, order }, n) => {
        const { w, h } = boxes[n];
        if (n % 2 === 0) { add(piece, order, { x: right, y: floor - h, w, h }); right += w + 0.04; }
        else { left -= w; add(piece, order, { x: left, y: floor - h, w, h }); left -= 0.04; }
      });
    } else {
      // No figure at all: the prints are the line, side by side on the floor, centred.
      const gap = 0.06;
      const total = boxes.reduce((sum, box) => sum + box.w, 0) + gap * (boxes.length - 1);
      let x = -total / 2;
      prints.forEach(({ piece, order }, n) => { const { w, h } = boxes[n]; add(piece, order, { x, y: floor - h, w, h }); x += w + gap; });
    }
  }

  // Scaled into the box: the floor on its bottom edge, the axis in the middle, nothing out of it. The scale is the body's
  // (shoulders to floor, a hat above them), so a lone top stands at the size it has in a whole outfit, not blown up.
  const top = Math.min(...units.map(unit => unit.y));
  const reach = Math.max(...units.map(unit => Math.max(-unit.x, unit.x + unit.w)));
  const roomH = Math.max(1, height - pad), roomW = Math.max(1, width - 2 * pad);
  const k = Math.min(roomH / Math.max(0.05, BODY.floor - Math.min(top, -0.03), floor - top), roomW / Math.max(0.05, 2 * reach));
  const axis = width / 2;
  const px = (n: number) => Math.round(n * 10) / 10;
  const boxes = units
    .sort((p, q) => DEPTH[p.role] - DEPTH[q.role] || p.order - q.order)
    .map(unit => ({ id: unit.id, role: unit.role, print: unit.print,
      x: px(axis + unit.x * k), y: px(height - (floor - unit.y) * k), w: px(unit.w * k), h: px(unit.h * k) }));
  const onFloor = boxes.filter(box => box.role === 'shoes' || box.role === 'boots' || box.role === 'print');
  const standing = onFloor.length ? onFloor : boxes.filter(box => Math.abs(box.y + box.h - height) < 0.08 * k + 1);
  const garments = boxes.filter(box => box.role !== 'print');
  const baseLeft = garments.length ? Math.min(...garments.map(box => box.x)) : axis;
  const baseRight = garments.length ? Math.max(...garments.map(box => box.x + box.w)) : axis;
  return {
    boxes, axis, floor: height, scale: k,
    feet: (standing.length ? standing : boxes).map(box => ({ x: box.x, w: box.w })),
    base: { x: baseLeft, w: baseRight - baseLeft }
  };
}

// --- The line-up -----------------------------------------------------------------------------------------------------

/** The RU plural form for a count: 'one' (1, 21…), 'few' (2–4, 22–24…), 'many' (the rest). */
export function ruPlural(n: number): 'one' | 'few' | 'many' {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'one';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
  return 'many';
}

/** The headline's first line for `count` exits, as a translation key: «{count} выход», «{count} выхода», «{count} выходов». */
export const exitsKey = (count: number) => {
  const form = ruPlural(count);
  return form === 'one' ? '{count} выход' : form === 'few' ? '{count} выхода' : '{count} выходов';
};

/**
 * The stage of the line-up, `width` × `height`: the figure in the light stands on a floor line near the bottom (room under
 * it for the pool), its box `figureWidth` × `figureHeight`; the neighbours stand one `pitch` out at both edges, smaller
 * and further back (their floor `lift` higher).
 */
export function lineupGeometry(width: number, height: number) {
  const below = Math.round(Math.max(22, Math.min(40, height * 0.08)));
  const floorY = Math.max(40, height - below);
  const figureHeight = Math.max(40, floorY - Math.round(Math.max(6, height * 0.03)));
  const figureWidth = Math.floor(Math.min(width * 0.74, figureHeight * 1.05));
  return {
    width, height, floorY, below, figureWidth, figureHeight,
    figureLeft: (width - figureWidth) / 2,
    figureTop: floorY - figureHeight,
    pitch: Math.round(width * 0.53),
    lift: Math.round(Math.min(18, height * 0.045)),
    neighbourScale: 0.62
  };
}

/**
 * How one exit moves with the line-up's position (all on the native side): it slides one pitch a place, the one in the
 * light whole, a neighbour smaller, further back and dimmed (`dim`), two places out gone. Reduced motion: no slide or
 * scale, the exits cross-fade in place.
 */
export function lineupKeyframes(at: number, pitch: number, dim: number, lift: number, scale: number, reduced: boolean) {
  const inputRange = [at - 2, at - 1, at, at + 1, at + 2];
  if (reduced) {
    // Nothing slides or grows: each exit stands in its place (a neighbour still smaller, further back) until the position
    // passes half-way, fading out before it and in after.
    const e = 0.001;
    const steps = [at - 1.5, at - 0.5 - e, at - 0.5 + e, at + 0.5 - e, at + 0.5 + e, at + 1.5];
    return {
      translateX: { inputRange: steps, outputRange: [pitch, pitch, 0, 0, -pitch, -pitch] },
      opacity: { inputRange: [at - 1.5, at - 1, at - 0.5, at, at + 0.5, at + 1, at + 1.5], outputRange: [0, dim, 0, 1, 0, dim, 0] },
      translateY: { inputRange: steps, outputRange: [-lift, -lift, 0, 0, -lift, -lift] },
      scale: { inputRange: steps, outputRange: [scale, scale, 1, 1, scale, scale] }
    };
  }
  return {
    translateX: { inputRange, outputRange: [2 * pitch, pitch, 0, -pitch, -2 * pitch] },
    opacity: { inputRange, outputRange: [0, dim, 1, dim, 0] },
    translateY: { inputRange, outputRange: [-lift * 1.6, -lift, 0, -lift, -lift * 1.6] },
    scale: { inputRange, outputRange: [scale * 0.8, scale, 1, scale, scale * 0.8] }
  };
}

/** The pager under the stage: one exit number every `pitch` pt, the current one in the middle. */
export const pagerPitch = (width: number) => Math.round(Math.max(72, Math.min(100, width * 0.235)));

/** Where a tap on the stage lands: the exit in the light, or a neighbour at either edge (relative places −1, 0, +1). */
export function lineupBands(width: number, figureWidth: number, hasPrevious: boolean, hasNext: boolean) {
  const left = (width - figureWidth) / 2, right = left + figureWidth;
  const bands: Array<{ d: number; left: number; right: number }> = [];
  if (hasPrevious) bands.push({ d: -1, left: 0, right: left });
  bands.push({ d: 0, left, right });
  if (hasNext) bands.push({ d: 1, left: right, right: width });
  return bands;
}
