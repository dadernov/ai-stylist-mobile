// «Готовые вещи» and «С чего начать»: the ready-made garments are ordinary, readable garments that make whole looks,
// never come twice and go in one tap; every empty place offers the next step.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
}).outputText, filename);
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const S = require('../src/domain/samples.ts');
const { decodeGarmentProfile, decodeTraits } = require('../src/domain/garmentTraits.ts');
const { wardrobeCanDress, buildLooks, STYLES } = require('../src/domain/outfits.ts');
const { needsTidy, decodeCutoutMeta } = require('../src/domain/cutoutMeta.ts');
const { isCutout } = require('../src/domain/cutout.ts');
const { startSteps, nextStart } = require('../src/components/start/startLogic.ts');
const { en } = require('../src/constants/translations.en.ts');
const { zh } = require('../src/constants/translations.ts');

const pictures = { card: 'file:///x/a.png', photo: 'file:///x/a.jpg' };
const make = keys => keys.map((key, at) => S.sampleItem(key, pictures, name => name, 1_800_000_000_000 + at));
const every = S.SAMPLES.map(sample => sample.key);
const all = make(every);
for (const sample of S.SAMPLES) {
  for (const word of [sample.name, sample.material]) for (const dictionary of [en, zh]) assert.ok(dictionary[word], `${word} is translated`);
  assert.deepEqual(decodeGarmentProfile(sample.profile), { notes: undefined, ...sample.profile }, `${sample.key}: a profile as the server gives it`);
  if (sample.traits) assert.deepEqual(decodeTraits(sample.traits), sample.traits);
  assert.ok(sample.profile.styles.every(style => STYLES.includes(style) || style === 'Вечерний'), sample.key);
  // Each has its card (a PNG: the app's cut-out test reads the extension) and its photo for the try-on, both in the bundle.
  for (const file of [`${sample.key}.png`, `${sample.key}-photo.jpg`]) {
    assert.ok(fs.existsSync(path.join(root, 'assets/sample/wardrobe', file)), file);
    assert.ok(read('src/services/samples.ts').includes(`sample/wardrobe/${file}`), file);
  }
}
for (const item of all) {
  assert.ok(S.isSample(item));
  assert.ok(isCutout(item.imageUri) && !needsTidy(item, isCutout), 'nothing left for the server to tidy');
  assert.ok(decodeCutoutMeta(item.cutoutMeta));
}
assert.equal(S.isSample({ id: '1800000000000' }), false);

// The set makes whole looks for anyone; a man is given no dress, skirt or handbag.
for (const gender of ['male', 'female', 'unspecified', undefined]) {
  const set = make(S.starterKeys(gender));
  assert.ok(wardrobeCanDress(set), String(gender));
  assert.ok(buildLooks(set, 'Кэжуал', 'Прогулка', '10°C', 10, gender || 'unspecified', false).length >= 1, `${gender}: a look`);
}
assert.ok(!S.starterKeys('male').some(key => ['dress', 'skirt', 'bag'].includes(key)));
assert.deepEqual(S.starterKeys('female'), every);

// No doubles; one put away comes back as a new garment.
assert.deepEqual(S.missingSamples(make(['sweater', 'jeans']), ['sweater', 'jeans', 'boots']), ['boots']);
assert.notEqual(S.sampleItem('bag', pictures, name => name, 1).id, S.sampleItem('bag', pictures, name => name, 2).id);

// «Убрать» is offered once there are three garments of one's own, and only while there is something to remove.
const own = count => Array.from({ length: count }, (_, n) => ({ id: String(1_800_000_000_000 + n) }));
assert.equal(S.samplesDone([...all, ...own(2)]), false);
assert.equal(S.samplesDone([...all, ...own(3)]), true);
assert.equal(S.samplesDone(own(9)), false);

// The three steps tick themselves off; a dress alone is a whole look.
const piece = (section, category) => ({ id: category, name: category, section, category, color: '', season: '', pattern: '', tags: [] });
const done = (items, photo) => startSteps(items, photo).map(one => one.done);
assert.deepEqual(done([], false), [false, false, false]);
assert.equal(nextStart(startSteps([], false)), 'photo');
assert.equal(nextStart(startSteps([], true)), 'top');
assert.equal(nextStart(startSteps([piece('Верх', 'Футболка')], true)), 'bottom');
assert.deepEqual(done([piece('Верх', 'Платье')], true), [true, true, true]);
assert.deepEqual(done([piece('Платья', 'Платье')], true), [true, true, true], 'the old «Платья» section too');
assert.deepEqual(done([piece('Низ', 'Джинсы')], true), [true, false, true]);
assert.deepEqual(done([piece('Низ', 'Колготки')], true), [true, false, false], 'tights are no bottom');

// Every empty place shows them; the wardrobe opens with «Добавить вещь» up when asked from elsewhere.
assert.match(read('src/components/daily/DailyHero.tsx'), /<StartSteps items=\{items\} modelUri=\{modelUri\} \/>/);
assert.match(read('src/components/FittingRoom.tsx'), /!items\.length \? <ScrollView[^]*?<StartSteps items=\{items\} modelUri=\{modelUri\} \/>/);
assert.match(read('src/components/wardrobe/Collection.tsx'), /empty \? <EmptyWardrobe onAdd=\{onAdd\}/);
const app = read('App.tsx');
assert.match(app, /<StartProvider items=\{items\} gender=\{gender\} onItems=\{handleItemsChange\} onPhoto=\{changeModel\}/);
assert.match(app, /addRequest=\{addRequest\} onAddHandled=\{\(\) => setAddRequest\(undefined\)\}/);
// The first run offers them before the camera: one tap, no reading of a photo.
const flow = read('src/components/onboarding/FirstLook.tsx');
assert.match(flow, /<SampleShelf keys=\{offered\}/);
assert.match(flow, /const \[item\] = await loadSamples\(\[key\], t\);/);
assert.match(flow, /Картинки вещей созданы ИИ/);
console.log('PASS: ready-made garments and the three steps to the first look');
