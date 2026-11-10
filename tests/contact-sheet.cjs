// «Подиум», Образы = the contact sheet: strips of film of one height, frames in order, try-ons numbered as exits, the
// frame kept when the roll changes, the enlarged frame whole on the stage with its number over the edge; the wiring.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const c = require('../src/components/contact/contact.ts');

// The top note: «1 кадр», «2–4 кадра», «5+ кадров».
for (const [n, key] of [[1, 'Образы · {count} кадр'], [3, 'Образы · {count} кадра'], [5, 'Образы · {count} кадров'], [11, 'Образы · {count} кадров'], [21, 'Образы · {count} кадр'], [0, 'Образы · {count} кадров']]) {
  assert.equal(c.framesKey(n, 'ru'), key, `${n}`);
}
// In English «21 frames», never «21 frame».
assert.equal(c.framesKey(21, 'en'), 'Образы · {count} кадров');
assert.equal(c.framesKey(1, 'en'), 'Образы · {count} кадр');

// The film: whole frames across the screen, never under 64 pt, every strip the same height.
for (const width of [320, 375, 390, 430, 768]) {
  const g = c.filmGeometry(width);
  assert.ok(g.columns >= 4, `${width}: at least four frames a strip`);
  assert.ok(g.frameWidth >= 64 && g.frameWidth <= 84, `${width}: frame ${g.frameWidth}`);
  assert.ok(g.columns * g.frameWidth <= width - 2 * c.FILM_SIDE, `${width}: the strip fits the screen`);
  assert.ok(g.inset >= c.FILM_SIDE, `${width}: centred with its margin`);
  assert.equal(g.rowHeight, g.stripHeight + c.STRIP_GAP);
  assert.ok(g.photoHeight > g.frameWidth - 8, 'a portrait window');
}
assert.deepEqual(c.strips(7, 3), [[0, 1, 2], [3, 4, 5], [6]]);
assert.deepEqual(c.strips(0, 5), []);
assert.deepEqual(c.strips(5, 5), [[0, 1, 2, 3, 4]]);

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
for (const [content, row] of [[703, 128], [565, 136], [770, 128], [466, 136]]) {
  const h = c.stageHeight(content, row, 208);
  assert.ok(h >= 132 && h <= 380, `${content}: ${h}`);
  assert.ok(content - 208 - h >= Math.round(row * 1.3) || (h === 132 && content - 208 - h >= row - 10), `${content}: the film keeps more than a strip`);
}

// The wiring: the screen keeps every way a look or a try-on had.
const src = path.join(__dirname, '../src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');
const screen = read('screens/FavoritesScreen.tsx');
const history = read('components/GenerationHistory.tsx');
assert.match(screen + history, /<ContactSheet /, 'both rolls are the contact sheet');
assert.match(read('components/contact/ContactSheet.tsx'), /<FilmRoll /);
assert.match(read('components/contact/FilmRoll.tsx'), /<FlatList /, 'the film is a list');
assert.match(read('components/contact/FilmRoll.tsx'), /getItemLayout/, 'strips of one height: no measuring while scrolling');
assert.match(screen, /handleRemove\(/, 'delete asks first');
assert.match(screen, /<LookEditor/, 'rename and change the pieces');
assert.match(screen, /sharing\.offer\(/, 'share a try-on');
assert.match(screen, /useGallerySave\(/, 'download to the gallery');
assert.match(screen, /<PhotoViewer /, 'the photo full screen');
assert.match(history, /store\.poll\(/, 'a try-on waiting for its check can be checked again');
assert.match(history, /useSaveLook\(/, 'a try-on can be kept');
assert.match(screen + history, /onOpenItem/, 'a garment of a try-on opens in the wardrobe');
for (const source of [screen, read('components/contact/FilmRoll.tsx'), read('components/contact/FrameStage.tsx')]) {
  assert.ok(!/borderRadius: 999|PaperSurface|paperFor|LookCover|<Chip\b/.test(source), 'nothing of the old covers, papers, chips or pills');
}
console.log('PASS: the contact sheet — strips, frame and exit numbers, the chosen frame, the enlarged frame, every way kept');
