// How many looks there are, and one plural rule (domain/plural.ts).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { finishedLooks } = require('../src/domain/finishedLooks.ts');
const src = path.join(__dirname, '../src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');

const ok = (id, at) => ({ id, status: 'succeeded', createdAt: at, result: { imageUri: `file:///${id}.jpg` } });
// A failed, a retry and a running try-on among the finished ones; a finished one without
// its picture is no look either.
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
assert.equal(finishedLooks(jobs), 5, 'only finished try-ons with a picture');
assert.equal(finishedLooks([]), 0);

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
assert.match(read('screens/ProfileScreen.tsx'), /finishedLooks\(jobs\)/);
// The owner (2026-12-22): «уйти от терминологии "выходы". пусть будут образы»: no exit numbers anywhere.
for (const file of walk(src).filter(name => /\.tsx?$/.test(name))) assert.ok(!/t\(\s*['"`][^'"`]*(Выход \{|подиум)/i.test(fs.readFileSync(file, 'utf8')), `${file}: no exits, no runway`);
// No paid try-on from one small icon: each icon that starts one asks first.
assert.match(read('components/GenerationHistory.tsx'), /label: t\('Примерить снова'\)[^}]*onPress: \(\) => confirm\.ask\(/);
assert.match(read('screens/FavoritesScreen.tsx'), /onPress: \(\) => confirm\.ask\(openItems\.map\(item => item\.name\), \(\) => tryOnLook\(open\), !openTryOn\)/);
console.log('PASS: looks counted once, one plural rule, no exits in the words, no paid try-on from one icon');
