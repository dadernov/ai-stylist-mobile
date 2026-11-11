// The piece the stylist's line names (src/domain/namedPiece.ts): the board's red dot.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { namedPiece, stemOf } = require('../src/domain/namedPiece.ts');

const piece = (id, name, category) => ({ id, name, category });
const blazer = piece('blazer', 'Горчичный жакет', 'Жакет'), shirt = piece('shirt', 'Шёлковая рубашка', 'Рубашка');
const jeans = piece('jeans', 'Голубые джинсы', 'Джинсы'), heels = piece('heels', 'Чёрные лодочки', 'Туфли'), bag = piece('bag', 'Чёрная сумка', 'Сумка');
const look = [blazer, shirt, jeans, heels, bag];

// Russian endings: the name meets its inflected forms; Latin plurals; ё is е.
assert.equal(stemOf('куртку'), stemOf('куртка'));
assert.equal(stemOf('горчичную'), stemOf('Горчичный'));
assert.equal(stemOf('джинсах'), stemOf('джинсы'));
assert.equal(stemOf('Чёрные'), stemOf('черная'));
assert.equal(stemOf('dresses'), stemOf('dress'));
assert.equal(stemOf('Jeans'), 'jean');

// The title first: its accent names the piece («Горчичный акцент» → the mustard blazer), though the why names two.
assert.equal(namedPiece(look, 'Горчичный акцент.', 'Шёлковая рубашка под горчичный жакет даёт мягкий, тёплый контраст.'), 'blazer');
// A whole name in the title wins over a category word; case and endings do not matter.
assert.equal(namedPiece(look, 'Голубые джинсы и жакет', ''), 'jeans');
assert.equal(namedPiece(look, 'Всё ради сумки', 'Лодочки собирают образ.'), 'bag', 'the category word in the title');
// Nothing in the title: the why, the longest whole name there.
assert.equal(namedPiece(look, 'Слои на холод.', 'Шёлковую рубашку прячем под жакет, к ней голубые джинсы.'), 'shirt');
assert.equal(namedPiece(look, 'Слои на холод.', 'Лодочки удлиняют ноги.'), null, '«лодочки» is a word of the name, not the whole name nor a category');
assert.equal(namedPiece(look, 'Слои на холод.', 'Туфли удлиняют ноги.'), 'heels');
// A tie says nothing (two black pieces), and nothing named says nothing.
assert.equal(namedPiece(look, 'Чёрное и чёрное', ''), null);
assert.equal(namedPiece(look, 'Просто и ясно', 'На каждый день.'), null);
assert.equal(namedPiece([blazer], 'Горчичный жакет', ''), null, 'one piece alone needs no dot');
// The interface's language: the category's own word in English, a Chinese name as it is.
assert.equal(namedPiece(look, 'Denim day', 'The jeans carry it.', p => [p.category, { Джинсы: 'Jeans' }[p.category] || '']), 'jeans');
assert.equal(namedPiece([piece('a', '白衬衫', 'Рубашка'), piece('b', '黑色长裤', 'Брюки')], '白衬衫的清爽', ''), 'a');
console.log('PASS: the named piece is found in the stylist\'s title, then its why: names, then category words, the longest');
