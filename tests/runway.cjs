// «Подиум», Примерка = the runway: exit numbers from the journal, what the stage opens on, how long a look took, where the
// giant number stands (never into the caption, never past its share of the width), a display line that fits its bar, and
// the wiring the screen depends on (one way to ask for a try-on, the generation view untouched, the wardrobe's numbers).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const r = require('../src/components/runway/runway.ts');
const src = path.join(__dirname, '../src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');

// What the stage opens on: a running try-on, one whose reveal is owed, one that just ended; otherwise the runway.
const now = 10 * 60 * 60 * 1000;
const owesNothing = () => false;
assert.equal(r.openingExit([], now, owesNothing), null);
assert.equal(r.openingExit([{ id: 'p', status: 'pending', createdAt: 0 }], now, owesNothing), 'p', 'running, however old');
assert.equal(r.openingExit([{ id: 'o', status: 'succeeded', createdAt: 0, result: { imageUri: 'x', updatedAt: 1000 } }], now, id => id === 'o'), 'o', 'its reveal is owed');
assert.equal(r.openingExit([{ id: 'f', status: 'succeeded', createdAt: now - 70000, result: { imageUri: 'x', updatedAt: now - 10000 } }], now, owesNothing), 'f', 'just landed');
assert.equal(r.openingExit([{ id: 'old', status: 'succeeded', createdAt: 0, result: { imageUri: 'x', updatedAt: now - r.FRESH_EXIT_MS - 1 } }], now, owesNothing), null, 'an old one waits in the journal');
assert.equal(r.openingExit([{ id: 'e', status: 'failed', createdAt: now - 60000 }], now, owesNothing), 'e', 'a failure just now is said');
assert.equal(r.openingExit([{ id: 'fut', status: 'succeeded', createdAt: 0, result: { imageUri: 'x', updatedAt: now + 3600000 } }], now, owesNothing), null, 'a clock far ahead is not «just now»');

// How long it took: only for a look this app ran, and only when the clocks make sense.
assert.equal(r.readySeconds({ id: 'a', status: 'succeeded', createdAt: 0, result: { imageUri: 'x', updatedAt: 52400 } }), 52);
assert.equal(r.readySeconds({ id: 'a', status: 'succeeded', createdAt: 0, context: 'legacy:7', result: { imageUri: 'x', updatedAt: 52000 } }), null, 'an imported look');
assert.equal(r.readySeconds({ id: 'a', status: 'succeeded', createdAt: 10000, result: { imageUri: 'x', updatedAt: 9000 } }), null, 'clocks apart');
assert.equal(r.readySeconds({ id: 'a', status: 'succeeded', createdAt: 0, result: { imageUri: 'x', updatedAt: 3 * 60 * 60 * 1000 } }), null, 'hours: not a take');
assert.equal(r.readySeconds({ id: 'a', status: 'pending', createdAt: 0 }), null);

// The giant number: within 38 % of the width, bleeding a little off the edge, rising a third over the photo; the caption
// starts after it, so the two never meet, at 320 and on a wide phone, for two and three digits.
for (const width of [320, 375, 390, 430]) {
  for (const text of ['08', '128']) {
    const p = r.exitPlacement(text, width, Math.min(96, Math.round(width * 0.24)), 0.3);
    assert.ok(p.width <= width * 0.38 + 1, `${text} at ${width}: ${p.width} wide`);
    assert.ok(p.left < 0 && -p.left <= p.width * 0.07, 'a slight bleed off the edge');
    assert.ok(p.captionLeft >= p.left + p.width + 8, 'the caption stands clear of the digits');
    assert.ok(width - p.captionLeft - 16 >= 150, `room for a name beside it at ${width}`);
    assert.ok(p.rise > 0 && p.rise < p.digits / 2, 'it rises over the edge, not into the figure');
    assert.ok(Math.abs(p.top + p.digitTop + p.rise) < 1, 'its digits start exactly `rise` over the photo\'s edge');
    assert.ok(Math.abs(p.below - (p.digits - p.rise)) < 1.01);
  }
}
const flat = r.exitPlacement('08', 390, 90, 0);
assert.equal(flat.rise, 0, 'while it runs the number keeps under the picture');

// A display line set on one line: the bar's label shrinks to its room, never below its floor; CJK is wider per glyph.
assert.equal(r.displayFit('Примерить', 400, 28), 28);
const tight = r.displayFit('Добавить фото', 200, 28, 17);
assert.ok(tight < 28 && r.displayWidth('Добавить фото', tight) <= 200 + 0.5);
assert.ok(r.displayWidth('试穿', 20) > r.displayWidth('ab', 20));
assert.ok(r.noteWidth('Выход 08 →', 11) > 60 && r.noteWidth('Выход 08 →', 11) < 100);

// A note that wraps never starts a line with its dot.
assert.equal(r.noteLine('3 вещи', '', 'Готово за 52 с', null), '3 вещи\u00A0· Готово за 52 с');

// The garments keep the wardrobe's numbers: the same sections in the same order.
assert.match(read('screens/WardrobeScreen.tsx'), /const sectionOptions = COLLECTION_SECTIONS;/, 'one section list');
assert.match(read('components/FittingRoom.tsx'), /collectionOrder\(items, COLLECTION_SECTIONS\)/);

// The wiring: one way to ask for a try-on from the runway, the one generation view inside it, the flash only after a
// reveal that played here, no paper or pill of the older designs.
const room = read('components/FittingRoom.tsx');
assert.match(room, /const tryOn = useCallback\(\(\) => \{ if \(chosen\.current\.length\) dock\.prepare\(chosen\.current\); \}/);
// The owner (2026-11-11): no photo of the person before a try-on; the wardrobe is chosen right on the screen, and its bar
// sends the choice with the same one call (no sheet to slide away first).
assert.match(room, /<Chooser entries=\{entries\} selectedIds=\{selectedIds\} onToggle=\{onToggle\}/);
assert.match(room, /onTryOn=\{tryOn\}/, 'the bar asks through the one tryOn');
assert.ok(!/RunwayPhoto|PickerSheet|GarmentRow/.test(room), 'no photo and no picker sheet before a try-on');
assert.match(room, /!modelUri \? \{ label: t\('Добавить фото'\), onPress: onAddPhoto/, 'no photo: the button adds it');
assert.match(room, /!count \? \{ label: t\('Примерить'\), onPress: onTryOn, hint: [^}]*disabled: true \}/, 'nothing chosen: the button waits');
assert.match(room, /dock\.onSetupRemove\(id => setSelectedIds/, 'a «−» on the step takes it out of the choice');
assert.match(room, /<DevelopingImage key=\{current\.id\} revealKey=\{current\.id\}/);
// The flash goes off as the decoded result comes up under it (DevelopingImage flashCut), never over the person's photo.
assert.match(room, /flashCut/);
assert.match(room, /onRevealStart=\{\(\) => \{ revealing\.current = current\.id; setRevealingId\(current\.id\); setFlashShot\(shot => shot \+ 1\)/);
// A result arriving stands at once: no cross-fade from the person's photo; «До | После» alone moves between them.
assert.match(room, /fade\.setValue\(result \? 1 : 0\); \}, \[result\?\.imageUri\]\);/);
assert.ok(!/PaperBackdrop|paperFor|PillButton|borderRadius: 999|Glass/.test(room), 'nothing of the older rooms');
assert.ok(!/resizeMode="cover"/.test(room));
// The photo before a try-on is a crisp print: nothing laid over it (no falloff, no fades into the ground).
assert.ok(!/falloff|CycloramaBands|LinearGradient/.test(room), 'no oval or fade over the photo');
// «Примерить снова» from the small icon asks first; the exits follow the one rule.
assert.match(room, /const redo = \(\) => confirm\.ask\(pieces\.map\(item => item\.name\), \(\) => onRedo\(current\)\);/);
assert.match(room, /label=\{t\('Примерить снова'\)\} disabled=\{!pieces\.length\} onPress=\{redo\}/);
assert.match(room, /jobNumber\(jobs, current\.id\)/);
const poster = read('components/SharePoster.tsx');
assert.match(poster, /captureRef\(poster\.current, \{ format: 'jpg', quality: 0\.92, result: 'tmpfile', width: side, height: side \* 16 \/ 9 \}\)/, 'the card is captured as before');
assert.ok(!/PaperSurface|paperForLook/.test(poster), 'the card is the show\'s, not a paper');
console.log('PASS: runway — exit numbers, the opening exit, take time, the number beside its caption, display fit, wiring');
