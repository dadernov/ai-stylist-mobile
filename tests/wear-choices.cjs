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
console.log('wear choices: ok');
