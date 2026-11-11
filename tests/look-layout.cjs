// The looks on the stages: the strict grid of equal cells, and the «Обложка» collage of cut-outs on a paper.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { gridCount, gridLook, gridStageHeight } = require('../src/components/studio/lookLayout.ts');
const item = (id, category, section) => ({ id, name: category, category, section, color: 'Белый', pattern: 'Однотонный', season: 'Круглый год', tags: [], imageUri: 'photo' });
const coat = item('coat', 'Куртка', 'Верхняя одежда'), shirt = item('shirt', 'Рубашка', 'Верх'), tee = item('tee', 'Футболка', 'Верх');
const jeans = item('jeans', 'Джинсы', 'Низ'), shoes = item('shoes', 'Кеды', 'Обувь'), bag = item('bag', 'Сумка', 'Сумки'), hat = item('hat', 'Шапка', 'Аксессуары');
const dress = item('dress', 'Платье', 'Верх');
// The look of the day: a strict grid, the same cell for everything, shoes and accessories included.
{
  const wide = [coat, shirt, tee, jeans, shoes, bag, hat, item('belt', 'Ремень', 'Аксессуары')];
  const rowsOf = layout => [...new Set(layout.map(p => p.y))].map(y => layout.filter(p => p.y === y));
  for (const [gW, gH] of [[390, 200], [358, 290], [358, 200], [320, 290], [320, 240], [430, 290], [700, 290], [240, 500]]) for (let n = 1; n <= 8; n++) {
    const label = `grid of ${n} on ${gW}×${gH}`;
    const layout = gridLook(wide.slice(0, n), gW, gH);
    assert.equal(layout.length, n, label);
    assert.deepEqual(layout.map(p => p.id), wide.slice(0, n).map(p => p.id), `${label}: in worn, reading order`);
    layout.forEach(p => {
      assert.equal(p.rotate, '0deg', label);
      assert.ok(p.w === layout[0].w && p.h === layout[0].h && p.w > 0 && p.h > 0, `${label}: cells differ`);
      assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= gW && p.y + p.h <= gH, `${label}: ${p.id} leaves the stage`);
    });
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = layout[i], b = layout[j];
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${label}: ${a.id} and ${b.id} overlap`);
    }
    const rows = rowsOf(layout), { w, h } = layout[0];
    rows.forEach(row => {
      row.slice(1).forEach((p, i) => assert.equal(p.x - row[i].x - w, 10, `${label}: uneven gutter in a row`));
      const left = row[0].x, right = gW - (row[row.length - 1].x + w);
      assert.ok(Math.abs(left - right) <= 1, `${label}: a row is off centre by ${left - right}`);
    });
    rows.slice(1).forEach((row, i) => assert.equal(row[0].y - rows[i][0].y - h, 10, `${label}: uneven gutter between rows`));
    assert.ok(Math.abs(layout[0].y - (gH - (layout[n - 1].y + h))) <= 1, `${label}: off centre vertically`);
    // Full rows share their columns; a shorter last row is centred, so it is the only one allowed its own.
    rows.slice(1, -1).forEach(row => assert.equal(row[0].x, rows[0][0].x, `${label}: columns do not line up`));
  }

  const shape = (n, H, sW = 358) => rowsOf(gridLook(wide.slice(0, n), sW, H)).map(row => row.length).join('+');
  assert.equal(shape(2, 200), '2', 'two stand side by side');
  assert.equal(shape(2, 290), '2', 'two stand side by side on a tall stage too');
  assert.equal(shape(3, 200), '3', 'three in a row on a low stage');
  assert.equal(shape(3, 290), '2+1', 'three as 2+1 where that makes them larger');
  assert.equal(shape(4, 290), '2+2');
  assert.equal(shape(5, 290), '3+2');
  assert.equal(shape(6, 290), '3+3');
  assert.equal(shape(6, 700, 300), '2+2+2', 'a tall narrow stage takes the taller grid');
  const [lone] = gridLook([tee], 358, 290);
  assert.ok(Math.abs(lone.x + lone.w / 2 - 179) <= 1 && lone.w < 358 * 0.7, 'one piece stands in the middle, not filling the stage');

  // Worn order whatever order they came in, tights not shown.
  assert.deepEqual(gridLook([shoes, jeans, tee, coat], 358, 290).map(p => p.id), ['coat', 'tee', 'jeans', 'shoes']);
  const under = item('tights', 'Колготки', 'Низ');
  assert.deepEqual(gridLook([dress, under, shoes], 358, 200).map(p => p.id), ['dress', 'shoes']);
  assert.equal(gridCount([dress, under, shoes]), 2);
  assert.deepEqual(gridLook([], 358, 200), []);
  assert.deepEqual(gridLook([tee], 0, 200), []);
  assert.equal(gridStageHeight(3), gridStageHeight(1), 'few pieces share a low stage');
  assert.ok(gridStageHeight(4) > gridStageHeight(3));
  assert.equal(gridStageHeight(8), gridStageHeight(4));

  // Arrows at the sides: no cell under them, for any number of pieces, on any phone; still centred and equal.
  for (const W of [320, 358, 390, 430, 720]) for (let n = 1; n <= 8; n++) {
    const layout = gridLook(wide.slice(0, n), W, 290, { sideInset: 58 });
    assert.equal(layout.length, n, `inset grid of ${n} on ${W}`);
    layout.forEach(p => assert.ok(p.x >= 58 && p.x + p.w <= W - 58, `${n} on ${W}: ${p.id} at ${p.x}+${p.w} is under an arrow`));
    assert.ok(layout.every(p => p.w === layout[0].w && p.h === layout[0].h));
    for (const row of rowsOf(layout)) assert.ok(Math.abs(row[0].x - (W - row[row.length - 1].x - row[0].w)) <= 1, `${n} on ${W}: off centre`);
  }
  assert.deepEqual(gridLook(wide.slice(0, 5), 390, 290, {}), gridLook(wide.slice(0, 5), 390, 290), 'no inset: as before');
  assert.deepEqual(gridLook(wide.slice(0, 5), 390, 290, { sideInset: 5 }), gridLook(wide.slice(0, 5), 390, 290), 'an inset inside the padding changes nothing');
  assert.deepEqual(gridLook([], 390, 290, { sideInset: 58 }), [], 'nothing to draw: the screen shows the placeholder');

  console.log('PASS: the strict grid — equal cells, no overlap, no rotation, inside the stage for 1–8 pieces');
}

// «Обложка»: a look is a collage of cut-outs on its paper — the clothes overlap a little like a flat lay, the top or
// dress the largest, shoes and bag smaller and lower, nothing tilted, and still no picture sizes.
{
  const { collageLook, collageShown } = require('../src/components/studio/lookLayout.ts');
  const piece = (id, category, section) => item(id, category, section);
  const top = piece('top', 'Рубашка', 'Верх'), cardigan = piece('cardigan', 'Кардиган', 'Верх'), coat2 = piece('coat', 'Пальто', 'Верхняя одежда');
  const trousers = piece('trousers', 'Джинсы', 'Низ'), skirt = piece('skirt', 'Юбка', 'Низ'), heels = piece('heels', 'Туфли', 'Обувь');
  const boots = piece('boots', 'Сапоги', 'Обувь'), tote = piece('tote', 'Сумка', 'Сумки'), clutch = piece('clutch', 'Клатч', 'Сумки');
  const frock = piece('frock', 'Платье', 'Платья'), sundress = piece('sundress', 'Сарафан', 'Верх'), cap = piece('cap', 'Кепка', 'Аксессуары');
  const scarf = piece('scarf', 'Шарф', 'Аксессуары'), tights = piece('tights', 'Колготки', 'Низ');
  const looks = [
    [top, trousers, heels, tote], [frock, heels, tote], [coat2, top, trousers, boots, tote], [top, cardigan, trousers, heels],
    [top, skirt, heels], [sundress, tights, boots, clutch], [top], [frock], [heels, tote], [top, trousers], [coat2, frock, heels, tote, cap],
    [top, cardigan, coat2, trousers, boots, tote], [top, trousers, heels, tote, cap, scarf, clutch, coat2]
  ];
  const isClothes = p => ['outer', 'layer', 'top', 'dress', 'long', 'short'].includes(p.kind);
  const area = p => p.w * p.h;
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  for (const [W, H] of [[358, 340], [288, 254], [155, 194], [430, 420], [700, 440], [240, 400]]) for (const look of looks) {
    const label = `${look.map(p => p.id).join('+')} on ${W}×${H}`;
    const layout = collageLook(look, W, H, { pad: 10 });
    const shown = collageShown(look);
    assert.equal(layout.length, shown.length, `${label}: every shown piece once`);
    assert.deepEqual([...layout.map(p => p.id)].sort(), shown.map(p => p.id).sort(), label);
    assert.ok(!shown.some(p => p.id === 'tights'), 'tights are worn under, not shown');
    for (const p of layout) {
      assert.ok(!('rotate' in p), `${label}: nothing is tilted`);
      assert.ok(p.w > 0 && p.h > 0 && p.x >= 9.5 && p.y >= 9.5 && p.x + p.w <= W - 9.5 && p.y + p.h <= H - 9.5, `${label}: ${p.id} leaves the stage or its margin`);
    }
    // Scaled to fill one side of the stage, and centred both ways.
    const left = Math.min(...layout.map(p => p.x)), right = Math.max(...layout.map(p => p.x + p.w));
    const upper = Math.min(...layout.map(p => p.y)), lower = Math.max(...layout.map(p => p.y + p.h));
    assert.ok(Math.abs(left - (W - right)) <= 1 && Math.abs(upper - (H - lower)) <= 1, `${label}: off centre`);
    if (layout.length > 1) assert.ok(Math.abs(left - 10) <= 1 || Math.abs(upper - 10) <= 1, `${label}: smaller than the stage allows`);
    // The top or dress leads: the largest piece, drawn over the other clothes; shoes and bag smaller, lower, in front.
    const lead = layout.find(p => p.kind === 'dress') || layout.find(p => p.kind === 'top');
    if (lead) {
      for (const p of layout) assert.ok(area(p) <= area(lead) * 1.08 + 0.5, `${label}: ${p.id} outsizes the lead`);
      layout.filter(isClothes).forEach(p => assert.ok(layout.indexOf(p) <= layout.indexOf(lead), `${label}: ${p.id} is drawn over the lead`));
    }
    for (const small of layout.filter(p => ['shoes', 'boots', 'bag', 'clutch'].includes(p.kind))) {
      if (lead) {
        assert.ok(area(small) < area(lead), `${label}: ${small.id} is not smaller than the lead`);
        assert.ok(small.y + small.h > lead.y + lead.h / 2, `${label}: ${small.id} is not lower than the lead`);
      }
      layout.filter(isClothes).forEach(p => assert.ok(layout.indexOf(p) < layout.indexOf(small), `${label}: ${small.id} stands behind ${p.id}`));
    }
    // A little overlap, never one garment hidden by another.
    const clothes = layout.filter(isClothes);
    for (let i = 0; i < clothes.length; i++) for (let j = i + 1; j < clothes.length; j++) {
      const shared = overlap(clothes[i], clothes[j]) / Math.min(area(clothes[i]), area(clothes[j]));
      assert.ok(shared <= 0.4, `${label}: ${clothes[i].id} and ${clothes[j].id} overlap by ${Math.round(shared * 100)}%`);
    }
    if (clothes.length > 1) assert.ok(clothes.some((a, i) => clothes.some((b, j) => j > i && overlap(a, b) > 0)), `${label}: the clothes do not overlap at all`);
    // The order a look's pieces arrive in changes nothing, but for which of two of a kind (two tops, two bags) leads.
    const twice = ['Верх', 'Сумки', 'Обувь', 'Аксессуары'].some(section => look.filter(p => p.section === section).length > 1);
    if (!twice) assert.deepEqual(collageLook([...look].reverse(), W, H, { pad: 10 }), layout, `${label}: depends on the order given`);
  }
  // A lone piece does not fill the stage; nothing to draw, nothing laid out.
  const [alone] = collageLook([top], 358, 340);
  assert.ok(alone.w <= 358 * 0.62 + 0.5 && alone.h <= 340 * 0.86 + 0.5);
  assert.deepEqual(collageLook([], 358, 340), []);
  assert.deepEqual(collageLook([tights], 358, 340), []);
  assert.deepEqual(collageLook([top, trousers], 0, 340), []);
  // Shoes stand under the top when the bottom leaves room there, and beside the dress, which reaches the floor.
  const casual = collageLook([top, trousers, heels, tote], 358, 340);
  const at = id => casual.find(p => p.id === id);
  assert.ok(at('heels').x < at('trousers').x && at('tote').x > at('trousers').x, 'shoes under the top, the bag beside the trousers');
  const evening = collageLook([frock, heels, tote], 358, 340);
  assert.ok(evening.find(p => p.id === 'heels').x > evening.find(p => p.id === 'frock').x, 'shoes at the foot of the dress');
  console.log('PASS: the collage — the lead largest, shoes and bag smaller, lower and in front, a little overlap, inside and centred');

  // «Разворот»: the ideas' line-up, the look's card and «Образы» draw a look as its board (tests/lineup-board.cjs): equal
  // cells, never a tilted collage, never a figure «wearing» the pieces.
  for (const file of ['screens/RecommendationsScreen.tsx', 'components/lineup/LineUp.tsx', 'components/lineup/DailyCard.tsx', 'components/contact/FrameStage.tsx', 'components/contact/LooksGrid.tsx']) {
    const source = fs.readFileSync(`${__dirname}/../src/${file}`, 'utf8');
    assert.match(source, /<Board\b/, file);
    assert.ok(!/<Figure\b|layoutLook|gridLook|piece\.rotate|<Look(Collage|Cover)\b/.test(source), `${file} has no figure, no tilt and no old cover`);
  }
  const board = fs.readFileSync(`${__dirname}/../src/components/lineup/Board.tsx`, 'utf8');
  assert.match(board, /boardGrid\(pieces\.length, width, height/);
  assert.match(board, /resizeMode="contain"/);
  assert.ok(!/rotate/.test(board), 'nothing on the board is turned');
  console.log('PASS: the line-up, the card and «Образы» show looks as boards');
}
