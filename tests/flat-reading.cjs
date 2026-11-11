// The flat picture's reading merged into the draft's analysis (src/domain/flatReading.ts).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: filename }).outputText, filename);
const { mergeFlatReading, categoryFitsSection, readFlatResponse, readingColourName } = require(path.join(__dirname, '../src/domain/flatReading.ts'));

const photo = {
  analysisId: 'a1', bgRemovedBase64: 'data:image/png;base64,cut', backgroundRemoved: true,
  category: 'Куртка', section: 'Верхняя одежда', needsReview: true, pattern: 'Однотонный',
  dominantColor: '#333333', palette: ['#333333'],
  warnings: ['Тип вещи определён неуверенно. Проверь предложенные варианты.', 'На фото человек: проверь цвет и тип вещи. Для точного анализа лучше отдельное фото одежды.']
};
const flat = { category: 'Худи', section: 'Верх', needsReview: false, pattern: 'Однотонный', dominantColor: '#2a3a5a', palette: ['#2a3a5a'], warnings: [] };

// The flat's reading wins; the photo's id and cut-out stay.
let merged = mergeFlatReading(photo, flat);
assert.equal(merged.category, 'Худи');
assert.equal(merged.needsReview, false);
assert.equal(merged.analysisId, 'a1');
assert.equal(merged.bgRemovedBase64, 'data:image/png;base64,cut');
assert.equal(merged.dominantColor, '#2a3a5a');
// The photo's doubt about its category is answered by the flat; its person warning stays.
assert.deepEqual(merged.warnings, ['На фото человек: проверь цвет и тип вещи. Для точного анализа лучше отдельное фото одежды.']);

// A background the photo could not remove keeps asking for review, and its warning stays.
const messy = { ...photo, backgroundRemoved: false, warnings: ['Фон не удалось надёжно отделить. Цвет может включать фон фотографии.'] };
merged = mergeFlatReading(messy, flat);
assert.equal(merged.needsReview, true);
assert.deepEqual(merged.warnings, ['Фон не удалось надёжно отделить. Цвет может включать фон фотографии.']);

// The flat's own doubts come through, once.
merged = mergeFlatReading(photo, { ...flat, needsReview: true, warnings: ['Тип вещи определён неуверенно. Проверь предложенные варианты.'] });
assert.equal(merged.needsReview, true);
assert.deepEqual(merged.warnings.filter(w => w.startsWith('Тип вещи')).length, 1);

// An empty flat palette never clears the photo's colour.
merged = mergeFlatReading(photo, { ...flat, dominantColor: null, palette: [] });
assert.equal(merged.dominantColor, '#333333');
assert.deepEqual(merged.palette, ['#333333']);

// A section set by hand keeps its kind of things.
assert.equal(categoryFitsSection('Худи', 'Верх', null), true);
assert.equal(categoryFitsSection('Худи', 'Верх', 'Верхняя одежда'), false);
assert.equal(categoryFitsSection('Куртка', 'Верхняя одежда', 'Верхняя одежда'), true);
assert.equal(categoryFitsSection('', 'Верх', null), false);

// A flat category skipped for a hand-set section takes its season and traits with it; colour and pattern still come.
const photoTraits = { ...photo, season: 'Демисезон', traits: { sleeves: 'long', opening: 'front' }, categoryCandidates: [{ category: 'Куртка', section: 'Верхняя одежда', score: 0.6 }] };
merged = mergeFlatReading(photoTraits, { ...flat, season: 'Круглый год', traits: { sleeves: 'long', opening: 'none' }, pattern: 'Полоска' }, { keepPhotoCategory: true });
assert.equal(merged.category, 'Куртка');
assert.equal(merged.section, 'Верхняя одежда');
assert.equal(merged.season, 'Демисезон');
assert.deepEqual(merged.traits, { sleeves: 'long', opening: 'front' });
assert.equal(merged.categoryCandidates[0].category, 'Куртка');
assert.equal(merged.needsReview, true);
assert.equal(merged.pattern, 'Полоска');
assert.equal(merged.dominantColor, '#2a3a5a');
// ...and the photo's doubt about its category stays, since nothing answered it.
assert.ok(merged.warnings.some(w => w.startsWith('Тип вещи')));

// The server's answer: an older one has no "checked" and counts as checked, as before.
assert.deepEqual(readFlatResponse({ image: 'data:image/png;base64,x' }), { image: 'data:image/png;base64,x', analysis: undefined, checked: true });
assert.equal(readFlatResponse({ image: 'x', checked: false }).checked, false);
assert.equal(readFlatResponse({ image: 'x', checked: true, analysis: { category: 'Худи' } }).analysis.category, 'Худи');
assert.equal(readFlatResponse({ image: 'x', analysis: { category: 7 } }).analysis, undefined);
assert.throws(() => readFlatResponse({}));
// The server's measure of the tidied flat comes with it (a broken one is dropped, snake_case from an older build read).
assert.deepEqual(readFlatResponse({ image: 'x', cutoutMeta: { w: 400, h: 600, fill: 0.62, rotatedDeg: -8, tidied: true } }).cutoutMeta, { w: 400, h: 600, fill: 0.62, rotatedDeg: -8, tidied: true });
assert.equal(readFlatResponse({ image: 'x', cutoutMeta: { w: 0, h: 600, fill: 0.6 } }).cutoutMeta, undefined);
assert.equal(readFlatResponse({ image: 'x', cutoutMeta: { w: 10, h: 20, fill: 0.5, rotated_deg: 12 } }).cutoutMeta.rotatedDeg, 12);
// A flat sent alongside /analyze for a category of no flat section: skipped, with nothing to show.
assert.deepEqual(readFlatResponse({ skipped: true, checked: false }), { image: '', checked: false, skipped: true });

// The colour name: the server's (colour head + pixels) when it gives one of the app's names, else the nearest by RGB.
const known = ['Белый', 'Черный', 'Синий деним', 'Серый'];
const closest = hex => (hex === '#111111' ? 'Черный' : 'Серый');
assert.equal(readingColourName({ colorName: 'Синий деним', dominantColor: '#111111' }, closest, known), 'Синий деним');
assert.equal(readingColourName({ dominantColor: '#111111' }, closest, known), 'Черный');
assert.equal(readingColourName({ colorName: 'Ультрамарин', dominantColor: '#111111' }, closest, known), 'Черный');
// A worn photo has no dominantColor, but the server may still name its colour.
assert.equal(readingColourName({ colorName: 'Белый', dominantColor: null }, closest, known), 'Белый');
assert.equal(readingColourName({ dominantColor: null }, closest, known), '');

// The flat's colour name wins (no cast, shadow or skin); without one the photo's stays.
merged = mergeFlatReading({ ...photo, colorName: 'Черный', colorConfidence: 0.5 }, { ...flat, colorName: 'Синий деним', colorConfidence: 0.8 });
assert.equal(merged.colorName, 'Синий деним');
assert.equal(merged.colorConfidence, 0.8);
merged = mergeFlatReading({ ...photo, colorName: 'Черный', colorConfidence: 0.5 }, flat);
assert.equal(merged.colorName, 'Черный');
assert.equal(merged.colorConfidence, 0.5);

console.log('PASS: the flat reading merges into the draft without losing the photo\'s own reasons or a hand-set section');
