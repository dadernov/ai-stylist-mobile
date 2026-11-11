// «Подиум», Гардероб = the collection: show order and stable exit numbers, section runs, the ends, the stage's layout,
// how a place moves, where taps land; the scrubber's scale and the giant number's size (never wider than its box).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const c = require('../src/components/wardrobe/collection.ts');

// The plain line under a name: sentence case, empty facts left out.
assert.equal(c.factsLine(['Рубашка', 'Молочный', 'Круглый год']), 'Рубашка · молочный · круглый год');
assert.equal(c.factsLine(['', 'Молочный', undefined]), 'Молочный');
assert.equal(c.factsLine([]), '');
// The category words: «Все», then the sections the wardrobe has, known ones in order, others after.
assert.deepEqual(c.categoryWords([{ section: 'Низ' }, { section: 'Платья' }, { section: 'Верх' }], ['Верх', 'Низ', 'Обувь']), ['Все', 'Верх', 'Низ', 'Платья']);
assert.deepEqual(c.categoryWords([], ['Верх']), ['Все']);

// Show order: the known sections first, each in the wardrobe's own order; unknown ones after, as first met.
const pieces = [
  { id: 'a', section: 'Низ' }, { id: 'b', section: 'Верх' }, { id: 'c', section: 'Платья' }, { id: 'd', section: 'Верх' },
  { id: 'e', section: 'Обувь' }, { id: 'f' }
];
const order = c.collectionOrder(pieces, ['Верх', 'Низ', 'Обувь', 'Сумки']);
assert.deepEqual(order.map(p => p.id), ['b', 'd', 'a', 'e', 'c', 'f']);
assert.deepEqual(c.collectionOrder(pieces, ['Верх', 'Низ', 'Обувь', 'Сумки']).map(p => p.id), order.map(p => p.id), 'the same wardrobe, the same numbers');
assert.equal(order.length, pieces.length, 'nothing lost');
assert.deepEqual(c.collectionOrder([], ['Верх']), []);

// Section runs: contiguous, covering the collection once.
const runs = c.sectionRuns(order);
assert.deepEqual(runs.map(r => [r.section, r.from, r.to, r.count]), [['Верх', 0, 1, 2], ['Низ', 2, 2, 1], ['Обувь', 3, 3, 1], ['Платья', 4, 4, 1], ['', 5, 5, 1]]);
assert.equal(runs.reduce((n, r) => n + r.count, 0), order.length);

// The collection has ends: no wrap-around, small lists hold.
assert.deepEqual(c.collectionBounds(10, 3, 7), { min: 7, max: 13 });
assert.deepEqual(c.collectionBounds(0, 0, 1), { min: 0, max: 0 });
assert.deepEqual(c.collectionWindow(10, 3, 7), [8, 9, 10, 11, 12]);
assert.deepEqual(c.collectionWindow(7, 0, 7), [7, 8, 9], 'at the first: nothing before it');
assert.deepEqual(c.collectionWindow(13, 6, 7), [11, 12, 13], 'at the last (the empty spot): nothing after it');
assert.deepEqual(c.collectionWindow(0, 0, 0), []);
assert.deepEqual(c.collectionWindow(0, 0, 1), [0]);

// The stage: the garment stands on a floor line inside the stage with room under it; the number sits at the top left
// inside the gutter (never cut by the edge), about a third of the stage tall; a neighbour hangs half in the light at
// each edge.
for (const [w, h] of [[390, 534], [390, 460], [320, 258], [320, 340], [430, 600], [390, 170]]) {
  const g = c.collectionGeometry(w, h);
  assert.ok(g.floorY < h && g.floorY > h * 0.6, `${w}x${h}: the floor near the foot`);
  assert.ok(h - g.floorY >= 22, 'room under the floor for the pool and the reflection');
  assert.ok(g.subjectTop >= 0 && g.subjectTop + g.subjectHeight === g.floorY, 'the garment stands on the floor');
  assert.ok(g.subjectWidth <= w * 0.62 + 1e-9, 'the neighbours keep their half of the edge');
  assert.ok(Math.abs(g.subjectLeft * 2 + g.subjectWidth - w) < 1e-9, 'centred');
  assert.ok(g.numberHeight <= h * 0.32 + 1e-9 && g.numberTop >= 0, 'the number is a third of the stage, not the stage');
  assert.ok(g.numberLeft >= 16 && g.numberLeft + g.numberWidth <= w, 'the number inside the gutter: never cut by the edge');
  assert.ok(g.pitch > g.subjectWidth / 2 && g.pitch < w, 'a neighbour is at the edge, not on top of the garment');
}

// A place slides one pitch a place, the one in the light whole, the neighbours dimmed, two out gone.
const k = c.collectionKeyframes(5, 234, 0.3, false);
assert.deepEqual(k.translateX.inputRange, [3, 4, 5, 6, 7]);
assert.deepEqual(k.translateX.outputRange, [468, 234, 0, -234, -468]);
assert.deepEqual(k.opacity.outputRange, [0, 0.3, 1, 0.3, 0]);
assert.equal(k.scale.outputRange[2], 1);
assert.ok(k.scale.outputRange[1] < 1 && k.scale.outputRange[1] === k.scale.outputRange[3]);
assert.equal(k.rotateY, undefined, 'no 3D: a show, not a rail');
const flat = c.collectionKeyframes(5, 234, 0.45, true);
assert.equal(flat.scale, undefined, 'reduced motion: it only slides and dims');
assert.deepEqual(flat.opacity.outputRange, [0, 0.45, 1, 0.45, 0]);
assert.ok(c.NEIGHBOUR_OPACITY.show < c.NEIGHBOUR_OPACITY.studio);

// Taps: bands side by side, never overlapping, the middle one the garment.
const bands = c.collectionBands(390, 242, true, true);
assert.deepEqual(bands.map(b => b.d), [-1, 0, 1]);
assert.ok(bands.every((b, n) => n === 0 || b.left >= bands[n - 1].right));
assert.equal(bands[0].left, 0); assert.equal(bands[2].right, 390);
assert.deepEqual(c.collectionBands(390, 242, false, true).map(b => b.d), [0, 1], 'at the first garment');
assert.deepEqual(c.collectionBands(390, 242, true, false).map(b => b.d), [-1, 0], 'on the empty spot');

// «24 вещи» / «24 pieces»: the one plural rule (domain/plural.ts), by the language.
const { pluralForm } = require('../src/domain/plural.ts');
assert.deepEqual([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map(n => pluralForm(n, 'ru')), ['one', 'few', 'few', 'many', 'many', 'many', 'many', 'one', 'few', 'many', 'one', 'many']);
assert.deepEqual([1, 2, 21].map(n => pluralForm(n, 'en')), ['one', 'many', 'many']);
assert.deepEqual(c.COLLECTION_SECTIONS, ['Верх', 'Низ', 'Обувь', 'Сумки', 'Аксессуары', 'Верхняя одежда']);

// The scrubber's scale: ends at the edges, labels never on top of each other or of the current number.
const s = require('../src/components/stage/numbers.ts');
for (const count of [1, 2, 6, 24, 48, 120]) for (const width of [272, 342]) {
  assert.ok(Math.abs(s.scaleX(0, count, width) - (count <= 1 ? width / 2 : 1)) < 1e-9);
  if (count > 1) assert.ok(Math.abs(s.scaleX(count - 1, count, width) - (width - 1)) < 1e-9);
  for (const current of [0, Math.floor(count / 2), count - 1]) {
    const x = s.scaleX(current, count, width);
    const labels = s.scaleLabels(count, width, x);
    const xs = labels.map(i => s.scaleX(i, count, width));
    assert.ok(xs.every((a, n) => xs.every((b, m) => m === n || Math.abs(a - b) >= 24)), `${count}/${width}: labels apart`);
    assert.ok(xs.every(a => Math.abs(a - x) >= 24), 'and clear of the current number');
  }
}

// The giant number: zero-padded, never wider than its box, as tall as allowed otherwise.
const n = require('../src/components/stage/numbers.ts');
assert.equal(n.formatExit(7), '07');
assert.equal(n.formatExit(7, 120), '007');
assert.equal(n.formatExit(124, 130), '124');
for (const [text, h, w] of [['07', 240, 366], ['124', 240, 366], ['07', 240, 300], ['01', 96, 200]]) {
  const m = n.exitNumberMetrics(text, h, w);
  assert.ok(m.width <= w + 1, `${text}: fits the width (${m.width} ≤ ${w})`);
  assert.ok(m.fontSize * 0.728 <= h + 1e-6, `${text}: the digits fit the height`);
  assert.ok(m.digitTop > 0 && m.baseline <= m.height, 'the digits inside the line box: nothing cut on iOS');
}
assert.ok(n.exitNumberMetrics('124', 240, 366).fontSize < n.exitNumberMetrics('07', 240, 366).fontSize, 'three digits set smaller');
console.log('stage-collection: ok');
