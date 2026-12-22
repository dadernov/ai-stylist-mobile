// «Что надеть сегодня»: one look a day, stable through it; and nothing in the hero may start a paid try-on by itself.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { decodeDailyLook, dayPart, greetingName, localDay, pickDailyLook, skipDailyLook } = require('../src/domain/dailyLook.ts');
const { lookCore } = require('../src/domain/outfits.ts');
const item = (id, section) => ({ id, name: id, category: id, section, color: 'Белый', pattern: 'Однотонный', season: 'Круглый год', tags: [], imageUri: 'photo' });
const items = [item('a', 'Верх'), item('b', 'Верх'), item('c', 'Верх'), item('d', 'Верх'), item('j', 'Низ'), item('s', 'Обувь')];
const look = (id, temperature = 5) => ({ id, itemIds: [id, 'j', 's'], temperature });
const looks = [look('a'), look('b'), look('c'), look('d')];
const day = '2026-11-01';
const dates = Array.from({ length: 28 }, (_, d) => `2026-11-${String(d + 1).padStart(2, '0')}`);

assert.equal(localDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
assert.deepEqual([4, 5, 11, 12, 17, 18, 22, 23].map(dayPart), ['night', 'morning', 'morning', 'day', 'day', 'evening', 'evening', 'night']);
assert.equal(greetingName('Анна Петрова', 'anna'), 'Анна');
assert.equal(greetingName('anna', 'anna'), '');
assert.equal(greetingName('a@b.c', 'x'), '');
assert.equal(greetingName(undefined, 'x'), '');

// The same day and the same record: the same look, however the weather reorders the candidates.
const first = pickDailyLook(looks, items, null, day);
assert.ok(first.lookId);
assert.equal(first.temperature, 5);
assert.equal(pickDailyLook([...looks].reverse().map(l => look(l.id, 20)), items, first, day), first);
assert.equal(pickDailyLook([], items, first, day), first, 'the look holds with no candidates at all');
// Only the top of the list is offered, and the date varies it.
const picks = dates.map(date => pickDailyLook(looks, items, null, date).lookId);
assert.ok(!picks.includes('d'));
assert.ok(new Set(picks).size > 1, 'the date varies the look');
// A new day chooses anew and forgets what was skipped.
const skippedYesterday = skipDailyLook(first, lookCore([items[0], items[4]]));
assert.deepEqual(pickDailyLook(looks, items, skippedYesterday, '2026-11-02').skipped, []);
// A piece that left the wardrobe releases the look.
const gone = items.filter(entry => entry.id !== first.itemIds[0]);
assert.notEqual(pickDailyLook(looks, gone, first, day).lookId, first.lookId);

// Skipping moves on, is remembered, and ends in «nothing left», not in a repeat.
let record = first; const seen = new Set();
for (let n = 0; n < 5; n++) {
  record = pickDailyLook(looks, items, record, day);
  if (!record.lookId) break;
  assert.ok(!seen.has(record.lookId), 'a skipped look never returns the same day');
  seen.add(record.lookId);
  record = skipDailyLook(record, lookCore(record.itemIds.map(id => items.find(entry => entry.id === id))));
}
assert.equal(seen.size, 4);
assert.equal(record.lookId, '');
assert.equal(record.skipped.length, 4);
assert.equal(pickDailyLook(looks, items, record, day), record, 'an exhausted day stays as it is: nothing to save again');
assert.equal(decodeDailyLook(JSON.parse(JSON.stringify(record))).skipped.length, 4);

// Dismissed looks wait until nothing else is left.
const core = id => lookCore([items.find(entry => entry.id === id), items[4]]);
assert.equal(pickDailyLook([look('a'), look('b')], items, null, day, [core('a')]).lookId, 'b');
assert.equal(pickDailyLook([look('a')], items, null, day, [core('a')]).lookId, 'a');

// Too few things: no look, one garment is not an outfit.
assert.equal(pickDailyLook([], [], null, day).lookId, '');
assert.equal(pickDailyLook([{ id: 'one', itemIds: ['a'] }], items, null, day).lookId, '');
// No weather: still a look.
assert.equal(pickDailyLook([look('a', null)], items, null, day).temperature, null);

for (const bad of [null, 3, {}, { day, lookId: 1, itemIds: [], skipped: [] }, { day, lookId: 'x', itemIds: [1], skipped: [] }]) assert.equal(decodeDailyLook(bad), null);

// Every try-on costs money: the hero reaches the try-on only through its button, and never the generation itself.
const hero = fs.readFileSync(path.join(__dirname, '../src/components/DailyLookHero.tsx'), 'utf8');
assert.ok(!/useTryOnJobs|useGenerationDock|store\.start|tryOnJobs/.test(hero), 'the hero must not touch the try-on machinery');
assert.equal([...hero.matchAll(/\bonTryOn\(/g)].length, 1, 'one call of onTryOn');
assert.match(hero, /return \{ state, now, settled, look, info, selection: shown, tryOn, saved, skip, fix, fixAdds, restore \}/, 'the hook hands its one way to the try-on to the screen');
assert.match(fs.readFileSync(path.join(__dirname, '../src/screens/RecommendationsScreen.tsx'), 'utf8'), /daily\.tryOn\(\)/, 'and the screen\'s «Примерить выход 01» uses it');
console.log('daily-look ok');

// «Обложка»: the look of the day is the cover of the Ideas screen.
{
  const { factSize, formatDegrees, FACT_GAP, FACT_MIN, FACT_MAX } = require('../src/components/studio/coverFacts.ts');
  assert.equal(formatDegrees(12), '+12°');
  assert.equal(formatDegrees(-3), '–3°', 'the face has no minus sign: an en dash stands in');
  assert.equal(formatDegrees(0), '0°');
  // The two facts stay on one line from the narrowest phone up, in every language: checked against the font's own
  // advance widths (Noto Serif Display Light, measured with fontTools) of the widest dates and temperatures.
  const measured = { '10 ноября': 4.843, '30 сентября': 5.791, 'November 10': 6.194, 'September 30': 6.277, '12月31日': 4.236, '+28°': 2.077, '–28°': 2.018 };
  for (const width of [288, 320, 343, 358, 398, 688]) for (const date of ['10 ноября', '30 сентября', 'November 10', 'September 30', '12月31日']) for (const degrees of ['+28°', '–28°']) {
    const size = factSize(width, [date, degrees]);
    assert.ok(size >= FACT_MIN && size <= FACT_MAX, `${size}`);
    assert.ok(size * (measured[date] + measured[degrees]) + FACT_GAP <= width, `«${date}» and «${degrees}» at ${size}px overflow ${width}px`);
  }
  assert.ok(factSize(358, ['10 ноября', '+12°']) >= 40, 'large on a usual phone');
  assert.ok(factSize(288, ['10 ноября']) <= 38, 'never larger than about the title on a narrow phone');
  assert.ok(factSize(358, ['10 ноября']) >= factSize(358, ['10 ноября', '+12°']), 'the date alone is no smaller');

  // The owner (2026-11-11): «образ дня запихни в маленькое окно». The look of the day has its own small window above the
  // line-up (DailyCard: a thumbnail, its name, «Примерить»; the row opens its card); the line-up is the occasion's ideas.
  const screen = fs.readFileSync(path.join(__dirname, '../src/screens/RecommendationsScreen.tsx'), 'utf8');
  assert.match(screen, /<DailyCard items=\{dailyReady/);
  assert.match(screen, /onOpen=\{\(\) => openExit\(DAILY\)\}/);
  assert.ok(!/key: DAILY, kind: 'look'/.test(screen), 'the look of the day is no exit of the line-up');
  assert.match(screen, /<LookActionRow /);
  assert.match(screen, /Погоду пока не вижу, так что образ на любой день/);
  assert.ok(!/useStudioPaper|useStudioTint|studioTint|paperForLook/.test(screen + hero), 'no papers or tints left');
  console.log('PASS: the look of the day — facts on one line in every language, its own small window, the row');
}

{
  const { isDailyLook } = require('../src/domain/dailyLook.ts');
  const record = { day: '2026-11-01', lookId: 'l', itemIds: ['a', 'b'], temperature: null, skipped: [] };
  assert.equal(isDailyLook(record, ['b', 'a'], '2026-11-01'), true);
  assert.equal(isDailyLook(record, ['a'], '2026-11-01'), false);
  assert.equal(isDailyLook(record, ['a', 'c'], '2026-11-01'), false);
  assert.equal(isDailyLook(record, ['a', 'b'], '2026-11-02'), false, 'yesterday\'s look is not today\'s');
  assert.equal(isDailyLook(null, ['a'], '2026-11-01'), false);
  assert.equal(isDailyLook({ ...record, lookId: '' }, ['a', 'b'], '2026-11-01'), false);
  console.log('PASS: the poster says «Образ дня» only for the day\'s own look');
}
