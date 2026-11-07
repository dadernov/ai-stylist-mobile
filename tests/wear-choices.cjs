// The setup step asks only what each garment's own data allows, and the cards fit a small phone.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { wearChoices } = require('../src/domain/garmentOptions.ts');
const item = (id, category, section, traits) => ({ id, name: id, category, section, imageUri: 'x', traits });
const kinds = look => wearChoices(look).map(({ item, kind }) => `${item.id}:${kind}`);
const jeans = item('jeans', 'Джинсы', 'Низ');
assert.deepEqual(kinds([item('tee', 'Футболка', 'Верх'), jeans]), ['tee:tuck']);
assert.deepEqual(kinds([item('tee', 'Футболка', 'Верх')]), [], 'nothing to tuck into');
assert.deepEqual(kinds([item('shirt', 'Рубашка', 'Верх'), jeans]), ['shirt:fasten', 'shirt:tuck']);
// The photo decides, not the category: a zip hoodie fastens, a pullover or a closed-front jacket does not.
assert.deepEqual(kinds([item('zip', 'Худи', 'Верх', { opening: 'front' })]), ['zip:fasten']);
assert.deepEqual(kinds([item('pull', 'Худи', 'Верх', { opening: 'none' })]), []);
assert.deepEqual(kinds([item('anorak', 'Куртка', 'Верхняя одежда', { opening: 'none' })]), []);
assert.deepEqual(kinds([{ ...item('coat', 'Пальто', 'Верхняя одежда'), imageUri: undefined }]), [], 'no photo, no try-on, no question');

// No choices, no step: the dock starts such a look on the tap itself; the step stays for the rest and asks no name.
const read = file => fs.readFileSync(`${__dirname}/../src/${file}`, 'utf8');
const dock = read('components/GenerationDock.tsx');
assert.match(dock, /!wearChoices\(look\.items\)\.length && !warningsOf\(look\)\.length && canSend\(look\)/);
assert.ok(!/plainLook|namePlaceholder|onName/.test(dock), 'the step has no name field and no heart of its own');
// The results stay where the user is: «Образы» try on through the dock, the sheet or the detail gone first.
const favorites = read('screens/FavoritesScreen.tsx');
assert.match(favorites, /dock\.prepare\(present, preset\)/);
assert.match(favorites, /close\(\);\s*setTimeout\(\(\) => tryOn\(ids\), SHEET_CLOSE_MS\)/);
assert.match(favorites, /<GenerationHistory [^>]*onTryOn=\{tryOn\}/);
assert.ok(!/onTryOn\(open\.itemIds/.test(favorites), 'no detour through the fitting tab');
assert.match(read('components/GenerationHistory.tsx'), /close\(\);[\s\S]{0,200}setTimeout\(\(\) => onTryOn\(job\.itemIds, \{ options: job\.options, name \}\), SHEET_CLOSE_MS\)/);
// The fitting tab is the fitting room alone: the journal lives in «Образы».
assert.ok(!/GenerationHistory|tablist/.test(read('screens/FittingScreen.tsx')));
console.log('wear choices: ok');
