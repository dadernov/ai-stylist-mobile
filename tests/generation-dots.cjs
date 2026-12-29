// The waiting scene: the look's own garments in the light (DressingStage, showcase.ts), the stylist's phrases («фразы умные …
// их надо вернуть») and the honest percent. The owner on the screen before it: «прям дешево плохо выглядит» (2026-12-29).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const g = require('../src/components/studio/generationLines.ts');
const p = require('../src/components/studio/generationProgress.ts');
const s = require('../src/components/studio/showcase.ts');
const { BOARD_MAX } = require('../src/components/board/board.ts');
const { en } = require('../src/constants/translations.en.ts');
const { zh } = require('../src/constants/translations.ts');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// The phase is the server's real stage: read, put on, developed. Without a stage only the estimate may move it on.
assert.equal(g.dressingPhase(undefined), 'reading');
assert.equal(g.dressingPhase('upload'), 'reading');
assert.equal(g.dressingPhase('queue', 90), 'reading', 'waiting its turn is never shown as dressing');
assert.equal(g.dressingPhase('outfit'), 'dressing');
assert.equal(g.dressingPhase('layers'), 'dressing');
assert.equal(g.dressingPhase('top'), 'dressing', 'an older per-garment stage');
assert.equal(g.dressingPhase('composite'), 'finishing');
assert.equal(g.dressingPhase(null, g.NO_STAGE_DRESSING_AT), 'dressing');

// The phrase: the stylist's remarks only (what is happening is the one status line under the hairline), short, in
// every language, «ты» not «вы»; never a step of the status.
assert.equal(g.STAGE_LINES, undefined, 'no stage lines among the phrases: one status line');
const all = [...new Set(g.STYLIST_LINES)];
assert.ok(all.length >= 10 && all.length <= 25, `${all.length} lines`);
for (const line of all) {
  assert.ok(line.length <= 40, `«${line}» is short`);
  assert.ok(en[line] && zh[line], `«${line}» in EN and ZH`);
  assert.ok(!/(^|[^а-яё])(вы|вас|ваш[а-я]*)([^а-яё]|$)/i.test(line), `«${line}» says «ты»`);
  assert.ok(!/^(Отправляем фото|Примеряем|Последние штрихи)$/.test(line), `«${line}» is not a status`);
}
// Never the same twice in a row, wherever a look starts.
for (const seed of [0, 5, 4242]) {
  for (let step = 0; step < 60; step++) {
    assert.ok(g.STYLIST_LINES.includes(g.lineAt(step, seed)));
    assert.notEqual(g.lineAt(step, seed), g.lineAt(step + 1, seed), `${seed}/${step}`);
  }
}
assert.equal(g.lineSeed('job-1'), g.lineSeed('job-1'));

// The turntable: a beat long enough to read the phrase and mostly at rest; tables the native driver takes (strictly
// increasing), joining without a jump; one garment whole in the light, its neighbours a hint, the same for every look.
assert.ok(s.BEAT_MS >= 3500 && s.BEAT_MS <= 5000 && s.TURN_MS < s.BEAT_MS / 2);
for (let count = 1; count <= BOARD_MAX; count++) for (let index = 0; index < count; index++) {
  const table = s.ringTable(index, count, 180);
  table.input.forEach((value, k) => { if (k) assert.ok(value > table.input[k - 1], `${index}/${count}`); });
  assert.equal(table.input[0], 0); assert.equal(table.input.at(-1), count);
  for (const key of ['x', 'y', 'scale', 'opacity']) assert.ok(Math.abs(table[key][0] - table[key].at(-1)) < 1e-6, `${key} ${index}/${count}: the round joins`);
  for (let clock = 0; clock < count; clock++) {
    const at = table.input.indexOf(clock);
    const steps = Math.min((index - clock + count) % count, (clock - index + count) % count);
    if (!steps) assert.ok(table.opacity[at] === 1 && table.scale[at] === 1 && Math.abs(table.x[at]) < 1e-6, 'whole, in the middle');
    else assert.ok(table.opacity[at] <= 0.3, `a neighbour is a hint: ${table.opacity[at]}`);
  }
}
for (let count = 3; count <= BOARD_MAX; count++) {
  assert.deepEqual(s.ringPose(1, count, 180), s.ringPose(1, 3, 180), 'neighbours stand alike in every look');
  assert.ok(s.ringPose(1, count, 180).opacity > 0.12 && s.ringPose(1, count, 180).x === -s.ringPose(-1, count, 180).x);
}
assert.deepEqual([0, 1, 2, 3, -1].map(beat => s.frontAt(beat, 3)), [0, 1, 2, 0, 2]);
assert.ok(s.depthOf(0, 0, 4) > s.depthOf(1, 0, 4) && s.depthOf(3, 0, 4) === s.depthOf(1, 0, 4) && s.depthOf(1, 0, 4) > s.depthOf(2, 0, 4), 'the nearest on top');

// The whole look standing: every garment has its cell, inside the scene, none over another, on any phone and in the small frames.
for (const [width, height] of [[390, 540], [320, 330], [430, 620], [350, 260], [200, 230]]) for (let count = 1; count <= BOARD_MAX; count++) {
  const { cells, top } = s.standGrid(count, width, height);
  assert.equal(cells.length, count);
  for (const cell of cells) {
    assert.ok(cell.x >= -1e-6 && cell.x + cell.w <= width - 40 + 1e-6 && top + cell.y >= 0 && top + cell.y + cell.h <= height + 1e-6, `${width}×${height}/${count}`);
    for (const other of cells) if (other !== cell) assert.ok(cell.x + cell.w <= other.x + 1e-6 || other.x + other.w <= cell.x + 1e-6 || cell.y + cell.h <= other.y + 1e-6 || other.y + other.h <= cell.y + 1e-6);
  }
}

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

// How it is wired: everything on the native driver and no frame loop through React, still when out of sight or asked to
// be, the percent going on under reduced motion, every route the one scene, nothing of the older pictures left.
const stage = read('src/components/studio/DressingStage.tsx');
assert.match(stage, /Animated\.loop/);
assert.ok(!/requestAnimationFrame/.test(stage), 'no JS per frame');
assert.ok(s.BEAT_MS > 1000 && /const PERCENT_TICK_MS = 250;/.test(stage), 'React wakes for a beat and for the percent only');
assert.match(stage, /const NATIVE = Platform\.OS !== 'web'/);
assert.ok(!(stage.match(/useNativeDriver: (?!NATIVE)/g) || []).length, 'every animation on the native driver');
assert.match(stage, /const moving = running && !reduced/, 'reduced motion: one still frame of the whole look');
assert.match(stage, /if \(!moving\) \{ grid\.stopAnimation\(\); grid\.setValue\(1\)/);
assert.match(stage, /<Progress [^>]*running=\{running\}/, 'the percent goes on under reduced motion');
assert.ok(!/reanimated|react-native-skia/.test(stage));
assert.ok(!/photoUri/.test(stage), 'the person comes with the finished look, never before it');
const developing = read('src/components/studio/DevelopingImage.tsx');
assert.match(developing, /<MiniWait [^>]*running=\{active && !reduced && developing\}/);
assert.match(developing, /<DressingStage [\s\S]*?running=\{active && developing\} reduced=\{reduced\}/);
assert.ok(!/DotMatrix|dotField|skiaModule|GenerationPlaceholder|blurRadius|revealStrips|PercentPill|DressingLine/.test(developing));
for (const gone of ['DotMatrix.tsx', 'dotField.ts', 'GenerationPlaceholder.tsx']) assert.ok(!fs.existsSync(path.join(__dirname, '../src/components/studio', gone)), gone);
const view = read('src/components/studio/GenerationView.tsx');
assert.match(view, /<DressingStage [^>]*garments=\{garments\}/);
assert.match(view, /finished=\{done\} running=\{active && \(busy \|\| settling\)\}/);
// The window is the scene's, edge to edge, until the look stands; the flash covers all of it.
const window = read('src/components/GenerationStage.tsx');
assert.match(window, /garments=\{items\} immersive flash onFlash=\{onFlash\}/);
assert.match(window, /<Flash fire=\{flash\} \/>/);
assert.match(window, /backgroundColor: quiet \? c\.ground : c\.surface/);
assert.match(read('src/components/FittingRoom.tsx'), /<DressingStage [^>]*garments=\{pieces\} label=\{tryOnLine\(/);
console.log('PASS: waiting scene: real stages, phrases that never repeat, the turntable and the whole look, honest percent, wiring');
