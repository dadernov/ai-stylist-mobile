// «Подобрать за меня»: whole looks from the wardrobe, a choice begun is kept and only completed, nothing the try-on cannot
// dress, looks already tried on come last. And the fitting room offers it instead of a dead button.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
}).outputText, filename);
const { picksFor, choiceIncomplete } = require('../src/domain/pickForMe.ts');
const { lookName } = require('../src/domain/lookName.ts');
const { newestHere } = require('../src/components/tryon/tryonScreen.ts');
const { boardGrid, NAME_HEIGHT, NAME_HEIGHT_TWO } = require('../src/components/board/board.ts');
const { planLeft } = require('../src/domain/plan.ts');

const item = (id, category, section, extra = {}) => ({ id, name: category, category, section, color: '#333333', season: 'Всесезон', imageUri: `file:///${id}.png`, ...extra });
const wardrobe = [item('tee', 'Футболка', 'Верх', { color: '#f4f4f4' }), item('knit', 'Свитер', 'Верх'), item('jeans', 'Джинсы', 'Низ', { color: '#3a5a8c' }), item('skirt', 'Юбка', 'Низ'),
  item('dress', 'Платье', 'Верх'), item('boots', 'Ботинки', 'Обувь'), item('coat', 'Пальто', 'Верхняя одежда'), item('nophoto', 'Рубашка', 'Верх', { imageUri: undefined })];
const by = id => wardrobe.find(one => one.id === id);
const day = { style: 'Кэжуал', event: 'Прогулка', temperature: 12 };
const has = (ids, test) => ids.some(id => test(by(id)));

const whole = picksFor(wardrobe, [], day);
assert.ok(whole.length >= 2, 'more than one look to leaf through');
for (const ids of whole) {
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!ids.includes('nophoto'), 'a garment without a photo cannot be tried on');
  assert.ok(ids.includes('dress') || (has(ids, one => one.section === 'Верх') && has(ids, one => one.section === 'Низ')), 'dressed whole');
}
for (const chosen of [['skirt'], ['knit'], ['boots'], ['coat'], ['tee', 'boots'], ['dress'], ['skirt', 'coat']]) {
  const looks = picksFor(wardrobe, chosen, day);
  assert.ok(looks.length, `${chosen} can be completed`);
  for (const ids of looks) {
    assert.deepEqual(ids.slice(0, chosen.length), chosen, 'what was chosen stays, first');
    assert.ok(ids.length > chosen.length);
    if (chosen.includes('dress')) assert.ok(!has(ids, one => one.section === 'Низ'), 'nothing under a dress');
    if (chosen.includes('skirt')) assert.ok(!ids.includes('dress') && !ids.includes('jeans'), 'one bottom');
    if (chosen.includes('tee')) assert.ok(ids.filter(id => by(id).section === 'Верх').length === 1, 'the top\'s place is taken');
  }
}
const first = whole[0];
const again = picksFor(wardrobe, [], day, [[...first].reverse()]);
assert.deepEqual([...again[again.length - 1]].sort(), [...first].sort(), 'a look tried on already comes last');
assert.deepEqual(picksFor([], [], day), []);
assert.deepEqual(picksFor([item('one', 'Футболка', 'Верх')], [], day), [], 'one garment is no look');

assert.equal(choiceIncomplete(wardrobe, []), true);
assert.equal(choiceIncomplete(wardrobe, ['tee', 'jeans']), true, 'shoes are still to choose');
assert.equal(choiceIncomplete(wardrobe, ['tee', 'jeans', 'boots']), false);
assert.equal(choiceIncomplete(wardrobe, ['dress', 'boots']), false);
assert.equal(choiceIncomplete([by('tee'), by('jeans')], ['tee', 'jeans']), false, 'no shoes in the wardrobe: nothing to add');

// A look of three pieces reads as a list, not «и … и …».
assert.equal(lookName([item('a', 'Блуза', 'Верх'), item('b', 'Жилет', 'Верх'), item('c', 'Брюки', 'Низ')], 'и').split(' и ').length, 2);
// The home's own try-on never takes the fitting tab.
assert.equal(newestHere([{ id: 'h', home: true }, { id: 'r' }])?.id, 'r');
assert.equal(newestHere([{ id: 'h', home: true }]), undefined);
// Board names: two lines where three cells share the row, one where two do.
assert.equal(boardGrid(5, 350, 400, { names: true }).cells[0].name.h, NAME_HEIGHT_TWO);
assert.equal(boardGrid(4, 350, 400, { names: true }).cells[0].name.h, NAME_HEIGHT);
const say = (key, vars) => key.replace(/\{(\w+)\}/g, (_, name) => vars[name]);
assert.deepEqual([21, 22, 5].map(remaining => planLeft({ remaining, credits: 25 }, say, 'ru')), ['Осталась 21 примерка из 25', 'Осталось 22 примерки из 25', 'Осталось 5 примерок из 25']);

const room = fs.readFileSync(path.join(__dirname, '../src/components/FittingRoom.tsx'), 'utf8');
assert.match(room, /!count && offer \? \{ label: t\('Подобрать за меня'\)/, 'nothing chosen: the button does something');
console.log('PASS: pick for me — whole looks, the choice kept, already tried last, names and limits in plain words');
