// «Обложка»: the paper behind a garment is chosen to flatter its colour, stays the same for the same piece, and any
// piece (an unknown colour, no colour, nothing at all) still gets a real paper. Text on a paper keeps AA contrast.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { colourFamily, paperFor, paperForLook, onPaper } = require('../src/components/studio/paper.ts');
const { PAPERS } = require('../src/constants/theme.ts');
const { NAMED_COLORS } = require('../src/domain/namedColors.ts');

const NAMES = ['peony', 'butter', 'lilac', 'pistachio', 'sky', 'mandarin', 'cobalt', 'cherry', 'chocolate'];
const isPaper = name => NAMES.includes(name);

// The palette is the spec's, with the spec's text colour on each paper.
assert.deepEqual(Object.keys(PAPERS).sort(), [...NAMES].sort());
const HEX = { peony: '#F2A7C3', butter: '#F4E1A1', lilac: '#C9B8EC', pistachio: '#C3D69E', sky: '#A9CDEB', mandarin: '#F27A3A', cobalt: '#2340C8', cherry: '#8E1630', chocolate: '#4B2A1E' };
for (const name of NAMES) assert.equal(PAPERS[name].hex, HEX[name], `${name} hex`);
for (const name of ['cobalt', 'cherry', 'chocolate']) assert.equal(PAPERS[name].ink, '#FFFFFF', `${name} takes white text`);
for (const name of ['peony', 'butter', 'lilac', 'pistachio', 'sky', 'mandarin']) assert.equal(PAPERS[name].ink, '#000000', `${name} takes ink`);

// Contrast: ink and secondary text read on their paper (WCAG AA, 4.5:1); the contact shade is a darker paper, not grey.
const channel = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = hex => { const n = parseInt(hex.slice(1), 16); return 0.2126 * channel(n >> 16 & 255) + 0.7152 * channel(n >> 8 & 255) + 0.0722 * channel(n & 255); };
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const name of NAMES) {
  const p = PAPERS[name];
  for (const key of ['hex', 'ink', 'soft', 'shade']) assert.match(p[key], /^#[0-9A-F]{6}$/, `${name}.${key} is a #RRGGBB hex`);
  assert.ok(contrast(p.ink, p.hex) >= 4.5, `${name}: ink contrast ${contrast(p.ink, p.hex).toFixed(2)}`);
  assert.ok(contrast(p.soft, p.hex) >= 4.5, `${name}: secondary text contrast ${contrast(p.soft, p.hex).toFixed(2)}`);
  assert.notEqual(p.soft, p.ink, `${name}: secondary text is not the ink`);
  assert.ok(luminance(p.shade) < luminance(p.hex), `${name}: the shade is darker than the paper`);
  const n = parseInt(p.shade.slice(1), 16), rgb = [n >> 16 & 255, n >> 8 & 255, n & 255];
  assert.ok(Math.max(...rgb) - Math.min(...rgb) >= 12, `${name}: the shade keeps the paper's hue, not grey (${p.shade})`);
}

// The brief's cases.
const BLACK = ['butter', 'peony', 'lilac', 'sky', 'pistachio'];
const WHITE = ['cobalt', 'cherry', 'chocolate', 'sky'];
const BLUE = ['mandarin', 'butter', 'peony'];
const GREEN = ['peony', 'lilac', 'butter'];
const RED = ['sky', 'pistachio', 'butter'];
const PINK = ['pistachio', 'cobalt', 'sky'];
const YELLOW = ['cobalt', 'lilac', 'chocolate'];
const ORANGE = ['sky', 'cobalt', 'lilac'];
const PURPLE = ['butter', 'pistachio'];
const TURQUOISE = ['mandarin', 'peony'];
const GREY = ['cherry', 'cobalt', 'peony'];
assert.ok(BLACK.includes(paperFor({ id: 'a', color: 'Черный' })), 'black piece on a light paper');
assert.ok(WHITE.includes(paperFor({ id: 'a', color: 'Белый' })), 'white piece on a deep paper');
assert.ok(GREEN.includes(paperFor({ id: 'x', color: 'Зеленый' })), 'green piece');
assert.ok(BLUE.includes(paperFor({ id: 'x', profile: { hex: '#1E3A8A' } })), 'navy read from the profile hex');
assert.equal(paperFor({ id: 'abc', color: 'Красный' }), paperFor({ id: 'abc', color: 'Красный' }), 'the same piece, the same paper');
assert.ok(isPaper(paperFor({ id: 'q', color: 'Не определено' })), 'unknown colour still gets a paper');
assert.ok(isPaper(paperFor({ id: 'q', color: 'нечто небывалое' })), 'a colour name nobody knows');
assert.ok(isPaper(paperFor({ id: 'q', color: '', profile: { hex: 'nonsense' } })), 'a broken hex');
assert.ok(isPaper(paperFor(null)) && isPaper(paperFor(undefined)) && isPaper(paperFor({ id: '' })), 'nothing at all');
assert.equal(onPaper('cobalt').isDark, true);
assert.equal(onPaper('butter').ink, '#000000');
assert.equal(onPaper('butter').isDark, false);
for (const name of NAMES) assert.deepEqual(onPaper(name), { ink: PAPERS[name].ink, soft: PAPERS[name].soft, isDark: PAPERS[name].ink === '#FFFFFF' });

// Every family of the spec's table, by the app's colour names (ё or е, any case).
const FAMILY_LISTS = { black: BLACK, white: WHITE, blue: BLUE, green: GREEN, red: RED, pink: PINK, yellow: YELLOW, orange: ORANGE, purple: PURPLE, turquoise: TURQUOISE, grey: GREY };
const BY_NAME = {
  black: ['Черный', 'Чёрный', 'черный', 'Графит', 'Тёмно-серый'],
  white: ['Белый', 'Молочный', 'Кремовый', 'Бежевый', 'Песочный'],
  blue: ['Синий', 'Синий деним', 'Голубой', 'Тёмно-синий'],
  green: ['Зеленый', 'Зелёный', 'Оливковый', 'Хаки', 'Мятный'],
  red: ['Красный', 'Бордовый'],
  pink: ['Розовый', 'Пудровый'],
  yellow: ['Желтый', 'Жёлтый', 'Горчичный'],
  orange: ['Оранжевый', 'Карамельный', 'Коричневый'],
  purple: ['Фиолетовый', 'Лавандовый'],
  turquoise: ['Бирюзовый'],
  grey: ['Серый', 'Серебристый']
};
for (const [family, names] of Object.entries(BY_NAME)) for (const name of names) {
  assert.equal(colourFamily(name), family, `${name} is ${family}`);
  for (const id of ['1', '2', '3', 'item-17', 'a9f3']) assert.ok(FAMILY_LISTS[family].includes(paperFor({ id, color: name })), `${name}/${id} on a ${family} paper`);
}
assert.equal(colourFamily('Не определено'), null);
assert.equal(colourFamily(''), null);
assert.equal(colourFamily(), null);
assert.equal(colourFamily(undefined, 'zzz'), null);

// The photo's own colour (HSL of the profile hex) agrees with the name for every colour the app offers.
for (const { name, hex } of NAMED_COLORS) assert.equal(colourFamily(undefined, hex), colourFamily(name), `${name} ${hex}: hex and name agree`);
// Hues the names do not cover land in sensible families.
const HEXES = { '#0B1020': 'black', '#1F2A44': 'blue', '#E8E4DC': 'white', '#D8D8D8': 'grey', '#E91E63': 'pink', '#008080': 'turquoise', '#808000': 'green', '#4B2A1E': 'orange', '#FFE4E1': 'pink', '#98FF98': 'green' };
for (const [hex, family] of Object.entries(HEXES)) assert.equal(colourFamily(undefined, hex), family, `${hex} is ${family}`);
assert.equal(colourFamily('', '#2f4b7c'), 'blue', 'lower-case hex');
// A hex in the colour field (the add form's reading) counts as the photo's colour.
assert.equal(colourFamily('#1E88E5'), 'blue');
// The photo's reading wins over the name when both are there; the name is the fallback.
assert.equal(colourFamily('Черный', '#FFFFFF'), 'white');
assert.equal(colourFamily('Черный', null), 'black');
assert.equal(colourFamily('Черный', 'bad'), 'black');

// The hash spreads pieces over the whole list: a wardrobe of black clothes is not one colour.
const spread = (color, n) => new Set(Array.from({ length: n }, (_, i) => paperFor({ id: `piece-${i}`, color })));
assert.deepEqual([...spread('Черный', 80)].sort(), [...BLACK].sort(), 'every paper of the black list is used');
assert.ok(spread('Не определено', 120).size >= 8, 'an unknown colour may land on any paper');
assert.ok(spread('Не определено', 120).size <= NAMES.length);

// A look takes the paper of its first top or one-piece garment.
const top = { id: 't1', section: 'Верх', color: 'Белый' };
const jeans = { id: 'j1', section: 'Низ', color: 'Синий деним' };
const dress = { id: 'd1', section: 'Платья', color: 'Зеленый' };
const coat = { id: 'c1', section: 'Верхняя одежда', color: 'Бежевый' };
const shoes = { id: 's1', section: 'Обувь', color: 'Черный' };
assert.equal(paperForLook([jeans, top]), paperFor(top), 'the top, wherever it is in the list');
assert.equal(paperForLook([shoes, dress, jeans]), paperFor(dress), 'the dress');
assert.equal(paperForLook([coat, jeans, top, dress]), paperFor(top), 'the first of them');
assert.equal(paperForLook([jeans, coat, shoes]), paperFor(coat), 'no top: the outer layer');
assert.equal(paperForLook([shoes, jeans]), paperFor(shoes), 'no top or layer: the first piece');
assert.ok(isPaper(paperForLook([])), 'an empty look still has a paper');
assert.equal(paperForLook([]), paperFor(null));

// Text over a changing paper takes the new ink halfway through the fade, when the new paper is most of what shows:
// never white on butter while cobalt is still arriving.
const { inkSwitch } = require('../src/components/studio/paper.ts');
const clock = () => {
  let now = 0, seq = 0;
  const queue = new Map();
  return {
    set: (fn, ms) => { seq += 1; queue.set(seq, { at: now + ms, fn }); return seq; },
    clear: id => { queue.delete(id); },
    advance: ms => {
      now += ms;
      for (const [id, task] of [...queue].sort((a, b) => a[1].at - b[1].at)) if (task.at <= now) { queue.delete(id); task.fn(); }
    },
    pending: () => queue.size
  };
};
{
  const time = clock(), seen = [];
  const ink = inkSwitch(paper => seen.push(paper), 300, time);
  ink.change('cobalt', false);
  time.advance(299);
  assert.deepEqual(seen, [], 'the old ink holds while the old paper is still most of what shows');
  time.advance(1);
  assert.deepEqual(seen, ['cobalt'], 'the new ink at the middle of the fade');
}
{
  const time = clock(), seen = [];
  const ink = inkSwitch(paper => seen.push(paper), 300, time);
  ink.change('butter', false);
  time.advance(100);
  ink.change('cobalt', false);
  time.advance(200);
  assert.deepEqual(seen, ['butter'], 'a run of papers: each ink in turn, as each colour takes over');
  time.advance(100);
  assert.deepEqual(seen, ['butter', 'cobalt']);
}
{
  const time = clock(), seen = [];
  const ink = inkSwitch(paper => seen.push(paper), 300, time);
  ink.change('cobalt', false);
  ink.change(null, true);
  assert.deepEqual(seen, [null], 'reduced motion: the colour and the ink change at once');
  time.advance(1000);
  assert.deepEqual(seen, [null], 'and an ink still waiting from before does not come back over it');
}
{
  const time = clock(), seen = [];
  const ink = inkSwitch(paper => seen.push(paper), 300, time);
  ink.change('lilac', false);
  ink.dispose();
  time.advance(1000);
  assert.deepEqual(seen, [], 'gone from the screen: nothing is set afterwards');
  assert.equal(time.pending(), 0);
}

console.log('paper: ok');
