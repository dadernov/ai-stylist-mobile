// Образы: a plain grid of looks (rows of one height), the opened look whole; every action kept, the frequent ones on the
// opened look, the rest in «Ещё».
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const c = require('../src/components/looks/grid.ts');

// The grid: two columns, the frame a portrait, every row the same height, nothing wider than the content.
for (const width of [280, 335, 350, 390, 660]) {
  const g = c.gridGeometry(width);
  assert.equal(g.columns, 2, `${width}: two columns`);
  assert.ok(g.cellWidth * 2 + c.GRID_GAP <= width, `${width}: the row fits`);
  assert.ok(Math.abs(g.cellWidth / g.frameHeight - c.FRAME_ASPECT) < 0.02, `${width}: a portrait frame`);
  assert.equal(g.rowHeight, g.frameHeight + g.captionGap + g.nameHeight + g.noteHeight + c.ROW_GAP, `${width}: one height for every row`);
}

// The wiring: the screen keeps every way a look or a try-on had.
const src = path.join(__dirname, '../src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');
const screen = read('screens/FavoritesScreen.tsx');
const history = read('components/GenerationHistory.tsx');
assert.match(screen + history, /<LooksGrid /, 'both parts are the grid');
assert.equal((screen + history).match(/<LookView /g).length, 2, 'both open a look the same way');
assert.match(screen + history, /<Segmented|<LooksHeader /, 'the two parts are a plain switch');
assert.match(read('components/looks/LooksHeader.tsx'), /<Segmented /);
assert.match(read('components/looks/LooksGrid.tsx'), /<AnimatedFlatList /, 'the grid is a list');
assert.match(read('components/looks/LooksGrid.tsx'), /getItemLayout/, 'rows of one height: no measuring while scrolling');
assert.match(read('components/looks/LookView.tsx'), /<MoreSheet /, '«Ещё» holds the rest');
assert.match(read('components/looks/LookView.tsx'), /<OverlayOutlet \/>/, 'app-wide windows show over the opened look');
// Every action that was on the frame's tools is somewhere: the primary, share and the heart on the look, the rest in «Ещё».
for (const key of ["'edit'", "'details'", "'remove'"]) assert.ok(screen.includes(`key: ${key}`), `favourites: ${key}`);
for (const source of [screen, history]) { assert.match(source, /download=\{/, '«Скачать» in sight'); assert.match(source, /compare=\{/, '«До | После» on the photo'); }
for (const key of ["'details'", "'check'"]) assert.ok(history.includes(`key: ${key}`), `try-ons: ${key}`);
assert.match(screen, /key: 'remove'[^}]*danger: true/, 'deleting is labelled and marked');
assert.match(screen, /handleRemove\(/, 'delete asks first');
assert.match(screen, /<LookEditor/, 'rename and change the pieces');
assert.match(screen, /sharing\.offer\(/, 'share a try-on');
assert.match(screen, /useGallerySave\(/, 'download to the gallery');
assert.match(screen, /<PhotoViewer /, 'the photo full screen');
assert.match(history, /store\.poll\(/, 'a try-on waiting for its check can be checked again');
assert.match(history, /useSaveLook\(/, 'a try-on can be kept');
assert.match(screen + history, /onOpenItem/, 'a garment of a try-on opens in the wardrobe');
for (const source of [screen, history, read('components/looks/LooksGrid.tsx'), read('components/looks/LookView.tsx'), read('components/looks/LookPicture.tsx')]) {
  assert.ok(!/borderRadius: 999|PaperSurface|paperFor|LookCover|<Chip\b|<FilmFrame|TRYLOOK 400|mono\(/.test(source), 'no film jargon, papers, chips, pills or mono notes');
}
console.log('PASS: Образы — a plain grid, the opened look whole, every action in reach');
