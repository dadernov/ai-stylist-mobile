// «Подиум», Образы: a plain grid of looks (rows of one height), try-ons numbered as exits, the opened look whole with its
// number over the edge; every action kept, the frequent ones on the opened look, the rest in «Ещё»; no film jargon left.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const c = require('../src/components/contact/contact.ts');

// The grid: two columns, the frame a portrait, every row the same height, nothing wider than the content.
for (const width of [280, 335, 350, 390, 660]) {
  const g = c.gridGeometry(width);
  assert.equal(g.columns, 2, `${width}: two columns`);
  assert.ok(g.cellWidth * 2 + c.GRID_GAP <= width, `${width}: the row fits`);
  assert.ok(Math.abs(g.cellWidth / g.frameHeight - c.FRAME_ASPECT) < 0.02, `${width}: a portrait frame`);
  assert.equal(g.rowHeight, g.frameHeight + g.captionGap + g.nameHeight + g.noteHeight + c.ROW_GAP, `${width}: one height for every row`);
}

// Finished try-ons are exits, numbered by the journal, oldest first, whatever the roll's order or filter (stage/exits).
const e = require('../src/components/stage/exits.ts');
const done = (id, createdAt) => ({ id, createdAt, status: 'succeeded', result: { imageUri: `file:///${id}.jpg` } });
const jobs = [done('c', 300), done('a', 100), done('b', 200), done('old', 0)];
const exits = e.exitNumbers(jobs);
assert.deepEqual(['old', 'a', 'b', 'c'].map(id => exits.get(id)), [1, 2, 3, 4]);
assert.equal(e.exitNumbers(jobs.slice(0, 2)).get('c'), 2);

// The chosen frame stays chosen while it is there; gone, the one now in its place is chosen.
assert.equal(c.keptFrame(['a', 'b', 'c'], 'b', 1), 'b');
assert.equal(c.keptFrame(['a', 'c'], 'b', 1), 'c');
assert.equal(c.keptFrame(['a'], 'b', 4), 'a');
assert.equal(c.keptFrame([], 'b', 0), null);
assert.equal(c.keptFrame(['a', 'b'], null, 0), 'a');

// The enlarged frame: the photo whole, inside the stage, standing on its foot, with room for the number at its corner.
for (const [w, h] of [[358, 300], [288, 190], [358, 380], [700, 360]]) for (const aspect of [0.56, 0.75, 1, 1.5, NaN]) {
  const s = c.frameStage(w, h, aspect);
  const label = `${w}×${h} @${aspect}`;
  assert.ok(s.photoLeft >= 0 && s.photoRight <= w && s.photoTop >= 0 && s.photoTop + s.photoHeight <= h + 0.5, `${label}: the photo stays on the stage`);
  if (Number.isFinite(aspect)) assert.ok(Math.abs(s.photoWidth / s.photoHeight - aspect) < 0.03, `${label}: shown whole, never cropped`);
  assert.ok(Math.abs(s.photoLeft - (w - s.photoRight)) <= 1, `${label}: centred`);
  const left = c.numberLeft(w, s.photoRight, s.numberWidth);
  assert.ok(left + s.numberWidth <= w, `${label}: the number stays on the screen`);
  assert.ok(left < s.photoRight && left + s.numberWidth > s.photoRight - 1, `${label}: the number hangs over the photo's edge`);
  assert.ok(s.digits >= 36, `${label}: the number is big`);
}
for (const height of [480, 548, 600, 763, 1000]) {
  const h = c.viewPictureHeight(height);
  assert.ok(h >= 220 && h <= 560, `${height}: ${h}`);
  assert.ok(height - h >= 300 || h === 220, `${height}: the name, one line and the actions fit under the picture`);
}

// The wiring: the screen keeps every way a look or a try-on had.
const src = path.join(__dirname, '../src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');
const screen = read('screens/FavoritesScreen.tsx');
const history = read('components/GenerationHistory.tsx');
assert.match(screen + history, /<LooksGrid /, 'both parts are the grid');
assert.equal((screen + history).match(/<LookView /g).length, 2, 'both open a look the same way');
assert.match(screen + history, /<Segmented|<LooksHeader /, 'the two parts are a plain switch');
assert.match(read('components/contact/RollFilter.tsx'), /<Segmented /);
assert.match(read('components/contact/LooksGrid.tsx'), /<AnimatedFlatList /, 'the grid is a list');
assert.match(read('components/contact/LooksGrid.tsx'), /getItemLayout/, 'rows of one height: no measuring while scrolling');
assert.match(read('components/contact/LookView.tsx'), /<MoreSheet /, '«Ещё» holds the rest');
assert.match(read('components/contact/LookView.tsx'), /<OverlayOutlet \/>/, 'app-wide windows show over the opened look');
// Every action that was on the frame's tools is somewhere: the primary, share and the heart on the look, the rest in «Ещё».
for (const key of ["'download'", "'edit'", "'details'", "'compare'", "'remove'"]) assert.ok(screen.includes(`key: ${key}`), `favourites: ${key}`);
for (const key of ["'download'", "'details'", "'compare'", "'check'"]) assert.ok(history.includes(`key: ${key}`), `try-ons: ${key}`);
assert.match(screen, /key: 'remove'[^}]*danger: true/, 'deleting is labelled and marked');
assert.match(screen, /handleRemove\(/, 'delete asks first');
assert.match(screen, /<LookEditor/, 'rename and change the pieces');
assert.match(screen, /sharing\.offer\(/, 'share a try-on');
assert.match(screen, /useGallerySave\(/, 'download to the gallery');
assert.match(screen, /<PhotoViewer /, 'the photo full screen');
assert.match(history, /store\.poll\(/, 'a try-on waiting for its check can be checked again');
assert.match(history, /useSaveLook\(/, 'a try-on can be kept');
assert.match(screen + history, /onOpenItem/, 'a garment of a try-on opens in the wardrobe');
for (const source of [screen, history, read('components/contact/LooksGrid.tsx'), read('components/contact/LookView.tsx'), read('components/contact/FrameStage.tsx')]) {
  assert.ok(!/borderRadius: 999|PaperSurface|paperFor|LookCover|<Chip\b|<FilmFrame|TRYLOOK 400|mono\(/.test(source), 'no film jargon, papers, chips, pills or mono notes');
}
console.log('PASS: Образы — a plain grid, exit numbers, the opened look whole, every action in reach');
