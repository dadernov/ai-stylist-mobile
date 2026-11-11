// «Разворот»: an outfit as a board — equal cells in the body's order, hairlines between them, every garment whole in its
// cell with equal visual weight (scale = min(contain, √(k·box/(fill·w·h)))), for 1–8 pieces at the sizes it is drawn
// (the line-up at 390 and 320 pt, the card, «Образы», the look of the day's thumbnail); the line-up's motion; the
// server's cut-out measure and the background re-tidy's choices.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const b = require('../src/components/lineup/board.ts');
const m = require('../src/domain/cutoutMeta.ts');

const it = (id, category, section) => ({ id, category, section });
const coat = it('coat', 'Пальто', 'Верхняя одежда'), cardigan = it('cardigan', 'Кардиган', 'Верх'), shirt = it('shirt', 'Рубашка', 'Верх');
const dress = it('dress', 'Платье', 'Платья'), jeans = it('jeans', 'Джинсы', 'Низ'), heels = it('heels', 'Туфли', 'Обувь');
const bag = it('bag', 'Сумка', 'Сумки'), hat = it('hat', 'Шляпа', 'Аксессуары'), belt = it('belt', 'Ремень', 'Аксессуары'), scarf = it('scarf', 'Шарф', 'Аксессуары');

// The body's order: outerwear, a layer, the top (a dress), the bottom, shoes, the bag, accessories; the look's order among equals.
assert.deepEqual(b.boardPieces([hat, heels, jeans, bag, shirt, coat]).map(p => p.id), ['coat', 'shirt', 'jeans', 'heels', 'bag', 'hat']);
assert.deepEqual(b.boardPieces([shirt, cardigan, belt, dress]).map(p => p.id), ['cardigan', 'shirt', 'dress', 'belt']);
assert.deepEqual(b.boardPieces([scarf, belt, hat, bag, heels, jeans, shirt, coat, cardigan]).map(p => p.id),
  ['coat', 'cardigan', 'shirt', 'jeans', 'heels', 'bag', 'scarf', 'belt'], 'eight at most, accessories last in the look\'s order');
assert.equal(b.boardRole(dress), 'top');
assert.equal(b.boardRole({ id: 'x', category: 'Колготки', section: 'Низ' }), 'bottom', 'everything in the look is shown');
console.log('PASS: the board reads in the body\'s order, eight pieces at most');

// Columns: two up to four pieces, three for five and six (two rows), 3 × 3 for seven and eight.
assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(n => [b.boardColumns(n), Math.ceil(n / b.boardColumns(n))]),
  [[1, 1], [2, 1], [2, 2], [2, 2], [3, 2], [3, 2], [3, 3], [3, 3]]);

// The sizes the board is drawn at: the line-up at 390 and 320 pt, the look's card, a frame of «Образы», the thumbnail.
const sizes = { 'line-up 390': [350, 420, true], 'line-up 320': [280, 196, false], card: [350, 336, true], 'card 320': [280, 260, false], grid: [151, 187, false], thumb: [46, 52, false] };
const near = (a, b2, e = 1e-6) => Math.abs(a - b2) <= e;
const overlap = (p, q) => p.x < q.x + q.w - 1e-6 && q.x < p.x + p.w - 1e-6 && p.y < q.y + q.h - 1e-6 && q.y < p.y + p.h - 1e-6;
const inside = (r, o) => r.x >= o.x - 1e-6 && r.y >= o.y - 1e-6 && r.x + r.w <= o.x + o.w + 1e-6 && r.y + r.h <= o.y + o.h + 1e-6;
// The spike's deliberately ugly home cut-outs (outfit-spike/cut/meta.json) and extremes: a scarf lying flat, a tall boot.
const ugly = [[462, 491, 0.744], [520, 685, 0.64], [329, 393, 0.604], [638, 534, 0.367], [502, 664, 0.591], [499, 459, 0.287], [900, 180, 0.5], [150, 760, 0.45]];
for (const [label, [width, height, names]] of Object.entries(sizes)) {
  for (let n = 1; n <= 8; n++) {
    const g = b.boardGrid(n, width, height, { names });
    assert.equal(g.cells.length, n, `${label} ${n}: a cell a piece`);
    assert.deepEqual(g.cells.map(cell => cell.index), [...Array(n).keys()], `${label} ${n}: cells in the pieces' order`);
    for (const cell of g.cells) {
      assert.ok(near(cell.w, g.cellW) && near(cell.h, g.cellH), `${label} ${n}: equal cells`);
      assert.ok(inside(cell, { x: 0, y: 0, w: width, h: height }), `${label} ${n}: inside the board`);
      assert.ok(inside(cell.box, cell), `${label} ${n}: the garment's box inside its cell`);
      if (cell.name) assert.ok(inside(cell.name, cell) && cell.name.y >= cell.box.y + cell.box.h - 1e-6, `${label} ${n}: the name under the garment`);
      // Every ugly shape, whole in its box, centred, never over its neighbours.
      for (const [w, h, fill] of ugly) {
        const r = b.garmentRect(cell.box, w / h, fill);
        assert.ok(inside(r, cell.box), `${label} ${n} ${w}×${h}: whole in its box`);
        assert.ok(near(r.x + r.w / 2, cell.box.x + cell.box.w / 2) && near(r.y + r.h / 2, cell.box.y + cell.box.h / 2), `${label} ${n}: centred`);
        assert.ok(near(r.w / r.h, w / h, 1e-6), `${label} ${n}: never stretched`);
      }
    }
    for (let i = 0; i < g.cells.length; i++) for (let j = i + 1; j < g.cells.length; j++) assert.ok(!overlap(g.cells[i], g.cells[j]), `${label} ${n}: nothing overlaps`);
    // The whole height is used: the rows reach the board's foot, nothing scrolls.
    assert.ok(near(g.rows * g.cellH, height) && near(g.columns * g.cellW, width), `${label} ${n}: the board filled`);
    // Hairlines: between the cells of a row and between rows, none round the outside.
    const rows = Math.ceil(n / g.columns);
    const between = g.cells.filter(cell => cell.column > 0).length + (rows - 1);
    assert.equal(g.lines.length, between, `${label} ${n}: a hairline between each two neighbours`);
    for (const line of g.lines) assert.ok((line.h > line.w ? line.x > 0 && line.x < width : line.y > 0 && line.y < height) && line.x + line.w <= width + 1e-6, `${label} ${n}: inner lines only`);
  }
}
// A short last row is centred: three pieces, the third under the middle of the two.
const three = b.boardGrid(3, 350, 420);
assert.ok(near(three.cells[2].x + three.cells[2].w / 2, 175));
// Names: at 390 under each cell; at 320, in the small frames and in the thumbnail none (the dot goes to the corner).
assert.ok(b.boardGrid(6, 350, 420, { names: true }).cells.every(cell => cell.name), 'names under six cells on a 390 pt phone');
assert.ok(b.boardGrid(6, 280, 196, { names: false }).cells.every(cell => !cell.name));
assert.ok(b.boardGrid(4, 46, 52, { names: true }).cells.every(cell => !cell.name), 'a thumbnail\'s cells are too small for names');
console.log('PASS: equal cells fill the board for 1–8 pieces at 390 and 320 pt, the card, «Образы» and the thumbnail; nothing overlaps');

// Equal visual weight: the opaque area is k of the box, unless the garment would have to grow past its box (contain).
const box = { w: 150, h: 180 };
for (const [w, h, fill] of ugly) {
  const s = b.garmentFit(w / h, fill, box.w, box.h);
  const contain = Math.min(box.w / (w / h), box.h);
  const weighted = Math.sqrt(b.BOARD_WEIGHT * box.w * box.h / (fill * (w / h)));
  assert.ok(near(s.h, Math.min(contain, weighted)), `${w}×${h}: scale = min(contain, √(k·box/(fill·w·h)))`);
  const weight = s.w * s.h * fill / (box.w * box.h);
  assert.ok(weight <= b.BOARD_WEIGHT + 1e-9, `${w}×${h}: never heavier than the others`);
  if (weighted < contain) assert.ok(near(weight, b.BOARD_WEIGHT), `${w}×${h}: as heavy as the others`);
}
// A full blazer is drawn smaller than a thin pair of sandals of the same shape: they weigh the same.
assert.ok(b.garmentFit(1, 0.75, 150, 150).w < b.garmentFit(1, 0.3, 150, 150).w);
assert.equal(b.BOARD_WEIGHT, 0.42);
// Without the server's measure: the picture's own shape and an assumed fill; with it, its trimmed shape and its fill.
assert.deepEqual(b.pieceShape(undefined, 0.75), { aspect: 0.75, fill: b.ASSUMED_FILL, known: true });
assert.deepEqual(b.pieceShape({ w: 400, h: 500, fill: 0.7 }, 0.3), { aspect: 0.8, fill: 0.7, known: true });
assert.equal(b.pieceShape(undefined, undefined).known, false);
assert.deepEqual(b.garmentFit(NaN, undefined, 0, 100), { w: 0, h: 0 });
// A photograph with its own ground: a small print, whole, inside its box.
const print = b.printRect({ x: 10, y: 10, w: 150, h: 180 }, 0.8);
assert.ok(inside(print, { x: 10, y: 10, w: 150, h: 180 }) && print.w <= 150 * 0.72 + 1e-6 && near(print.w / print.h, 0.8));
console.log('PASS: every garment weighs the same (k = 0.42), contain-fit, from cutoutMeta when known; photographs are small prints');

// The line-up: the board in the 20 pt gutters, filling the stage's height; the next board one stage width away.
for (const [w, h] of [[390, 420], [320, 196]]) {
  const g = b.lineupGeometry(w, h);
  assert.equal(g.boardLeft, 20); assert.equal(g.boardWidth, w - 40); assert.ok(g.boardTop >= 4 && g.boardTop + g.boardHeight <= h && g.boardHeight >= h - 14); assert.equal(g.pitch, w);
}
const frames = b.lineupKeyframes(2, 390, 0.3, false);
assert.deepEqual(frames.translateX.outputRange, [780, 390, 0, -390, -780]);
assert.deepEqual(frames.opacity.outputRange, [0, 0.3, 1, 0.3, 0]);
const still = b.lineupKeyframes(0, 390, 0.3, true);
assert.ok(still.opacity.outputRange.includes(1) && still.translateX.outputRange.every(x => [0, 390, -390].includes(x)), 'reduced motion: a cross-fade in place');
assert.equal(b.lineupSnap({ position: 0.2, origin: 0, velocityX: -0.5, max: 3 }), 1, 'a flick moves on');
assert.equal(b.lineupSnap({ position: 0.2, origin: 0, velocityX: 0, max: 3 }), 0, 'a short slow drag goes back');
assert.equal(b.lineupSnap({ position: 0.35, origin: 0, velocityX: 0, max: 3 }), 1, 'past a third brings the next in');
assert.equal(b.lineupSnap({ position: 2.9, origin: 3, velocityX: 0.6, max: 3 }), 2);
assert.equal(b.lineupSnap({ position: 3, origin: 3, velocityX: -0.6, max: 3 }), 3, 'never past the last');
console.log('PASS: the line-up slides whole boards, one stage width a place, and always lands on one');

// The server's measure of a tidied cut-out, and the background re-tidy's choices (services/tidyQueue).
assert.deepEqual(m.decodeCutoutMeta({ w: 400.4, h: 600, fill: 0.62, rotatedDeg: -8, tidied: true }), { w: 400, h: 600, fill: 0.62, rotatedDeg: -8, tidied: true });
assert.equal(m.decodeCutoutMeta({ w: 400, h: 600, fill: 0.62, rotated_deg: 12 }).rotatedDeg, 12, 'snake_case read too');
assert.equal(m.decodeCutoutMeta({ w: 400, h: 600, fill: 0.62 }).tidied, true, 'what the server sends is tidied');
for (const bad of [null, 'x', [], { w: 0, h: 1, fill: 0.5 }, { w: 1, h: 1 }, { w: '1', h: 1, fill: 0.5 }]) assert.equal(m.decodeCutoutMeta(bad), undefined);
const cut = uri => /^data:image\/png/.test(uri || '') || /\.png$/.test(uri || '');
const wardrobe = [
  { id: 'a', imageUri: 'file:///a.png' },
  { id: 'b', imageUri: 'file:///b.jpg' },
  { id: 'c', imageUri: 'file:///c.png', cutoutMeta: { w: 1, h: 1, fill: 0.5, rotatedDeg: 0, tidied: true } },
  { id: 'd', imageUri: 'file:///d.png', sourceImageUri: 'file:///d-photo.jpg', cutoutUri: 'file:///d-cut.png', cutoutMeta: { w: 1, h: 1, fill: 0.5, rotatedDeg: 0, tidied: false } },
  { id: 'e' }
];
assert.deepEqual(wardrobe.filter(item => m.needsTidy(item, cut)).map(item => item.id), ['a', 'd'], 'only cut-outs not tidied yet');
const tried = new Set([m.tidyKey(wardrobe[0])]);
assert.equal(m.nextToTidy(wardrobe, tried, cut).id, 'd', 'one tried this session is not asked again');
assert.equal(m.nextToTidy(wardrobe, new Set(wardrobe.map(m.tidyKey)), cut), undefined);
const meta = { w: 300, h: 500, fill: 0.6, rotatedDeg: 9, tidied: false };
const after = m.applyTidy(wardrobe, 'd', 'file:///d.png', 'file:///d-tidy.png', meta);
assert.deepEqual(after[3], { id: 'd', imageUri: 'file:///d-tidy.png', sourceImageUri: 'file:///d-photo.jpg', cutoutUri: 'file:///d-cut.png', cutoutMeta: { ...meta, tidied: true } },
  'the card picture replaced; the source photo and the cut-out kept for «Вернуть прежнее фото» stay');
assert.equal(m.applyTidy(wardrobe, 'a', 'file:///a.png', 'file:///a-tidy.png', meta)[0].sourceImageUri, 'file:///a.png', 'no source photo: the try-on keeps the picture it had');
// The try-on sends sourceImageUri || imageUri: exactly the same before and after a re-tidy, with or without a source photo.
const tryOnPicture = item => item.sourceImageUri || item.imageUri;
for (const id of ['a', 'd']) {
  const before = wardrobe.find(item => item.id === id);
  const tidiedNow = m.applyTidy(wardrobe, id, before.imageUri, `file:///${id}-tidy.png`, meta).find(item => item.id === id);
  assert.equal(tryOnPicture(tidiedNow), tryOnPicture(before), `${id}: the try-on receives the untouched picture`);
}
// «Вернуть прежнее фото» after a re-tidy (WardrobeScreen.restoreCutout): the cut-out kept before the flat comes back.
const restore = item => item.cutoutUri ? { ...item, imageUri: item.cutoutUri, cutoutUri: undefined, cutoutMeta: undefined } : item;
assert.equal(restore(after[3]).imageUri, 'file:///d-cut.png');
assert.ok(m.needsTidy(restore(after[3]), cut), 'the restored cut-out is tidied again in its turn');
assert.equal(m.applyTidy(wardrobe, 'd', 'file:///old.png', 'file:///x.png', meta)[3].imageUri, 'file:///d.png', 'a picture changed meanwhile is never replaced');
assert.equal(m.tidyFailure(404), 'stop', 'a server without /garment-tidy: no more asking this session');
assert.equal(m.tidyFailure(503), 'stop');
assert.equal(m.tidyFailure(undefined), 'stop', 'no network: stop');
assert.equal(m.tidyFailure(422), 'skip', 'a picture it could not read: the next one');
console.log('PASS: the re-tidy takes untidied cut-outs one by one, keeps the source photo and the old cut-out, stops on a server without it');

// Everything that showed the figure shows the board; the figure's modules are gone.
for (const gone of ['figure.ts', 'Figure.tsx', 'garmentBounds.ts', 'useGarmentBounds.ts']) assert.ok(!fs.existsSync(`${__dirname}/../src/components/lineup/${gone}`), `${gone} removed`);
console.log('PASS: the figure is gone');
