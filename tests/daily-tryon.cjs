// «Образ дня» on the home: the try-on that already shows today's outfit, the one gate of the automatic try-on (beta),
// the tab order and the home as the first screen.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { AUTO_TRY_ON_PLANS, canAutoTryOn, decodeDailyAuto, outfitKey, outfitTryOns, tryOnCredits } = require('../src/domain/dailyTryOn.ts');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

const item = (id, section, category = id, extra = {}) => ({ id, name: id, category, section, color: 'Белый', pattern: 'Однотонный', season: 'Круглый год', tags: [], imageUri: `file:///${id}.png`, ...extra });
const shirt = item('shirt', 'Верх', 'Рубашка'), jeans = item('jeans', 'Низ', 'Джинсы'), heels = item('heels', 'Обувь', 'Туфли');
const bag = item('bag', 'Сумки', 'Сумка'), scarf = item('scarf', 'Аксессуары', 'Шарф'), jacket = item('jacket', 'Верхняя одежда', 'Куртка');
const dress = item('dress', 'Верх', 'Платье'), knit = item('knit', 'Верх', 'Свитер');
const wardrobe = [shirt, jeans, heels, bag, scarf, jacket, knit];

// --- The matcher: exactly this outfit, bags and accessories aside. ---
assert.equal(outfitKey(['jeans', 'shirt', 'bag'], wardrobe), outfitKey(['shirt', 'jeans'], wardrobe), 'a bag does not make another outfit');
assert.equal(outfitKey(['jeans', 'shirt', 'scarf'], wardrobe), outfitKey(['shirt', 'jeans', 'bag'], wardrobe), 'nor an accessory');
assert.notEqual(outfitKey(['shirt', 'jeans', 'heels'], wardrobe), outfitKey(['shirt', 'jeans'], wardrobe), 'shoes are worn: they count');
assert.notEqual(outfitKey(['shirt', 'jeans', 'gone'], wardrobe), outfitKey(['shirt', 'jeans'], wardrobe), 'a piece gone from the wardrobe is not assumed carried');
assert.equal(outfitKey(['shirt', 'shirt', 'jeans'], wardrobe), outfitKey(['jeans', 'shirt'], wardrobe));
const job = (id, itemIds, status, createdAt, result = status === 'succeeded') => ({ id, itemIds, status, createdAt, ...(result ? { result: { imageUri: `https://x/${id}.jpg` } } : {}) });
const journal = [
  job('old', ['shirt', 'jeans', 'bag'], 'succeeded', 100),
  job('other', ['knit', 'jeans'], 'succeeded', 500),
  job('superset', ['shirt', 'jeans', 'jacket'], 'succeeded', 600),
  job('newer', ['jeans', 'shirt'], 'succeeded', 300),
  job('broken', ['shirt', 'jeans'], 'succeeded', 400, false),
  job('fail', ['shirt', 'jeans', 'scarf'], 'failed', 350),
];
let found = outfitTryOns(journal, ['shirt', 'jeans', 'bag'], wardrobe);
assert.equal(found.finished.id, 'newer', 'the newest finished try-on of the outfit, a bag on it or not');
assert.equal(found.failed.id, 'fail');
assert.equal(found.running, undefined);
found = outfitTryOns([...journal, job('run', ['shirt', 'jeans'], 'pending', 700)], ['shirt', 'jeans'], wardrobe);
assert.equal(found.running.id, 'run');
assert.equal(outfitTryOns(journal, ['shirt', 'jacket'], wardrobe).finished, undefined, 'nothing of another outfit, nor of a bigger one');
assert.equal(outfitTryOns(journal, [], wardrobe).finished, undefined);

// --- What a look may cost: one call, two when two upper layers may go on in a second one. ---
assert.equal(tryOnCredits([shirt, jeans, heels, bag]), 1);
assert.equal(tryOnCredits([shirt, jacket, jeans]), 2);

// --- The gate. ---
const beta = { kind: 'beta', credits: 25, used: 2, remaining: 23 };
const ok = { verdict: { tier: 'ok', issues: [] }, uri: 'file:///me.jpg' };
const today = { day: '2026-12-22', outfit: [shirt, jeans, heels], tried: false, record: null, active: true };
const gate = (over = {}) => canAutoTryOn(over.plan === undefined ? beta : over.plan, over.wardrobe || wardrobe, over.photo || ok, over.consent ?? true, { ...today, ...(over.today || {}) });
assert.deepEqual(gate(), { ok: true, reason: '' }, 'everything in place: it goes on by itself');
assert.equal(gate({ plan: { ...beta, kind: 'free' } }).reason, 'plan', 'the free plan never: «Примерить» only');
assert.equal(gate({ plan: null }).reason, 'plan', 'an unknown plan never');
assert.deepEqual(AUTO_TRY_ON_PLANS, ['beta'], 'the release changes this list only');
assert.equal(gate({ plan: { ...beta, remaining: 0 } }).reason, 'credits');
assert.equal(gate({ plan: { ...beta, remaining: 1 }, today: { outfit: [shirt, jacket, jeans] } }).reason, 'credits', 'a look that may take two needs two');
assert.equal(gate({ plan: { ...beta, remaining: 1 } }).ok, true);
assert.equal(gate({ wardrobe: [shirt, heels, bag] }).reason, 'wardrobe', 'a top without a bottom is not enough');
assert.equal(gate({ wardrobe: [dress, heels] }).ok, true, 'a dress is');
assert.equal(gate({ wardrobe: [shirt, { ...jeans, imageUri: undefined }] }).reason, 'wardrobe', 'pieces without photos cannot be tried on');
assert.equal(gate({ photo: { verdict: { tier: 'ok', issues: [] }, uri: undefined } }).reason, 'photo', 'no photo of the person');
assert.equal(gate({ photo: { ...ok, verdict: { tier: 'blocking', issues: ['feet'] } } }).reason, 'photo', 'a hopeless photo never');
assert.equal(gate({ photo: { ...ok, verdict: { tier: 'checking', issues: [] } } }).reason, 'photo', 'not while it is checked');
assert.equal(gate({ photo: { ...ok, verdict: { tier: 'unchecked', issues: [] } } }).reason, 'photo', 'not on a photo the check could not see');
assert.equal(gate({ photo: { ...ok, verdict: { tier: 'warning', issues: ['arms'] } } }).ok, true, 'a warning is no stop, as on the first run');
assert.equal(gate({ consent: false }).reason, 'consent', 'the consent is never asked for here');
assert.equal(gate({ today: { outfit: [] } }).reason, 'outfit', 'no look of the day: nothing to put on');
assert.equal(gate({ today: { record: { date: '2026-12-22', outfitKey: 'x', jobId: null } } }).reason, 'today', 'once a day, whatever the look');
assert.equal(gate({ today: { record: { date: '2026-12-21', outfitKey: 'x', jobId: 'j' } } }).ok, true, 'yesterday does not count');
assert.equal(gate({ today: { record: undefined } }).reason, 'record', 'not before the day\'s record is read');
assert.equal(gate({ today: { tried: true } }).reason, 'tried', 'a try-on of this outfit exists');
assert.equal(gate({ today: { active: false } }).reason, 'background', 'never in the background');
assert.deepEqual(decodeDailyAuto({ date: '2026-12-22', outfitKey: 'a|b', jobId: 'j' }), { date: '2026-12-22', outfitKey: 'a|b', jobId: 'j' });
assert.deepEqual(decodeDailyAuto({ date: '2026-12-22', outfitKey: 'a|b' }), { date: '2026-12-22', outfitKey: 'a|b', jobId: null });
for (const bad of [null, 1, {}, { date: 1, outfitKey: '' }]) assert.equal(decodeDailyAuto(bad), null);
console.log('PASS: the look of the day on the person — the matcher (bags and accessories aside), the cost, the one gate of the auto try-on');

// --- The hook: the day is written down before the try-on is asked for, by itself only through the gate, in place. ---
{
  const hook = read('src/components/daily/useDailyTryOn.ts');
  const effect = hook.split('if (!gate.ok || asking.current) return;')[1];
  assert.ok(effect, 'the effect starts from the gate');
  assert.ok(effect.indexOf('saveJson(recordKey, asked)') < effect.indexOf('dock.prepare('), 'recorded before it is asked for');
  assert.match(effect, /AppState\.currentState !== 'active'/, 'checked again at the moment it goes');
  assert.match(effect, /dock\.prepare\(pieces, \{ inline: true, auto: true, onJob/);
  assert.equal((hook.match(/dock\.prepare\(/g) || []).length, 1);
  assert.ok(!/store\.start/.test(hook), 'through the dock, never the journal itself');
  assert.match(hook, /const plan = planApi\.checked \? planApi\.plan : null;/, 'the plan as the server says it now');
  const hero = read('src/components/daily/DailyHero.tsx');
  assert.ok(!/dock\.prepare|store\.start/.test(hero), 'the hero\'s «Примерить» goes through the ideas\' own tap (input.onTryOn)');
  assert.match(hero, /<Button label=\{t\('Примерить'\)\} onPress=\{input\.onTryOn\} \/>/);
  // The look made: the person in it, no garments laid over the photo, and the same photo on the look's card.
  assert.ok(!/PieceStrip/.test(hero), 'nothing over the photo but its words');
  const day = read('src/components/DailyLookHero.tsx');
  assert.match(day, /keep: made/);
  assert.match(day, /!jobsReady/, 'nothing is picked before the try-ons are read');
  assert.match(read('src/screens/RecommendationsScreen.tsx'), /cardDaily && daily\.photo \? <CardPhoto/);
  // The window opened from the home keeps the finished look: the home under it neither plays the reveal nor marks it seen.
  assert.match(hero, /active=\{!dock\.windowUp\}/);
  const daily = fs.readFileSync(`${__dirname}/../src/components/daily/useDailyTryOn.ts`, 'utf8');
  assert.match(daily, /phase === 'photo' && job && !dock\.windowUp\) dock\.viewed/);
  assert.match(daily, /if \(dock\.windowUp && revealing\) setHeld\(null\)/);
  assert.match(hero, /<DevelopingImage key=\{job\.id\} revealKey=\{job\.id\}[\s\S]*flashCut[\s\S]*onRevealEnd=\{tryon\.onRevealed\}/, 'the reveal holds, then the flash');
  assert.match(read('src/screens/RecommendationsScreen.tsx'), /const tryOnDaily = \(pieces: WardrobeItem\[\]\) => \{ if \(pieces\.length\) dock\.prepare\(pieces, \{ inline: true \}\); \};/);
  console.log('PASS: the auto try-on is recorded first, goes through the dock in place, and the hero has no way of its own to pay');
}

// --- The tabs: «Образ дня» first and the home; no «Идеи» tab; the ways into the ideas open the home's feed. ---
{
  const app = read('App.tsx');
  const tabs = app.split('const TABS: Array<{ key: TabKey; label: string }> = [')[1].split('];')[0];
  const labels = [...tabs.matchAll(/label: '([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(labels, ['Образ дня', 'Гардероб', 'Примерка', 'Образы', 'Профиль']);
  assert.match(app, /const HOME_TAB: TabKey = 'daily';/);
  assert.match(app, /useState<TabKey>\(HOME_TAB\)/, 'the app opens on the home');
  assert.ok(!/'recommendations'/.test(app.replace("exit === 'recommendations'", '')), 'no «Идеи» tab left');
  assert.match(app, /daily: Sun,/);
  assert.match(app, /onGoToIdeas=\{openIdeas\}/, '«Собрать образ» opens the home on its feed');
  assert.match(app, /onStyleWith=\{item => \{ setIdeasAnchor\(\{ id: item\.id, at: Date\.now\(\) \}\); openIdeas\(\); \}\}/, '«С чем носить» too');
  assert.match(app, /const openIdeas = \(\) => \{ setFeedRequest\(Date\.now\(\)\); setActiveTab\('daily'\); \};/);
  assert.match(app, /<DailyLookScreen [^\n]*feedRequest=\{feedRequest\}/);
  console.log('PASS: the tabs — Образ дня · Гардероб · Примерка · Образы · Профиль, the home first, the ways into the ideas');
}
