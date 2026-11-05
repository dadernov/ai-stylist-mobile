// The one generation view: how long the reveal takes, which reveals are owed, nothing cropped, and that every window uses it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { createRevealLedger, placeholderFill, REVEAL_TOTAL_MS } = require('../src/components/studio/generationReveal.ts');
const { fitRect, pictureFit } = require('../src/components/studio/imageFit.ts');

assert.notEqual(placeholderFill(true), placeholderFill(false));

// The reveal lasts about a second and a half.
assert.ok(REVEAL_TOTAL_MS >= 1300 && REVEAL_TOTAL_MS <= 1700);

// Nothing cut off: a picture of a known shape fills exactly its own rect; a cover fit with a fixed frame is gone from every picture on screen.
const rect = fitRect(0.75, 300, 900);
assert.ok(Math.abs(rect.width / rect.height - 0.75) < 0.01);
assert.equal(pictureFit(undefined), 'contain');
assert.equal(pictureFit(null), 'contain');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]);
for (const file of walk(`${__dirname}/../src`).filter(name => name.endsWith('.tsx'))) {
  assert.ok(!/resizeMode="cover"|\? 'cover' :/.test(fs.readFileSync(file, 'utf8')), `${file} crops a picture`);
}

// The reveal is owed once per surface, wherever the look finished.
const ledger = createRevealLedger();
assert.equal(ledger.owes('old', 'full'), false, 'a look never seen running owes nothing');
ledger.track('a');
assert.equal(ledger.owes('a', 'full'), true);
assert.equal(ledger.owes('a', 'mini'), true);
ledger.settle('a', 'mini');
assert.equal(ledger.owes('a', 'mini'), false);
assert.equal(ledger.owes('a', 'full'), true, 'the corner playing it leaves the big view its own');
ledger.track('a');
assert.equal(ledger.owes('a', 'mini'), false, 'tracked again while running: what has played stays played');
ledger.forget('a');
assert.equal(ledger.owes('a', 'full'), false);

// Every window goes through the one view; the old ones are gone.
const read = file => fs.readFileSync(`${__dirname}/../src/components/${file}`, 'utf8');
for (const file of ['GenerationStage.tsx', 'onboarding/FirstLook.tsx']) assert.match(read(file), /<GenerationView/, file);
for (const file of ['GenerationDock.tsx', 'FittingRoom.tsx']) assert.match(read(file), /<DevelopingImage[^>]*revealKey=/, file);
assert.match(read('FittingRoom.tsx'), /<GenerationStatus/);
assert.ok(!/BusyVeil/.test(read('FittingRoom.tsx')), 'no veil of its own');
assert.ok(!/blurRadius/.test(read('GenerationDock.tsx')), 'no blur of its own in the corner');
console.log('PASS: generation view — reveal time, owed reveals, nothing cropped, one view in every window');
