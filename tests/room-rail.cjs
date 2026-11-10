// «Примерочная», the wardrobe rail: the garments hang from one rod, the one in focus faces you, its neighbours turn edge-on
// symmetrically and recede, nothing shows twice on a small loop, and the closet view groups the wardrobe by section.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const r = require('../src/components/room/railHang.ts');

// The look by distance: frontal in the centre, then turned edge-on (about 60°), smaller, darker in the evening, further out.
assert.equal(r.HANG.angle[0], 0);
assert.ok(r.HANG.angle[1] >= 50 && r.HANG.angle[1] <= 66, 'a neighbour is turned edge-on, like clothes on a real rod');
for (const key of ['spread', 'angle', 'dimEvening', 'dimDay']) {
  const list = r.HANG[key];
  assert.ok(list.every((v, n) => n === 0 || v >= list[n - 1]), `${key} grows with the distance`);
}
assert.ok(r.HANG.scale.every((v, n, all) => n === 0 || v < all[n - 1]), 'farther is smaller');
assert.equal(r.HANG.scale[0], 1);
assert.ok(r.HANG.dimEvening[1] <= 0.55, 'the evening darkens a neighbour by about half, never more');
assert.ok(r.HANG.dimDay[1] < r.HANG.dimEvening[1], 'by day the neighbours stay nearly as bright');
// The steps out shrink: the rail recedes.
const steps = r.HANG.spread.slice(1).map((v, n) => v - r.HANG.spread[n]);
assert.ok(steps.every((v, n) => n === 0 || v <= steps[n - 1] + 1e-9), 'each step out is no wider than the one before');
assert.equal(r.HANG.opacity.at(-1), 0, 'past the last neighbour it is gone');

// The keyframes: one place, mirrored either side, continuous, the same for every place on the rail.
const k = r.hangKeyframes(5, 390, false);
const n = r.HANG.spread.length - 1;
assert.equal(k.translateX.inputRange.length, n * 2 + 1);
assert.ok(k.translateX.inputRange.every((v, i, all) => i === 0 || v > all[i - 1]), 'input ranges ascend');
const mid = n;
assert.equal(k.translateX.outputRange[mid], 0);
assert.equal(k.rotateY.outputRange[mid], '0deg');
assert.equal(k.scale.outputRange[mid], 1);
assert.equal(k.opacity.outputRange[mid], 1);
assert.equal(k.dimEvening.outputRange[mid], 0);
for (let i = 1; i <= n; i++) {
  // Short of the place (position below it), it hangs to the right, turned with its inner edge away; past it, mirrored.
  assert.ok(k.translateX.outputRange[mid - i] > 0 && k.translateX.outputRange[mid + i] < 0);
  assert.equal(k.translateX.outputRange[mid - i], -k.translateX.outputRange[mid + i]);
  assert.equal(parseFloat(k.rotateY.outputRange[mid - i]), -parseFloat(k.rotateY.outputRange[mid + i]));
  assert.ok(parseFloat(k.rotateY.outputRange[mid - i]) < 0, 'right of the centre turns its inner edge away');
  assert.equal(k.scale.outputRange[mid - i], k.scale.outputRange[mid + i]);
}
assert.ok(Math.abs(k.translateX.outputRange[mid - 1] - 390 * r.HANG.spread[1]) < 1e-9, 'the first neighbour hangs one pitch out');
assert.deepEqual(r.hangKeyframes(9, 390, false).scale.outputRange, k.scale.outputRange);
assert.deepEqual(r.hangKeyframes(9, 390, false).translateX.inputRange, k.translateX.inputRange.map(v => v + 4));
// The sway is shared: the centre swings most.
assert.equal(k.sway.outputRange[mid], 1);
assert.ok(k.sway.outputRange[mid + 1] < 1);
// Reduced motion only slides and fades: nothing turns, scales, darkens or sways.
const flat = r.hangKeyframes(5, 390, true);
assert.equal(flat.rotateY, undefined);
assert.equal(flat.scale, undefined);
assert.equal(flat.sway, undefined);
assert.ok(flat.translateX.outputRange[mid - 1] > k.translateX.outputRange[mid - 1], 'flat neighbours hang farther out');
// The focus is one ramp: the two places around the position add up to the whole of it.
const ramp = (range, x) => x <= range.inputRange[0] || x >= range.inputRange[2] ? 0 : 1 - Math.abs(x - range.inputRange[1]);
for (const x of [5, 5.2, 5.5, 5.9]) assert.ok(Math.abs(ramp(r.hangKeyframes(5, 1, false).focus, x) + ramp(r.hangKeyframes(6, 1, false).focus, x) - 1) < 1e-9);

// Nothing hangs twice: on a loop of `count` things at most count places are mounted.
for (const count of [3, 4, 5, 6, 7, 8, 9, 10, 40]) assert.ok(r.hangRadius(count, true) * 2 + 1 <= count, `${count} on a loop`);
assert.equal(r.hangRadius(40, true), r.HANG_RADIUS);
assert.equal(r.hangRadius(2, false), r.HANG_RADIUS, 'a rail with ends mounts what it has');

// The stage: the rod near the top, the hook on it, the garment down to just above the foot, on every phone.
for (const [w, h] of [[390, 477], [320, 252], [430, 560], [390, 180], [600, 700]]) {
  const g = r.railGeometry(w, h);
  assert.ok(g.rodY >= 0 && g.rodY + g.rodHeight < h * 0.12, `${w}x${h}: the rod is near the top`);
  assert.ok(Math.abs(g.slotTop + g.hangerHeight * 0.1 - (g.rodY + g.rodHeight / 2)) < 1e-9, 'the hook\'s bend is on the rod');
  assert.ok(g.slotTop + g.slotHeight <= h + 1e-9, `${w}x${h}: the garment ends inside the stage`);
  assert.ok(g.hangerWidth <= w * 0.47 + 1e-9, 'the neighbours keep room to show');
  assert.ok(g.garmentHeight >= 40);
  assert.equal(g.pivot, g.slotHeight / 2, 'everything turns about the hook');
  assert.ok(Math.abs(g.slotLeft * 2 + g.hangerWidth - w) < 1e-9, 'centred');
  assert.ok(g.pitch > 0);
}
// The phone the spike was drawn for: the focused hanger about 182 wide, the first neighbour about 110 out.
const spike = r.railGeometry(390, 477);
assert.ok(Math.abs(spike.hangerWidth - 182) <= 4);
assert.ok(Math.abs(spike.pitch - 110) <= 6);

// Taps: one band per place, side by side, never overlapping, inside the stage; the centre one is the hanger's width.
for (const reduced of [false, true]) {
  const bands = r.hitBands(390, 182, [-3, -2, -1, 0, 1, 2, 3], reduced).sort((a, b) => a.left - b.left);
  assert.ok(bands.every(b => b.left >= 0 && b.right <= 390 && b.right > b.left));
  assert.ok(bands.every((b, n) => n === 0 || b.left >= bands[n - 1].right - 1e-9), 'no two bands overlap');
  assert.deepEqual(bands.map(b => b.d), reduced ? bands.map(b => b.d) : [-3, -2, -1, 0, 1, 2, 3]);
  const mid = bands.find(b => b.d === 0);
  assert.ok(Math.abs(mid.right - mid.left - 182) < 1e-9 && Math.abs(mid.left + mid.right - 390) < 1e-9);
}
{
  const bands = r.hitBands(390, 182, [-3, -2, -1, 0, 1, 2, 3]);
  const far = bands.find(b => b.d === 3);
  assert.equal(far.right, 390, 'the last band runs to the edge');
  assert.ok(far.left < 390 && (far.left + far.right) / 2 < 390, 'its middle is on screen');
  const two = r.hitBands(390, 182, [0, 1]);
  assert.equal(two.find(b => b.d === 1).right, 390, 'a rail with an end: the last neighbour takes the rest');
}

// How things hang.
assert.equal(r.mountFor('Верх'), 'hanger');
assert.equal(r.mountFor('Платья'), 'hanger');
assert.equal(r.mountFor(undefined), 'hanger');
for (const section of ['Сумки', 'Обувь', 'Аксессуары']) assert.equal(r.mountFor(section), 'hook');

// The closet: at least three small hangers to a rod; sections in order, unknown ones after; nothing lost.
assert.equal(r.closetColumns(350).columns, 3);
assert.ok(r.closetColumns(560).columns >= 4);
assert.ok(r.closetColumns(280).columns === 3 && r.closetColumns(280).cell > 0);
const pieces = [
  { id: 'a', section: 'Низ' }, { id: 'b', section: 'Верх' }, { id: 'c', section: 'Платья' }, { id: 'd', section: 'Верх' },
  { id: 'e', section: 'Верх' }, { id: 'f', section: 'Верх' }, { id: 'g' }
];
const rows = r.closetRows(pieces, ['Верх', 'Низ', 'Обувь'], 3);
const order = rows.flatMap(row => row.cells.map(cell => cell.item.id));
assert.deepEqual(order, ['b', 'd', 'e', 'f', 'a', 'c', 'g'], 'by section, the known ones first, each in its own order');
assert.ok(rows.every(row => row.cells.length && row.cells.length <= 3), 'at most three to a rod');
assert.deepEqual(rows.flatMap(row => row.cells.filter(cell => cell.tag).map(cell => [cell.item.id, cell.tag.section, cell.tag.count])),
  [['b', 'Верх', 4], ['a', 'Низ', 1], ['c', 'Платья', 1], ['g', '', 1]], 'a divider tag at the first piece of each section');
assert.deepEqual(r.closetRows([], ['Верх'], 3), []);

console.log('room-rail: ok');
