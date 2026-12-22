// «Образ дня» harmony: Образы in two columns with a gentle parallax and the newest look as the hero; the wardrobe without
// its giant number, the choice «Примерить · N вещи» and «На тебе»; the full-bleed result; «Советы стилиста».
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
}).outputText, filename);
const src = path.join(__dirname, '../src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');

// --- Образы: the hero, then two columns of one row height; the right column starts lower and rises into line.
const c = require(path.join(src, 'components/contact/contact.ts'));
for (const width of [280, 350, 660]) {
  const g = c.gridGeometry(width);
  assert.equal(g.heroWidth, width, `${width}: the hero takes the whole content`);
  assert.ok(Math.abs(g.heroWidth / g.heroHeight - c.FRAME_ASPECT) < 0.01, `${width}: the hero is a try-on's portrait, not letterboxed`);
  assert.ok(g.cellWidth * 2 + c.GRID_GAP <= width, `${width}: two columns fit`);
  assert.ok(g.stagger > 0 && g.stagger < g.frameHeight / 2, `${width}: a gentle stagger`);
  assert.equal(g.travel, Math.round(g.stagger / c.PARALLAX), `${width}: in line after a short scroll`);
}
assert.deepEqual(c.gridRows(['h', 'a', 'b', 'c']), [['a', 'b'], ['c']], 'the hero leads; pairs after it');
assert.deepEqual(c.gridRows(['h']), [], 'one look: the hero alone');
const grid = read('components/contact/LooksGrid.tsx');
assert.match(grid, /Animated\.event\(\[\{ nativeEvent: \{ contentOffset: \{ y: scrollY \} \} \}\], \{ useNativeDriver: NATIVE \}\)/, 'the scroll drives the parallax natively');
assert.match(grid, /transform: \[\{ translateY: rise \}\]/, 'only a transform moves');
assert.match(grid, /getItemLayout/, 'rows of one height');

// --- The stylist's line: only what the look's judgement said; a problem is never hidden behind a compliment.
const s = require(path.join(src, 'components/stage/stylist.ts'));
assert.equal(s.stylistLine(null), null);
assert.equal(s.stylistLine({ reasons: [], problems: [], tips: [], criteria: [] }), null, 'nothing true to say: nothing');
assert.equal(s.stylistLine({ reasons: ['Кожанка добавляет слой.'], problems: ['Неполный образ: добавь обувь.'] }), 'Неполный образ: добавь обувь.');
assert.equal(s.stylistLine({ reasons: ['Кожанка добавляет слой.'], criteria: [{ key: 'colors', status: 'good', note: 'Цвета поддерживают друг друга.' }] }), 'Кожанка добавляет слой.');
assert.equal(s.stylistLine({ criteria: [{ key: 'weather', status: 'unknown', note: 'x' }, { key: 'colors', status: 'good', note: 'Спокойная нейтральная палитра.' }] }), 'Спокойная нейтральная палитра.');
const long = 'Очень длинная фраза стилиста, которая никак не помещается в одну короткую строку под образом. И ещё одно предложение.';
assert.ok(s.stylistLine({ reasons: [long] }).length < long.length, 'a long one is cut to its first sentence');
const facts = s.resultFacts({ reasons: ['Шёлк смягчает деним.'], criteria: [{ key: 'set', status: 'bad', note: 'Не хватает обуви.' }, { key: 'weather', status: 'good', note: 'Подходит для погоды.' }] });
assert.deepEqual(facts.problems, [], 'a result does not ask for more pieces');
assert.ok(!facts.criteria.some(one => one.key === 'set'));
assert.deepEqual(s.resultFacts({ reasons: [], criteria: [{ key: 'weather', status: 'bad', note: 'Холодно без куртки.' }] }).problems, ['Холодно без куртки.'], 'the weather\'s warning stays');
const line = read('components/stage/StylistLine.tsx');
assert.match(line, /tips\.get\(login\) === true/, 'off until turned on');
assert.match(line, /accountKey\(login, STYLIST_TIPS_KEY\)/, 'kept per account');
assert.match(read('components/stage/index.ts'), /export \{ StylistLine, useStylistTips/, 'home-daily takes it from the stage');
assert.match(read('screens/ProfileScreen.tsx'), /t\('Советы стилиста'\)[\s\S]*stylistTips\.setEnabled/, 'the switch in Profile');

// --- The choice for one try-on: the same rules in Примерка and Гардероб.
const { toggleChoice } = require(path.join(src, 'components/runway/choice.ts'));
const piece = (id, section, category) => ({ id, section, category, name: id, color: '', season: '', pattern: '', tags: [], imageUri: 'x' });
const W = [piece('shirt', 'Верх', 'Рубашка'), piece('tee', 'Верх', 'Футболка'), piece('jeans', 'Низ', 'Джинсы'), piece('skirt', 'Низ', 'Юбка'),
  piece('dress', 'Верх', 'Платье'), piece('heels', 'Обувь', 'Туфли'), piece('boots', 'Обувь', 'Ботинки')];
const by = id => W.find(one => one.id === id);
let pick = [];
for (const id of ['shirt', 'jeans', 'heels']) pick = toggleChoice(pick, by(id), W);
assert.deepEqual(pick, ['shirt', 'jeans', 'heels']);
assert.deepEqual(toggleChoice(pick, by('boots'), W), ['shirt', 'jeans', 'boots'], 'one pair of shoes');
assert.deepEqual(toggleChoice(pick, by('skirt'), W), ['shirt', 'heels', 'skirt'], 'one bottom');
assert.deepEqual(toggleChoice(pick, by('tee'), W), ['shirt', 'jeans', 'heels', 'tee'], 'tops layer');
assert.deepEqual(toggleChoice(pick, by('dress'), W), ['heels', 'dress'], 'a dress takes the top and the bottom');
assert.deepEqual(toggleChoice(pick, by('jeans'), W), ['shirt', 'heels'], 'a second tap takes it out');
assert.match(read('components/FittingRoom.tsx'), /toggleChoice\(previous, item, items\)/, 'Примерка chooses by the same rules');
const wardrobe = read('screens/WardrobeScreen.tsx');
assert.match(wardrobe, /toggleChoice\(previous, item, items\)/, 'Гардероб too');
assert.match(wardrobe, /dock\.prepare\(chosen\)/, 'the choice goes to the same try-on window, no job logic of its own');
const collection = read('components/wardrobe/Collection.tsx');
assert.ok(!/ExitNumber|formatExit/.test(collection), 'the wardrobe\'s giant number is gone for good');
assert.match(collection, /onLongPress=\{band\.d === 0 \? holdPlace : undefined\}/, 'a long press on the garment in the light chooses it');
assert.match(collection, /t\('Сбросить'\)[\s\S]*chooseLabel/, 'the bar: «Сбросить» and «Примерить · N вещи»');
assert.match(read('components/wardrobe/AllItemsSheet.tsx'), /accessibilityRole="checkbox"/, 'a check on each garment of «Все вещи»');
assert.match(read('components/wardrobe/OnYouStrip.tsx'), /job\.status === 'succeeded' && job\.result\?\.imageUri && job\.itemIds\.includes\(itemId\)/, '«На тебе»: finished try-ons with this garment');
assert.match(wardrobe, /<OnYouStrip /, 'on the garment\'s card');

// --- The result: full-bleed, no frame and no number, its four actions; the window the same.
const room = read('components/FittingRoom.tsx');
assert.ok(!/<ExitNumber|shadeCornerBottomLeftDark|flashGrey/.test(room), 'no number, no flash-grey frame');
assert.match(room, /<PhotoShade edge="bottom"/, 'a soft shade at the photo\'s foot');
assert.match(room, /<PhotoCompare before=\{!after\}/, '«До | После» lights what is shown');
for (const label of ["'В избранное'", "'Скачать'", "'Примерить снова'"]) assert.ok(room.includes(label), label);
assert.match(room, /<StylistLine facts=\{stylistFacts\}/, 'the stylist\'s line when the switch is on');
const windowStage = read('components/GenerationStage.tsx');
assert.match(windowStage, /radius=\{0\}/, 'the window\'s look has no rounded frame');
assert.match(windowStage, /<StylistLine facts=\{stylist\}/);
assert.ok(!/<ExitNumber/.test(read('components/contact/FrameStage.tsx').split('const text = bleed')[0]), 'the opened look is full-bleed too');
assert.match(read('components/contact/LookView.tsx'), /<FrameStage bleed /);

// --- One rhythm: every tab's title is StageTitle (28, 26 under 360).
for (const file of ['components/contact/RollFilter.tsx', 'components/FittingRoom.tsx', 'components/wardrobe/Collection.tsx']) {
  assert.match(read(file), /<StageTitle /, `${file}: the one title`);
  assert.ok(!/<StageTitle[^>]*size=\{/.test(read(file)), `${file}: its one size`);
}
console.log('PASS: home harmony — two columns with the hero, the stylist\'s line from data only, one choice rule, no number, the full-bleed result, one title');
