// «Подиум»: one rule for exit numbers everywhere (stage/exits.ts) and one plural rule (domain/plural.ts), and every
// place that counts try-ons using them: the runway, its result, the share card, the contact sheet, the journal, the pass.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const e = require('../src/components/stage/exits.ts');
const src = path.join(__dirname, '../src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');

const ok = (id, at) => ({ id, status: 'succeeded', createdAt: at, result: { imageUri: `file:///${id}.jpg` } });
// The journal is newest first; a failed, a retry and a running try-on among the finished ones; a finished one without
// its picture is no exit either.
const jobs = [
  { id: 'run2', status: 'pending', createdAt: 900 },
  { id: 'run1', status: 'pending', createdAt: 800 },
  ok('d', 500),
  { id: 'fail', status: 'failed', createdAt: 400 },
  ok('c', 300),
  { id: 'retry', status: 'retry', createdAt: 250 },
  { id: 'blank', status: 'succeeded', createdAt: 220, result: { imageUri: '' } },
  ok('tieNew', 200), ok('tieOld', 200),
  ok('a', 100)
];
const n = e.exitNumbers(jobs);
assert.deepEqual(['a', 'tieOld', 'tieNew', 'c', 'd'].map(id => n.get(id)), [1, 2, 3, 4, 5], 'oldest first; a tie: the later in the journal is the earlier exit');
assert.equal(n.has('fail') || n.has('retry') || n.has('blank') || n.has('run1'), false, 'only finished try-ons with a picture are exits');
assert.equal(e.exitCount(jobs), 5);
assert.equal(e.nextExit(jobs), 6, 'the next exit is the count plus one');
assert.equal(e.nextExit([]), 1);
assert.equal(e.jobNumber(jobs, 'c'), 4);
assert.equal(e.jobNumber(jobs, 'run1'), 6, 'a running try-on shows the number it will take');
assert.equal(e.jobNumber(jobs, 'run2'), 7, 'the next running one the number after it');
assert.equal(e.jobNumber(jobs, 'fail'), 0, 'a failed try-on has no number');
assert.equal(e.jobNumber(jobs, 'retry'), 0);
assert.equal(e.jobNumber(jobs, undefined), 0);
assert.equal(e.exitOfPicture(jobs, 'file:///c.jpg'), 4);
assert.equal(e.exitOfPicture(jobs, 'file:///gone.jpg'), 0);
assert.equal(e.exitText(4, jobs), '04');
assert.equal(e.exitText(0, jobs), '—');
// A failed try-on later on changes no number already shown.
assert.equal(e.exitNumbers([{ id: 'late', status: 'failed', createdAt: 1000 }, ...jobs]).get('d'), 5);

// One plural rule: Russian by its last digits, English and Chinese by exactly one.
const { plural, pluralForm } = require('../src/domain/plural.ts');
assert.deepEqual([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map(k => pluralForm(k, 'ru')), ['one', 'few', 'few', 'many', 'many', 'many', 'many', 'one', 'few', 'many', 'one', 'many']);
assert.deepEqual([0, 1, 2, 21, 101].map(k => pluralForm(k, 'en')), ['many', 'one', 'many', 'many', 'many'], '«21 pieces», never «21 piece»');
assert.deepEqual([1, 21].map(k => pluralForm(k, 'zh')), ['one', 'many']);
const forms = { one: '{count} вещь', few: '{count} вещи', many: '{count} вещей' };
assert.equal(plural(21, 'ru', forms), '{count} вещь');
assert.equal(plural(21, 'en', forms), '{count} вещей', 'English takes the key its «pieces» is under');
assert.equal(plural(1, 'en', forms), '{count} вещь');

// The wiring: every place that counts try-ons counts them by this rule; no copy of the old Russian-only plural is left.
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
for (const file of walk(src).filter(name => /\.tsx?$/.test(name))) assert.ok(!/\bruPlural\b/.test(fs.readFileSync(file, 'utf8')), `${file}: the one plural`);
assert.match(read('components/FittingRoom.tsx'), /jobNumber\(jobs, current\.id\)/);
// The exit number is the result's signature only: the runway's button says «Примерить · 3 вещи», not the next exit.
assert.ok(!/nextExit\(/.test(read('components/FittingRoom.tsx')), 'no next exit on the runway');
assert.match(read('components/SharePoster.tsx'), /exitOfPicture\(jobs, request\.uri\)/);
assert.match(read('components/GenerationHistory.tsx'), /jobNumber\(jobs, selected\.id\)/);
assert.match(read('screens/FavoritesScreen.tsx'), /exitNumbers\(jobs\)/);
assert.match(read('screens/ProfileScreen.tsx'), /exitCount\(jobs\)/, 'the pass shows the latest exit');
// A garment is never an exit; and since the second pass («сейчас как-то нагромождено всё») no «Вещь 07» label either:
// the big number behind the garment is the only number, «1 из 6» says where you are.
for (const file of ['components/wardrobe/Collection.tsx', 'screens/WardrobeScreen.tsx']) {
  assert.ok(!/t\('Выход \{n\}'/.test(read(file)), `${file}: garments are not exits`);
  assert.ok(!/t\('Вещь \{n\}'/.test(read(file)), `${file}: no «Вещь 07» label`);
}
// No paid try-on from one small icon: each icon that starts one asks first.
assert.match(read('components/GenerationHistory.tsx'), /label: t\('Примерить снова'\)[^}]*onPress: \(\) => confirm\.ask\(/);
assert.match(read('screens/FavoritesScreen.tsx'), /onPress: \(\) => confirm\.ask\(openItems\.map\(item => item\.name\), \(\) => tryOnLook\(open\), !openTryOn\)/);
console.log('PASS: exits — one numbering rule, one plural rule, used everywhere; no paid try-on from one icon');
