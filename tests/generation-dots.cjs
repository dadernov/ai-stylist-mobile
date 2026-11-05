// The dot matrix of the generation picture and the honest percent on it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const f = require('../src/components/studio/dotField.ts');
const p = require('../src/components/studio/generationProgress.ts');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// 28 across at full size, the rows following the picture's shape, centred; a small window has fewer dots, not merged ones.
const square = f.dotGrid(360, 360);
assert.equal(square.columns, 28);
assert.equal(square.rows, 28);
assert.ok(f.dotGrid(360, 480).rows > square.rows);
assert.ok(f.dotGrid(480, 360).rows < square.rows);
for (const [w, h] of [[360, 360], [360, 480], [390, 700], [90, 120], [1, 1]]) {
  const grid = f.dotGrid(w, h);
  assert.ok(grid.columns >= 1 && grid.rows >= 1);
  if (w > 50) {
    assert.ok(Math.abs(grid.originX * 2 + grid.columns * grid.pitch - w) < 1e-6);
    assert.ok(grid.originX > 0 && grid.originY > 0, 'nothing touches the frame');
  }
}
assert.ok(f.dotGrid(90, 120).pitch >= 6);

// Rim tiny and dim, a cloud inside; the blobs stay in the frame and drift slowly.
const field = (blobs, w = 360, h = 480) => {
  const grid = f.dotGrid(w, h);
  const dots = [];
  for (let row = 0; row < grid.rows; row++) for (let column = 0; column < grid.columns; column++) dots.push({ column, row, grid, ...f.dotAt(column, row, grid, w, h, blobs) });
  return dots;
};
for (const seconds of [0, 6, 30, 200, 3000]) for (const seed of [0, 17, 4242]) {
  const blobs = f.blobsAt(seconds, seed);
  assert.equal(blobs.length, 20);
  const dots = field(blobs);
  const rim = dots.filter(d => d.column === 0 || d.row === 0 || d.column === d.grid.columns - 1 || d.row === d.grid.rows - 1);
  for (const dot of rim) { assert.ok(dot.radius <= dot.grid.pitch * f.DOT_MIN_RADIUS + 1e-9, 'rim tiny'); assert.ok(dot.alpha <= f.DOT_MIN_ALPHA + 1e-9, 'rim dim'); }
  const biggest = Math.max(...dots.map(d => d.radius));
  assert.ok(biggest > square.pitch * 0.1, `a cloud at ${seconds}s, seed ${seed}`);
  assert.ok(biggest <= dots[0].grid.pitch * f.DOT_MAX_RADIUS + 1e-9, 'dots never touch');
  for (let i = 0; i < 5; i++) { assert.ok(blobs[i * 4] > 0 && blobs[i * 4] < 1); assert.ok(blobs[i * 4 + 1] > 0 && blobs[i * 4 + 1] < 1); assert.ok(blobs[i * 4 + 2] > 0); }
}
const a = f.blobsAt(100, 3); const b = f.blobsAt(100 + 1 / 60, 3);
a.forEach((value, i) => assert.ok(Math.abs(value - b[i]) < 0.002, 'no jump between frames'));
assert.notDeepEqual(f.blobsAt(5, 1), f.blobsAt(5, 2));
assert.equal(f.dotSeed('job-1'), f.dotSeed('job-1'));
assert.notEqual(f.dotSeed('job-1'), f.dotSeed('job-2'));

// The shader's uniforms in the declared order and count: 2 2 1 2 3 3 1 and 4 x 5.
assert.equal(f.dotUniforms(300, 400, true, f.blobsAt(0), 0).length, 2 + 2 + 1 + 2 + 3 + 3 + 1 + 20);
assert.equal(f.dotUniforms(300, 400, false, f.blobsAt(0), 0.5)[14], 0.5);
const order = [...f.DOT_SKSL.matchAll(/uniform \w+ (\w+)/g)].map(match => match[1]);
assert.deepEqual(order, ['uSize', 'uOrigin', 'uPitch', 'uCells', 'uDot', 'uGround', 'uReveal', 'uBlobs']);
// Both themes: the dot stands out from its ground, light on dark and dark on light.
const lum = rgb => rgb[0] + rgb[1] + rgb[2];
assert.ok(lum(f.dotColors(true).dot) > lum(f.dotColors(true).ground) + 2);
assert.ok(lum(f.dotColors(false).dot) < lum(f.dotColors(false).ground) - 2);

// The percent: about what the reference shows at 6 s, past 3/4 at the typical 30 s, and below 95 for ever without a result.
assert.ok(Math.abs(p.progressTarget(6, 'outfit') - 29) < 4);
assert.ok(p.progressTarget(30, 'outfit') > 70 && p.progressTarget(30, 'outfit') < 90);
assert.ok(p.progressTarget(100000, 'outfit') < 95);
assert.ok(p.progressTarget(100000, 'composite') < 95);
assert.equal(p.progressTarget(-5), 0, 'a clock set back');
assert.ok(p.progressTarget(100, 'upload') <= 12, 'still sending: claims nothing');
assert.ok(p.progressTarget(100, 'queue') <= 18, 'waiting its turn: claims nothing');
assert.ok(p.progressTarget(1, 'composite') >= 84, 'the last stage proves most is behind us');

// Through a whole try-on with stages coming and going: never down, eased, held, then 100 at the reveal only.
{
  const ledger = p.createProgressLedger();
  const stages = [[0, 'upload'], [2, 'queue'], [5, 'outfit'], [9, 'queue'], [12, 'outfit'], [24, 'composite'], [25, 'outfit'], [28, undefined]];
  let last = -1; let biggestStep = 0;
  for (let ms = 0; ms <= 300000; ms += 250) {
    const s = ms / 1000;
    const stage = [...stages].reverse().find(entry => entry[0] <= s)[1];
    const value = ledger.advance('job', p.progressTarget(s, stage), ms);
    assert.ok(value >= last, `never decreases at ${s}s`);
    biggestStep = Math.max(biggestStep, value - last < 100 && last >= 0 ? value - last : 0);
    assert.ok(p.progressText(value, false) < 95);
    last = value;
  }
  assert.ok(biggestStep < 20, `a new stage eases in, ${biggestStep}`);
  assert.equal(p.progressText(last, true), 100);
  assert.equal(p.progressText(0, true), 100);
  const other = p.createProgressLedger();
  other.advance('j', 50, 0);
  assert.equal(other.advance('j', 10, 1000), 50, 'a lower reading changes nothing');
  assert.ok(other.advance('k', 40, 0) === 40, 'first seen mid-way: where it is');
}
assert.deepEqual(p.elapsedParts(1000, 1000 + 75000), { total: 75, minutes: 1, seconds: 15 });
assert.equal(p.elapsedParts(5000, 1000).total, 0);

// How it is wired: lazy with a fallback, one fill a frame, stopped when out of sight, watchdog in place, every route the one view.
const engine = read('src/components/studio/skiaModule.ts');
assert.match(engine, /try \{[\s\S]*require\('@shopify\/react-native-skia\/src\/skia\/Skia'\)[\s\S]*catch/);
assert.doesNotMatch(engine, /require\('@shopify\/react-native-skia'\)/, 'the package root loads the Canvas renderer, which asks for reanimated');
assert.match(read('src/components/studio/skiaModule.web.ts'), /loadDots\(\): null/);
assert.equal(require('../package.json').dependencies['@shopify/react-native-skia'], '2.14.0', 'the version Expo Go carries');
const matrix = read('src/components/studio/DotMatrix.tsx');
assert.match(matrix, /!\(running \|\| revealing\)\) return;/, 'one still frame when neither');
assert.match(matrix, /cancelAnimationFrame/);
assert.ok(!/useState\(.*Date\.now/.test(matrix), 'the frame loop does not go through React');
assert.ok(!/<Animated\./.test(matrix), 'no view per dot');
const developing = read('src/components/studio/DevelopingImage.tsx');
assert.match(developing, /running=\{active && !reduced && developing\}/);
assert.match(developing, /const dissolves = !reduced && !canvasBroken/, 'reduced motion: a crossfade');
assert.ok(!/GenerationPlaceholder|blurRadius|revealStrips/.test(developing));
assert.ok(!fs.existsSync(path.join(__dirname, '../src/components/studio/GenerationPlaceholder.tsx')));
assert.ok(!/lookComments|StylistWhile|Sparkles/.test(read('src/components/studio/GenerationView.tsx')), 'restrained, as the reference');
console.log('PASS: generation dots — grid, rim, drift, uniforms, themes, honest percent, wiring');
