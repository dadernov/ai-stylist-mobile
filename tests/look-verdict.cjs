// One judgement of a look (2026-12-22 polish): the headline score, its verdict and the red dots come from assessLook
// together and can never disagree; the look of the day is chosen from the same scored ideas and never below 60%; a
// try-on is named the same in «Избранное» and «Примерки».
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { assessLook, buildLooks, verdictOf, PROBLEM_CEILING, wardrobeFix, wardrobeCanDress, EVENTS, STYLES } = require('../src/domain/outfits.ts');
const { pickDailyLook, qualifyingLooks, DAILY_MIN_PERCENT, scopeOf, restoreDailyLooks, skipDailyLook } = require('../src/domain/dailyLook.ts');
const { lookTitleOf } = require('../src/domain/lookName.ts');

// A seeded random wardrobe: every kind of garment, colour, pattern and season the app knows of.
let seed = 20261222;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = list => list[Math.floor(random() * list.length)];
const KINDS = { 'Верх': ['Футболка', 'Рубашка', 'Блуза', 'Свитер', 'Худи', 'Лонгслив', 'Топ', 'Водолазка', 'Платье', 'Сарафан', 'Кардиган'],
  'Низ': ['Джинсы', 'Брюки', 'Юбка', 'Мини-юбка', 'Шорты', 'Джоггеры', 'Колготки'], 'Обувь': ['Кеды', 'Кроссовки', 'Туфли', 'Лоферы', 'Ботинки', 'Сапоги', 'Сандалии'],
  'Верхняя одежда': ['Пуховик', 'Пальто', 'Тренч', 'Куртка', 'Пиджак', 'Парка'], 'Сумки': ['Сумка'] };
const COLOURS = ['Белый', 'Черный', 'Бежевый', 'Молочный', 'Синий деним', 'Красный', 'Зелёный', 'Жёлтый', 'Серый', 'Розовый'];
const PATTERNS = ['Однотонный', 'Однотонный', 'Полоска', 'Клетка', 'Принт'];
const SEASONS = ['Круглый год', 'Лето', 'Зима', 'Демисезон'];
let n = 0;
const garment = (section, category = pick(KINDS[section])) => ({ id: `g${++n}`, name: `${category} ${n}`, category, section, color: pick(COLOURS),
  pattern: pick(PATTERNS), season: pick(SEASONS), tags: [], imageUri: random() < 0.9 ? 'photo' : undefined });
const outfit = () => [garment('Верх'), ...(random() < 0.85 ? [garment('Низ')] : []), ...(random() < 0.85 ? [garment('Обувь')] : []),
  ...(random() < 0.5 ? [garment('Верхняя одежда')] : []), ...(random() < 0.3 ? [garment('Сумки')] : [])];
const situation = () => ({ style: pick(STYLES), event: pick(EVENTS), temperature: random() < 0.15 ? null : Math.round(random() * 50 - 20),
  precipitation: pick([null, null, 'rain', 'snow']) });

const verdicts = new Set();
// Half thrown together at random, half the best idea the rules find in a random wardrobe (so the good end of the scale is there too).
const proposed = context => {
  const wardrobe = Object.keys(KINDS).flatMap(section => Array.from({ length: section === 'Сумки' ? 1 : 3 }, () => garment(section)));
  const best = buildLooks(wardrobe, context.style, context.event, '', context.temperature, 'unspecified', false, { precipitation: context.precipitation, now: 0 })[0];
  return best ? best.itemIds.map(id => wardrobe.find(item => item.id === id)) : outfit();
};
for (let i = 0; i < 30; i++) {
  const context = situation();
  const items = i % 2 ? proposed(context) : outfit();
  const judged = assessLook(items, context);
  const label = `${items.map(item => item.category).join(' + ')} @ ${JSON.stringify(context)}: ${judged.percent}% ${judged.verdict} [${judged.problems.join(' | ')}]`;
  verdicts.add(judged.verdict);
  assert.ok(judged.percent >= 0 && judged.percent <= 100, label);
  assert.equal(judged.verdict, verdictOf(judged.percent), label);
  // «Отлично» or «Хорошо» never comes with a red dot; and a red dot never comes with them.
  if (judged.verdict === 'excellent' || judged.verdict === 'good') assert.deepEqual(judged.problems, [], label);
  if (judged.problems.length) assert.ok(judged.percent <= PROBLEM_CEILING && ['fair', 'weak'].includes(judged.verdict), label);
  // «С оговорками» or weaker always says why.
  if (judged.percent < 70) assert.ok(judged.problems.length > 0, label);
  // The same look judged again: the same words (nothing random inside).
  assert.deepEqual(assessLook(items, context), judged);
  // A missing photo is a note, never a fit problem.
  assert.ok(!judged.problems.some(text => text.includes('нет фото')), label);
}
assert.ok(verdicts.size >= 3, `the 30 outfits span the scale: ${[...verdicts]}`);

// The audit's look (i08b): heels with jeans for a date was «91% Отлично подходит» under a red-dot «разных регистров».
{
  const it = (id, name, category, section, color) => ({ id, name, category, section, color, pattern: 'Однотонный', season: 'Круглый год', imageUri: 'photo' });
  const look = [it('s', 'Шёлковая рубашка', 'Рубашка', 'Верх', 'Молочный'), it('j', 'Голубые джинсы', 'Джинсы', 'Низ', 'Голубой'),
    it('h', 'Туфли на шпильке', 'Туфли', 'Обувь', 'Черный'), it('k', 'Кожаная куртка', 'Куртка', 'Верхняя одежда', 'Черный')];
  const judged = assessLook(look, { style: 'Кэжуал', event: 'Свидание', temperature: 19, precipitation: null });
  assert.ok(judged.problems.some(text => text.includes('разных регистров')));
  assert.equal(judged.verdict, 'fair', `${judged.percent}%: the red dot and «с оговорками» together`);
}

// The ideas rank by the same score the card shows.
{
  const wardrobe = [garment('Верх', 'Рубашка'), garment('Верх', 'Футболка'), garment('Верх', 'Свитер'), garment('Низ', 'Джинсы'), garment('Низ', 'Брюки'),
    garment('Обувь', 'Кеды'), garment('Обувь', 'Ботинки'), garment('Верхняя одежда', 'Пальто'), garment('Сумки')];
  wardrobe.forEach(item => { item.imageUri = 'photo'; item.pattern = 'Однотонный'; item.season = 'Круглый год'; });
  for (const context of [{ style: 'Кэжуал', event: 'Прогулка', temperature: 4, precipitation: 'rain' }, { style: 'Офисный', event: 'Работа', temperature: 18, precipitation: null }]) {
    const looks = buildLooks(wardrobe, context.style, context.event, '', context.temperature, 'unspecified', false, { precipitation: context.precipitation });
    assert.ok(looks.length);
    for (const look of looks) {
      const pieces = look.itemIds.map(id => wardrobe.find(item => item.id === id));
      assert.equal(look.matchPercent, assessLook(pieces, context).percent, 'buildLooks scores with assessLook');
    }
  }
}

// The look of the day: only looks that fit (≥ 60%), per occasion, and it re-picks when today's look stops fitting.
{
  const items = ['a', 'b', 'c', 'j', 's'].map(id => ({ id, name: id, category: id, section: id === 'j' ? 'Низ' : id === 's' ? 'Обувь' : 'Верх' }));
  const looks = [{ id: 'A', itemIds: ['a', 'j', 's'], matchPercent: 82 }, { id: 'B', itemIds: ['b', 'j', 's'], matchPercent: 61 },
    { id: 'C', itemIds: ['c', 'j', 's'], matchPercent: 59 }, { id: 'D', itemIds: ['c'], matchPercent: 90 }];
  assert.deepEqual(qualifyingLooks(looks).map(look => look.id), ['A', 'B'], `never below ${DAILY_MIN_PERCENT}%, never one piece`);
  const day = '2026-12-22';
  const work = pickDailyLook(qualifyingLooks(looks), items, null, day, [], { event: 'Работа', style: 'Офисный' });
  assert.ok(['A', 'B'].includes(work.lookId));
  assert.deepEqual(scopeOf(work), { event: 'Работа', style: 'Офисный' });
  assert.equal(pickDailyLook(qualifyingLooks(looks), items, work, day, [], { event: 'Работа', style: 'Офисный', fits: () => true }), work, 'holds all day while it fits');
  const walk = pickDailyLook(qualifyingLooks(looks), items, work, day, [], { event: 'Прогулка', style: 'Кэжуал' });
  assert.equal(walk.event, 'Прогулка', 'another occasion: its own look of the day');
  const colder = pickDailyLook([looks[1]], items, { ...work, lookId: 'A', itemIds: ['a', 'j', 's'] }, day, [], { event: 'Работа', style: 'Офисный', fits: ids => ids[0] !== 'a' });
  assert.equal(colder.lookId, 'B', 'today\'s look stopped fitting: another one');
  // A look of the day already made on the person today stays the look of the day («пусть показывается он, а не вещи из него»).
  const made = { event: 'Прогулка', style: 'Кэжуал', fits: () => false, keep: ids => ids.join() === work.itemIds.join() };
  assert.equal(pickDailyLook(qualifyingLooks(looks), items, work, day, [], made), work, 'another occasion or weather does not take the made look away');
  assert.notEqual(pickDailyLook(qualifyingLooks(looks), items, work, '2026-12-23', [], made).day, day, 'a new day has a look of its own');
  assert.notDeepEqual(pickDailyLook(qualifyingLooks(looks), items.filter(item => item.id !== work.itemIds[0]), work, day, [], made).itemIds, work.itemIds, 'a garment of it deleted: another look');
  assert.notEqual(pickDailyLook(qualifyingLooks(looks), items, skipDailyLook(work, 'x'), day, [], made).event, 'Работа', 'put aside, it is not kept');
  const none = pickDailyLook([], items, null, day, [], { event: 'Работа', style: 'Офисный' });
  assert.equal(none.lookId, '', 'nothing fits: no look of the day');
  // An old record (before the occasion was kept) reads as the old fixed occasion.
  assert.deepEqual(scopeOf({ day, lookId: 'x', itemIds: [], skipped: [], temperature: null }), { event: 'Прогулка', style: 'Кэжуал' });
  const skipped = skipDailyLook(work, 'core');
  assert.deepEqual(restoreDailyLooks(skipped).skipped, []);
}

// Why there is no look of the day, and the closest fix.
{
  const dress = { id: 'dress', name: 'Зелёное платье', category: 'Платье', section: 'Верх', color: 'Зелёный', season: 'Лето', imageUri: 'photo' };
  const heels = { id: 'heels', name: 'Туфли', category: 'Туфли', section: 'Обувь', color: 'Черный', imageUri: 'photo' };
  const snow = { style: 'Кэжуал', event: 'Работа', temperature: -3, precipitation: 'snow' };
  assert.ok(wardrobeCanDress([dress]));
  assert.ok(!wardrobeCanDress([heels]));
  assert.ok(!wardrobeCanDress([{ ...dress, id: 'tee', category: 'Футболка' }]), 'a top alone is no look');
  assert.equal(wardrobeFix([dress, heels], snow), 'Добавь тёплую верхнюю одежду');
  const coat = { id: 'coat', name: 'Пуховик', category: 'Пуховик', section: 'Верхняя одежда', season: 'Зима', imageUri: 'photo' };
  assert.equal(wardrobeFix([dress, heels, coat], snow), 'Добавь брюки или плотные колготки');
  // The first-run frame (b08): a summer dress alone in the snow is no idea at all.
  const looks = buildLooks([dress], 'Кэжуал', 'Работа', '', -3, 'female', false, { precipitation: 'snow' });
  assert.ok(looks.every(look => look.matchPercent < 45), 'shown nowhere: below the ideas\' floor');
}

// The closest fix is the one piece that gives a whole look scored high enough, found by scoring the ideas piece by piece.
{
  const { closestFix } = require('../src/domain/outfits.ts');
  const it = (id, name, category, section, color, season = 'Круглый год') => ({ id, name, category, section, color, pattern: 'Однотонный', season, tags: [], imageUri: 'photo' });
  const demo = [it('1', 'Шёлковая рубашка', 'Рубашка', 'Верх', 'Молочный'), it('2', 'Кожаная куртка', 'Куртка', 'Верхняя одежда', 'Черный'),
    it('3', 'Изумрудное платье', 'Платье', 'Платья', 'Зеленый'), it('5', 'Голубые джинсы', 'Джинсы', 'Низ', 'Голубой'),
    it('7', 'Туфли на шпильке', 'Туфли', 'Обувь', 'Черный'), it('8', 'Чёрная сумка', 'Сумка', 'Сумки', 'Черный')];
  const snow = { style: 'Кэжуал', event: 'Прогулка', temperature: -3, precipitation: 'snow' };
  // Heels in the snow, a leather jacket at −3°: every look is off the weather, so «Слабое совпадение» and no look of the day.
  const looks = buildLooks(demo, 'Кэжуал', 'Прогулка', '', -3, 'female', false, { precipitation: 'snow' });
  assert.ok(looks.every(look => look.matchPercent < DAILY_MIN_PERCENT), looks.map(look => look.matchPercent).join(','));
  assert.equal(closestFix(demo, snow, DAILY_MIN_PERCENT, 'female'), 'Добавь ботинки или сапоги');
  // A dress of the old «Платья» section is a dress like any other: it is offered, and named as the look's core.
  assert.ok(buildLooks(demo, 'Кэжуал', 'Свидание', '', 19, 'female').some(look => look.itemIds.includes('3')));
  // Only a whole look counts: a coat alone is no answer for a wardrobe with nothing to wear under it.
  const onlyDress = [it('d', 'Зеленое платье', 'Платье', 'Платья', 'Зеленый', 'Лето')];
  assert.equal(closestFix(onlyDress, { style: 'Кэжуал', event: 'Работа', temperature: -3, precipitation: 'snow' }, 45, 'female'), 'Добавь брюки или плотные колготки');
  assert.match(closestFix(onlyDress, { style: 'Кэжуал', event: 'Работа', temperature: 22, precipitation: null }, 80, 'female') || '', /обувь/, 'a warm day: only the shoes are missing');
}

// One name for a try-on: «Шёлковая рубашка + Голубые джинсы» reads the same in «Избранное» and in «Примерки».
{
  const shirt = { id: 's', name: 'Шёлковая рубашка', category: 'Рубашка', section: 'Верх' };
  const jeans = { id: 'j', name: 'Голубые джинсы', category: 'Джинсы', section: 'Низ' };
  const bag = { id: 'b', name: 'Чёрная сумка', category: 'Сумка', section: 'Сумки' };
  assert.equal(lookTitleOf('Шёлковая рубашка + Голубые джинсы', [shirt, jeans], 'и').title, 'Шёлковая рубашка и голубые джинсы');
  assert.equal(lookTitleOf('Голубые джинсы + Шёлковая рубашка + Чёрная сумка', [shirt, jeans, bag], 'и').title, 'Шёлковая рубашка и голубые джинсы', 'any order');
  assert.equal(lookTitleOf('Шёлковая рубашка + Голубые джинсы', [shirt], 'и', [{ name: 'Голубые джинсы' }]).title, 'Шёлковая рубашка', 'a piece gone from the wardrobe');
  assert.equal(lookTitleOf('Рубашка и джинсы', [shirt, jeans], 'и').title, 'Рубашка и джинсы', 'a name of its own stays');
  assert.equal(lookTitleOf('', [shirt, jeans], 'and').title, 'Шёлковая рубашка and голубые джинсы');
  const screens = ['src/screens/FavoritesScreen.tsx', 'src/components/GenerationHistory.tsx', 'src/components/ResultKit.tsx'].map(file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
  assert.match(screens[0], /lookTitleOf\(/);
  assert.match(screens[1], /coverLines\(/);
  assert.match(screens[2], /return lookTitleOf\(name, pieces, and, garments\)/);
}

// The ideas screen: «Следующий» hides nothing, «Не предлагать» lives in the card, the stylist's failure is said quietly.
{
  const screen = fs.readFileSync(path.join(__dirname, '../src/screens/RecommendationsScreen.tsx'), 'utf8');
  // The feed's cards: «Следующий» brings the next idea up when there is another (components/daily/IdeaCard).
  assert.match(screen, /onNext=\{cards\.length > 1 \? \(\) => showNext\(card\) : undefined\}/);
  assert.match(fs.readFileSync(path.join(__dirname, '../src/components/daily/IdeaCard.tsx'), 'utf8'), /skipLabel=\{onNext \? t\(narrow \? 'Дальше' : 'Следующий'\) : undefined\}/);
  assert.ok(!/onSkip=\{skipFocused\}/.test(screen), 'the stage\'s second button no longer hides');
  assert.match(screen, /onPress=\{hide\} style=\{styles\.never\}>\s*<Text[^\n]*\{t\('Не предлагать'\)\}/);
  assert.match(screen, /Стилист сейчас недоступен — это подбор по правилам/);
  assert.ok(!/Добавь вещи или выбери другой повод/.test(screen), 'no «Добавь вещи» while the wardrobe has a top and a bottom');
  assert.ok(!/Температура подставлена автоматически/.test(screen));
}
console.log('PASS: one judgement of a look (30 random outfits), the look of the day ≥ 60% per occasion with its fix, one name for a try-on, the ideas\' buttons');
