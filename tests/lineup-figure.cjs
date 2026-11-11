// «Подиум», Идеи = today's line-up: an outfit composed as a standing figure (top over bottom at the waist, shoes on the
// floor, the bag at hand height beside the body, accessories where they are worn, photographs as prints beside it), for
// 1–6 pieces at the line-up's sizes on a 390 and a 320 pt phone; the stage's layout and motion.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const f = require('../src/components/lineup/figure.ts');

const it = (id, category, section, uri = `${id}.png`) => ({ id, category, section, imageUri: uri });
const cutout = uri => /\.png$/.test(uri || '');
const shirt = it('shirt', 'Рубашка', 'Верх'), tee = it('tee', 'Футболка', 'Верх'), cardigan = it('cardigan', 'Кардиган', 'Верх');
const jacket = it('jacket', 'Куртка', 'Верхняя одежда'), coat = it('coat', 'Пальто', 'Верхняя одежда');
const dress = it('dress', 'Платье', 'Платья'), sundress = it('sundress', 'Сарафан', 'Верх'), jumpsuit = it('jumpsuit', 'Комбинезон', 'Верх');
const jeans = it('jeans', 'Джинсы', 'Низ'), skirt = it('skirt', 'Юбка', 'Низ'), shorts = it('shorts', 'Шорты', 'Низ'), tights = it('tights', 'Колготки', 'Низ');
const heels = it('heels', 'Туфли', 'Обувь'), boots = it('boots', 'Ботинки', 'Обувь'), sneakers = it('sneakers', 'Кроссовки', 'Обувь');
const bag = it('bag', 'Сумка', 'Сумки'), clutch = it('clutch', 'Клатч', 'Сумки');
const hat = it('hat', 'Шляпа', 'Аксессуары'), scarf = it('scarf', 'Шарф', 'Аксессуары'), belt = it('belt', 'Ремень', 'Аксессуары'), gloves = it('gloves', 'Перчатки', 'Аксессуары');
const photoTop = it('photoTop', 'Блузка', 'Верх', 'photo.jpg'), photoShoes = it('photoShoes', 'Кеды', 'Обувь', 'https://x/shoes.jpg');
const bare = { id: 'bare', category: 'Футболка', section: 'Верх' };
// The seed's measured cut-outs, and wide / narrow extremes.
const aspects = { shirt: 0.684, jacket: 0.726, dress: 0.331, jeans: 0.394, heels: 1.598, bag: 0.777, coat: 0.45, tee: 1.05, skirt: 0.7 };

// Roles: where each piece is worn.
assert.equal(f.figureRole(jacket), 'outer');
assert.equal(f.figureRole(dress), 'dress');
assert.equal(f.figureRole(sundress), 'dress');
assert.equal(f.figureRole(jumpsuit), 'jumpsuit');
assert.equal(f.figureRole(skirt), 'short');
assert.equal(f.figureRole(shorts), 'short');
assert.equal(f.figureRole(jeans), 'long');
assert.equal(f.figureRole(boots), 'boots');
assert.equal(f.figureRole(heels), 'shoes');
assert.equal(f.figureRole(clutch), 'clutch');
assert.equal(f.figureRole(hat), 'hat');
assert.equal(f.figureRole(scarf), 'scarf');
assert.equal(f.figureRole(belt), 'belt');
assert.equal(f.figureRole(gloves), 'gloves');
assert.equal(f.figureRole(tights), null, 'tights are worn under: not shown');
assert.deepEqual(f.figurePieces([tee, cardigan], {}, cutout).map(p => p.role), ['top', 'layer'], 'the cardigan is worn over the tee');
assert.deepEqual(f.figurePieces([shirt, tee], {}, cutout).map(p => p.role), ['top', 'layer'], 'two tops: the second is the layer');
assert.deepEqual(f.figurePieces([photoTop, bare, jeans], {}, cutout).map(p => p.role), ['print', 'print', 'long'], 'photographs and pieces with no picture are prints');
assert.equal(f.figurePieces([shirt, jeans, heels, bag, hat, scarf, belt, gloves], {}, cutout).length, f.FIGURE_MAX, 'six at most');
assert.deepEqual(f.figurePieces([hat, scarf, belt, gloves, shirt, jeans, heels, bag], {}, cutout).map(p => p.id), ['hat', 'scarf', 'shirt', 'jeans', 'heels', 'bag'],
  'clothes, shoes and the bag are kept first, then the rest in the look\'s order');

const looks = {
  'dress only': [dress],
  'dress + shoes': [dress, heels],
  'top + bottom': [shirt, jeans],
  'top + bottom + shoes': [shirt, jeans, heels],
  'top + skirt + shoes + bag': [tee, skirt, heels, bag],
  'outer + top + bottom + shoes': [jacket, shirt, jeans, heels],
  'outer + top + bottom + shoes + bag': [jacket, shirt, jeans, heels, bag],
  'coat + dress + boots + bag + hat': [coat, dress, boots, bag, hat],
  'layer + top + shorts + sneakers + clutch + scarf': [cardigan, tee, shorts, sneakers, clutch, scarf],
  'jumpsuit + heels + belt': [jumpsuit, heels, belt],
  'top + bottom + photo shoes': [shirt, jeans, photoShoes],
  'photo top + bottom + shoes': [photoTop, jeans, heels],
  'one photo': [photoTop],
  'two photos': [photoTop, photoShoes],
  'top alone': [shirt],
  'shoes alone': [heels],
  'gloves + bag + belt': [gloves, bag, belt]
};
// The line-up's figure boxes: 390 pt (stage ~ 358 × 330) and 320 pt (288 × 220), and the film's small frames.
const boxes = [[265, 345], [212, 230], [160, 300], [64, 80], [300, 160]];
const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;
for (const [name, look] of Object.entries(looks)) {
  for (const knownShapes of [true, false]) for (const [W, H] of boxes) {
    const label = `${name} in ${W}×${H}${knownShapes ? '' : ' (shapes not measured yet)'}`;
    const pieces = f.figurePieces(look, knownShapes ? aspects : {}, cutout);
    const L = f.figureLayout(pieces, W, H);
    assert.equal(L.boxes.length, pieces.length, `${label}: every piece placed`);
    const by = Object.fromEntries(L.boxes.map(b => [b.id, b]));
    for (const b of L.boxes) {
      for (const n of [b.x, b.y, b.w, b.h]) assert.ok(Number.isFinite(n), `${label}: ${b.id} has no place`);
      assert.ok(b.w > 0 && b.h > 0, `${label}: ${b.id} is empty`);
      assert.ok(b.x >= -0.6 && b.y >= -0.6 && b.x + b.w <= W + 0.6 && b.y + b.h <= H + 0.6, `${label}: ${b.id} leaves the box (${b.x},${b.y},${b.w},${b.h})`);
      const piece = pieces.find(p => p.id === b.id);
      const shape = piece.aspect ?? f.ROLE_ASPECT[piece.role];
      // Every box keeps its picture's shape (a print's within its card limits).
      if (!b.print) assert.ok(Math.abs(b.w / b.h - Math.min(6, Math.max(0.15, shape))) < 0.03 * shape + 0.08 * (1 / Math.min(b.w, b.h)), `${label}: ${b.id} is stretched`);
      else assert.ok(b.w / b.h >= 0.6 && b.w / b.h <= 1.32, `${label}: ${b.id} print shape`);
    }
    // The body stands in the middle.
    assert.ok(near(L.axis, W / 2), `${label}: the body's axis is in the middle`);
    const torso = L.boxes.find(b => ['top', 'dress', 'jumpsuit', 'outer'].includes(b.role));
    if (torso) assert.ok(near(torso.x + torso.w / 2, W / 2, 1), `${label}: the torso is on the axis`);
    // Shoes on the floor line, under the body.
    const shoes = L.boxes.filter(b => b.role === 'shoes' || b.role === 'boots');
    if (shoes.length) {
      assert.ok(near(shoes[0].y + shoes[0].h, H), `${label}: shoes stand on the floor`);
      assert.ok(near(shoes[0].x + shoes[0].w / 2, W / 2, 1), `${label}: the first pair under the body`);
    }
    // Prints stand on the floor too, outside the figure.
    for (const p of L.boxes.filter(b => b.print)) {
      assert.ok(near(p.y + p.h, H), `${label}: the print ${p.id} stands on the floor`);
      for (const g of L.boxes.filter(b => !b.print && b.role !== 'shoes' && b.role !== 'boots')) {
        assert.ok(p.x >= g.x + g.w - 0.6 || p.x + p.w <= g.x + 0.6, `${label}: the print ${p.id} stands inside the figure (${g.id})`);
      }
    }
    // Top over bottom: the bottom starts under the shoulders, overlaps the top's hem at the waist and reaches lower.
    const top = L.boxes.find(b => b.role === 'top') || L.boxes.find(b => b.role === 'layer');
    const bottom = L.boxes.find(b => b.role === 'long' || b.role === 'short');
    if (top && bottom) {
      assert.ok(bottom.y > top.y, `${label}: the bottom hangs from the waist, below the shoulders`);
      assert.ok(bottom.y < top.y + top.h, `${label}: top and bottom overlap at the waist`);
      assert.ok(bottom.y + bottom.h > top.y + top.h, `${label}: the bottom reaches lower than the top`);
      const order = L.boxes.map(b => b.id);
      assert.ok(order.indexOf(top.id) > order.indexOf(bottom.id), `${label}: the top is worn over the bottom`);
    }
    if (shoes.length && bottom) {
      const order = L.boxes.map(b => b.id);
      assert.ok(order.indexOf(shoes[0].id) > order.indexOf(bottom.id), `${label}: shoes in front of the hem`);
      assert.ok(shoes[0].y > bottom.y + bottom.h * 0.5, `${label}: shoes are at the foot of the bottom`);
      // Trousers: the shoes stand right under the hem, its edge over them, no gap of floor between.
      if (bottom.role === 'long') {
        const hem = bottom.y + bottom.h;
        assert.ok(shoes[0].y < hem && shoes[0].y + shoes[0].h > hem, `${label}: the shoes stand under the trousers' hem (${shoes[0].y}…${shoes[0].y + shoes[0].h} vs ${hem})`);
      }
    }
    // The top falls only a little over the waistband: the trousers show almost whole.
    if (top && bottom && top.role === 'top') {
      const over = top.y + top.h - bottom.y;
      assert.ok(over > 0 && over <= 0.06 * L.scale + 1, `${label}: the top overlaps the waistband slightly (${over})`);
    }
    // The coat behind the top is wider on both sides, centred on the body.
    if ((by.jacket || by.coat) && top) {
      const outer = by.jacket || by.coat;
      assert.ok(outer.x < top.x - 0.5 && outer.x + outer.w > top.x + top.w + 0.5, `${label}: the coat shows on both sides of the top`);
    }
    // The outer layer is behind what it is worn over.
    if (by.jacket || by.coat) {
      const outer = by.jacket || by.coat;
      assert.equal(L.boxes[0].id, outer.id, `${label}: the outer layer is at the back`);
      assert.ok(outer.y <= (top || torso).y + 1, `${label}: the outer layer starts at the shoulders`);
    }
    // The bag hangs at the body's side at hand height.
    const held = L.boxes.find(b => b.role === 'bag' || b.role === 'clutch');
    if (held && torso) {
      const unit = L.scale;
      assert.ok(held.x + held.w / 2 > W / 2 + 0.12 * unit, `${label}: the bag is beside the body`);
      const handY = held.y + 0.07 * unit;
      // Beside the body, never over it: nothing worn at that height reaches into the bag.
      for (const g of L.boxes.filter(b => ['top', 'layer', 'outer', 'long', 'short', 'dress', 'jumpsuit'].includes(b.role) && b.y < held.y + held.h && b.y + b.h > held.y)) {
        assert.ok(held.x >= g.x + g.w - 0.6, `${label}: the bag covers ${g.id}`);
      }
      assert.ok(held.y < handY + 0.1 * unit && held.y + held.h > handY - 0.06 * unit, `${label}: the bag is at hand height`);
    }
    if (by.hat && torso) assert.ok(by.hat.y + by.hat.h < torso.y, `${label}: the hat is above the shoulders`);
    if (by.scarf && torso) assert.ok(by.scarf.y < torso.y + torso.h * 0.3, `${label}: the scarf is at the neck`);
    if (by.belt && (bottom || torso)) {
      const waist = bottom ? bottom.y : torso.y + torso.h * 0.3;
      assert.ok(Math.abs(by.belt.y + by.belt.h / 2 - waist) < 0.12 * L.scale, `${label}: the belt is at the waist`);
    }
    // Large and deliberate: a whole figure takes most of the box's height or most of its width.
    const upper = Math.min(...L.boxes.map(b => b.y)), left = Math.min(...L.boxes.map(b => b.x)), right = Math.max(...L.boxes.map(b => b.x + b.w));
    if (shoes.length && torso) assert.ok(H - upper >= H * 0.85 - 1 || 2 * Math.max(W / 2 - left, right - W / 2) >= W * 0.9 - 1, `${label}: the figure fills its box`);
  }
}
// The same body for every exit: two outfits side by side are drawn at one scale unless one is too wide for its box.
{
  const a = f.figureLayout(f.figurePieces([shirt, jeans, heels], aspects, cutout), 265, 345);
  const b = f.figureLayout(f.figurePieces([dress, heels], aspects, cutout), 265, 345);
  assert.ok(near(a.scale, b.scale, 0.5), 'one body scale');
  const lone = f.figureLayout(f.figurePieces([shirt], aspects, cutout), 265, 345);
  assert.ok(near(lone.scale, a.scale, 0.5), 'a lone top is not blown up');
  assert.ok(near(lone.boxes[0].y + lone.boxes[0].h, 345 - 0.05 * lone.scale, 1), 'without shoes it stands just over the floor');
}
// Real cut-outs: uneven transparent margins and a garment lying tilted are measured (garmentBounds) and laid out by the
// garment itself; without a reading only the server's own 4 % margin is trimmed.
{
  const b = require('../src/components/lineup/garmentBounds.ts');
  // A 40 × 60 picture: a garment 14…34 × 6…54 (20 × 48 px) with more room on the left than on the right.
  const grid = (w, h, inside) => { const a = new Array(w * h).fill(0); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x + 0.5, y + 0.5)) a[y * w + x] = 255; return a; };
  const padded = b.boundsFromPixels(grid(40, 60, (x, y) => x > 14 && x < 34 && y > 6 && y < 54), 40, 60, 1);
  assert.ok(near(padded.x0 * 40, 14, 0.01) && near(padded.x1 * 40, 34, 0.01) && near(padded.y0 * 60, 6, 0.01) && near(padded.y1 * 60, 54, 0.01), 'the opaque box of a padded picture');
  const s = b.garmentShape(padded, 40 / 60, 'long');
  assert.equal(s.turn, 0, 'an upright garment is not turned');
  assert.ok(near(s.aspect, 20 / 48, 0.01), 'its shape is the garment\'s, not the picture\'s');
  const r = b.pictureRect({ x: 100, y: 50, w: 20, h: 48 }, s, 40 / 60);
  assert.ok(near(r.left, 100 - 14, 0.01) && near(r.top, 50 - 6, 0.01) && near(r.width, 40, 0.01), 'the picture is drawn so the garment fills its box');
  // A long garment lying 20° off upright (clockwise): measured, stood upright, its box tall and narrow again.
  const lean = 20 * Math.PI / 180;
  const tilted = b.boundsFromPixels(grid(72, 72, (x, y) => { const dx = x - 36, dy = y - 36; const u = dx * Math.cos(lean) + dy * Math.sin(lean), v = -dx * Math.sin(lean) + dy * Math.cos(lean); return Math.abs(v) < 6 && Math.abs(u) < 28 ? false : Math.abs(u) < 6 && Math.abs(v) < 28; }), 72, 72, 1);
  const straight = b.garmentShape(tilted, 1, 'long');
  assert.ok(Math.abs(straight.turn + 20) < 3, `the tilt is undone (${straight.turn})`);
  assert.ok(straight.aspect < 0.3, `upright it is narrow again (${straight.aspect})`);
  assert.equal(b.garmentShape(tilted, 1, 'top').turn, 0, 'a top (its sleeves) is never turned');
  const assumed = b.assumedBounds(0.5);
  assert.ok(assumed.x0 > 0.06 && assumed.x0 < 0.08 && assumed.y0 > 0.03 && assumed.y0 < 0.04, 'unread: the server\'s 4 % margin of the longer side');
  assert.equal(b.boundsFromPixels(new Array(100).fill(0), 10, 10, 1), null, 'an empty picture has no box');
}
assert.deepEqual(f.figureLayout([], 200, 200).boxes, []);
assert.deepEqual(f.figureLayout(f.figurePieces([shirt], {}, cutout), 0, 200).boxes, []);


// The stage: the figure stands on the floor near the bottom with room under it; neighbours one pitch out at both edges.
for (const [w, h] of [[390, 330], [390, 250], [320, 200], [320, 170], [430, 420]]) {
  const g = f.lineupGeometry(w, h);
  assert.ok(g.floorY < h && h - g.floorY >= 22, `${w}×${h}: room under the floor for the pool`);
  assert.ok(g.figureTop >= 0 && g.figureTop + g.figureHeight === g.floorY, `${w}×${h}: the figure stands on the floor`);
  assert.ok(g.figureWidth <= w * 0.74 + 1e-9, `${w}×${h}: the neighbours keep their edge`);
  assert.ok(g.pitch > w * 0.4 && g.pitch < w * 0.62, `${w}×${h}: a neighbour stands at the edge`);
  // A neighbour's inner half shows: its centre is near the screen's edge.
  assert.ok(Math.abs(w / 2 - g.pitch) < w * 0.12, `${w}×${h}: the neighbour's centre is near the edge`);
}
const k = f.lineupKeyframes(3, 200, 0.3, 12, 0.62, false);
assert.deepEqual(k.translateX.outputRange, [400, 200, 0, -200, -400]);
assert.deepEqual(k.opacity.outputRange, [0, 0.3, 1, 0.3, 0]);
assert.equal(k.scale.outputRange[2], 1);
assert.ok(k.scale.outputRange[1] < 0.8, 'neighbours smaller: further back');
assert.ok(k.translateY.outputRange[1] < 0, 'and standing higher on the floor');
const r = f.lineupKeyframes(3, 200, 0.3, 12, 0.62, true);
assert.deepEqual([...new Set(r.scale.outputRange)], [0.62, 1], 'reduced motion: a neighbour is smaller, but nothing grows on the way');
assert.deepEqual(r.opacity.outputRange, [0, 0.3, 0, 1, 0, 0.3, 0], 'reduced motion: the exit in the light cross-fades');
assert.deepEqual([...new Set(r.translateX.outputRange)], [200, 0, -200], 'reduced motion: nothing slides, an exit is in one of three places');
assert.deepEqual(f.lineupBands(390, 280, true, true).map(b => [b.d, b.left, b.right]), [[-1, 0, 55], [0, 55, 335], [1, 335, 390]]);
assert.deepEqual(f.lineupBands(390, 280, false, false).map(b => b.d), [0]);
// The swipe always lands on an exit: a short flick moves one on, a slow drag past 30 % brings the next in, less goes back.
{
  const snap = (position, origin, velocityX, max = 4) => f.lineupSnap({ position, origin, velocityX, max });
  assert.equal(snap(1.08, 1, -0.5), 2, 'a short flick to the left: the next exit');
  assert.equal(snap(0.95, 1, 0.5), 0, 'a short flick to the right: the previous one');
  assert.equal(snap(1.35, 1, -0.05), 2, 'a slow drag past 30 %: the next exit');
  assert.equal(snap(1.2, 1, -0.05), 1, 'a slow drag short of 30 %: back');
  assert.equal(snap(0.62, 1, 0.05), 0, 'a slow drag back past 30 %: the previous one');
  assert.equal(snap(0.8, 1, 0.05), 1, 'back short of 30 %: stays');
  assert.equal(snap(2.1, 1, -0.6), 3, 'a flick past an exit already: the one after it');
  assert.equal(snap(3.9, 3, -2, 4), 4, 'never past the last');
  assert.equal(snap(0.1, 0, 1, 4), 0, 'never before the first');
  for (let p = 0; p <= 4; p += 0.07) for (const v of [-1, -0.1, 0, 0.1, 1]) assert.ok(Number.isInteger(snap(p, Math.round(p), v)), 'never between two exits');
}
console.log('PASS: the line-up — a standing figure for 1–6 pieces at 390 and 320, the stage and its motion');
