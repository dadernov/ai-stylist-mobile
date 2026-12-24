// The generation picture as a runway (it replaced the dot matrix on 2026-11-11, the owner: «кастомную анимацию окна при
// генерации, которая подходит под подиум»), its line of remarks («фразы умные … их надо вернуть»), and the honest percent.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const g = require('../src/components/studio/generationLines.ts');
const p = require('../src/components/studio/generationProgress.ts');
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
assert.ok(g.VEIL.reading > g.VEIL.dressing && g.VEIL.dressing > g.VEIL.finishing, 'the light comes up stage by stage');

// The picture's line: the stylist's remarks only (what is happening is the one status line over the picture), short, in
// every language, «ты» not «вы»; never a step of the status.
assert.equal(g.STAGE_LINES, undefined, 'no stage lines in the picture: one status line, over it');
const all = [...new Set(g.STYLIST_LINES)];
assert.ok(all.length >= 10 && all.length <= 25, `${all.length} lines`);
for (const line of all) {
  assert.ok(line.length <= 40, `«${line}» is short`);
  assert.ok(en[line] && zh[line], `«${line}» in EN and ZH`);
  assert.ok(!/(^|[^а-яё])(вы|вас|ваш[а-я]*)([^а-яё]|$)/i.test(line), `«${line}» says «ты»`);
  assert.ok(!/^(Отправляем фото|Примеряем|Последние штрихи)$/.test(line), `«${line}» is not a status`);
}
// Never the same twice in a row, in any stage, through stage changes too; every line is a remark.
const groups = ['start', 'upload', 'queue', 'outfit', 'layers', 'composite'];
for (const seed of [0, 5, 4242]) for (const group of groups) {
  let last = '';
  for (let step = 0; step < 60; step++) {
    const line = g.lineAt(step, group, seed);
    assert.notEqual(line, last, `${group} ${step}`);
    assert.ok(g.STYLIST_LINES.includes(line));
    assert.equal(g.isStageStep(step), false);
    last = line;
  }
}
for (let step = 0; step < 20; step++) for (const from of groups) for (const to of groups) {
  if (from === to) continue;
  const next = g.nextStageStep(step);
  assert.ok(next > step);
  assert.notEqual(g.lineAt(step, from), g.lineAt(next, to), 'a new stage moves the remark on at once');
}
assert.ok(g.LINE_MS >= 4000 && g.LINE_MS <= 5000);
assert.equal(g.lineSeed('job-1'), g.lineSeed('job-1'));

// The garments going on: strictly increasing points (the native driver), back in the line before the loop ends, few and sized for the frame.
for (const count of [1, 2, 3, 5]) for (let i = 0; i < count; i++) {
  const range = g.travelRange(i, count);
  range.input.forEach((value, k) => { if (k) assert.ok(value > range.input[k - 1], `${i}/${count}`); });
  assert.equal(range.input[0], 0); assert.equal(range.input.at(-1), 1);
  assert.equal(range.move[0], range.move.at(-1)); assert.equal(range.opacity[0], range.opacity.at(-1));
}
for (const count of [1, 2, 3, 5]) {
  const pulse = g.arrivalPulse(count);
  pulse.input.forEach((value, k) => { if (k) assert.ok(value > pulse.input[k - 1], `pulse ${count}`); });
  assert.equal(pulse.output[0], pulse.output.at(-1), 'the loop joins without a jump');
}
for (const [width, count] of [[320, 7], [390, 3], [180, 2], [480, 1]]) {
  const row = g.thumbLayout(width, count);
  assert.ok(row.shown <= 5 && row.size >= 26 && row.size <= 44);
  assert.ok(row.left >= 0 && row.left * 2 + row.shown * row.size + (row.shown - 1) * row.gap <= width + 1e-6, `${width}: the line fits`);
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
assert.deepEqual(p.elapsedParts(1000, 1000 + 75000), { total: 75, minutes: 1, seconds: 15 });
assert.equal(p.elapsedParts(5000, 1000).total, 0);

// How it is wired: loops on the native driver and no frame loop through React, still when out of sight or asked to be,
// the line still under reduced motion, every route the one view, nothing of the dots left.
const stage = read('src/components/studio/DressingStage.tsx');
assert.match(stage, /Animated\.loop/);
assert.ok(!/requestAnimationFrame|setInterval\(\(\) => set(Now|Shown)/.test(stage), 'no JS per frame');
assert.match(stage, /const NATIVE = Platform\.OS !== 'web'/);
assert.ok(!(stage.match(/useNativeDriver: (?!NATIVE)/g) || []).length, 'every animation on the native driver');
assert.match(stage, /if \(!moving\) \{/, 'one still frame when neither running nor allowed to move');
assert.match(stage, /const cycling = running && !reduced/, 'reduced motion: no cycling');
assert.ok(!/reanimated|react-native-skia/.test(stage));
const developing = read('src/components/studio/DevelopingImage.tsx');
assert.match(developing, /running=\{active && !reduced && developing\}/);
assert.match(developing, /<DressingLine /);
assert.ok(!/DotMatrix|dotField|skiaModule|GenerationPlaceholder|blurRadius|revealStrips/.test(developing));
for (const gone of ['DotMatrix.tsx', 'dotField.ts', 'GenerationPlaceholder.tsx']) assert.ok(!fs.existsSync(path.join(__dirname, '../src/components/studio', gone)), gone);
assert.match(read('src/components/studio/GenerationView.tsx'), /garments=\{garments\}/);
assert.match(read('src/components/GenerationStage.tsx'), /garments=\{items\.map\(item => item\.imageUri\)\} flash/);
assert.match(read('src/components/FittingRoom.tsx'), /garments=\{pieces\.map\(item => item\.imageUri\)\}/);
console.log('PASS: generation runway — real stages, lines that never repeat, garments on the native driver, honest percent, wiring');
