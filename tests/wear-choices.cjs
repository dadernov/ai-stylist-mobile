// The setup step asks only what each garment's own data allows, and the cards fit a small phone.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { piecesMissing, wearChoices } = require('../src/domain/garmentOptions.ts');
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
assert.match(favorites, /dock\.prepare\(present, \{ \.\.\.preset, itemIds: ids \}\)/);
assert.match(favorites, /close\(\);\s*setTimeout\(\(\) => tryOn\(ids\), SHEET_CLOSE_MS\)/);
assert.match(favorites, /<GenerationHistory [^>]*onTryOn=\{tryOn\}/);
assert.ok(!/onTryOn\(open\.itemIds/.test(favorites), 'no detour through the fitting tab');
assert.match(read('components/GenerationHistory.tsx'), /close\(\);[\s\S]{0,200}setTimeout\(\(\) => onTryOn\(job\.itemIds, \{ options: job\.options, name \}\), SHEET_CLOSE_MS\)/);
// The fitting tab is the fitting room alone: the journal lives in «Образы».
assert.ok(!/GenerationHistory|tablist/.test(read('screens/FittingScreen.tsx')));
// A saved look with a piece deleted since is never paid for at once under its old name: the setup step shows what is left.
assert.equal(piecesMissing(['a', 'b'], [{ id: 'a' }]), true);
assert.equal(piecesMissing(['a', 'b'], [{ id: 'b' }, { id: 'a' }]), false);
assert.equal(piecesMissing(undefined, [{ id: 'a' }]), false, 'a fresh pick has nothing to miss');
assert.match(dock, /const missing = Boolean\(preset\?\.missing\) \|\| piecesMissing\(preset\?\.itemIds, garments\);/);
assert.match(dock, /name: missing \? '' : preset\?\.name \|\| '', missing[ ,]/, 'the old name goes with the missing piece');
assert.match(dock, /look\.missing \? t\('Некоторых вещей из этого образа уже нет в гардеробе\.'\) : null/, 'a warning, so begin opens the step');
assert.match(dock, /prepare\(garments, \{ options, name, missing[ ,][^}]*\}\)/, 'kept when the consent is asked again');
// Every caller that tries a saved look again hands over the look's own ids.
assert.match(read('components/FittingRoom.tsx'), /dock\.prepare\(present, \{ options: job\.options, name, itemIds: job\.itemIds \}\)/);
assert.match(favorites, /const ids = look\.itemIds;\s*close\(\);/, 'the favourite\'s ids, gone pieces included');
assert.match(read('components/GenerationHistory.tsx'), /onTryOn\(job\.itemIds,/);
console.log('wear choices: ok');
