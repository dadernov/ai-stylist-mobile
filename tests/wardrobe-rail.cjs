// The wardrobe rail's motion: flicks are never lost, ends and small lists hold; the sizes of prints and names. (How the
// garments hang is tests/room-rail.cjs.)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const m = require('../src/components/studio/railMotion.ts');

const open = { min: -Infinity, max: Infinity };
const snap = args => m.snapTarget({ anchor: 5, origin: 5, ...open, ...args });
// A placed drop goes to the nearest piece.
assert.equal(snap({ position: 5.4, velocityX: 0 }), 5);
assert.equal(snap({ position: 5.6, velocityX: 0.1 }), 6);
// A flick left moves forward however short the drag was; a flick right moves back.
assert.equal(snap({ position: 5.05, velocityX: -1 }), 6);
assert.equal(snap({ position: 4.95, velocityX: 1 }), 4);
// A flick during the previous landing counts on top of it, in both directions of the anchor.
assert.equal(snap({ position: 4.5, origin: 4.3, velocityX: -1 }), 6, 'second flick is not swallowed');
assert.equal(snap({ position: 5.5, origin: 5.7, anchor: 6, velocityX: 1 }), 5);
// Ten flicks in a row, each begun mid-flight, advance ten pieces.
let anchor = 0;
for (let flick = 0; flick < 10; flick++) {
  const origin = anchor - 0.6;
  anchor = m.snapTarget({ position: origin + 0.1, velocityX: -1.2, anchor, origin, ...open });
}
assert.equal(anchor, 10);
// Dragging back then flicking forward returns to the piece it left.
assert.equal(snap({ position: 4.6, velocityX: -1 }), 5);
// A dragged-through piece is not landed behind.
assert.equal(snap({ position: 6.3, velocityX: -1 }), 7);
// The hardest flick is bounded, and ends hold.
assert.ok(snap({ position: 5.1, velocityX: -9 }) - 5 <= m.MAX_FLICK_STEPS);
assert.ok(snap({ position: 5.1, velocityX: -9 }) >= 7, 'a hard flick travels further');
assert.equal(m.snapTarget({ position: 1, velocityX: -3, anchor: 1, origin: 1, min: 0, max: 1 }), 1);
assert.equal(m.snapTarget({ position: 0, velocityX: 3, anchor: 0, origin: 0, min: 0, max: 1 }), 0);

// Lists of every small size.
assert.deepEqual(m.railWindow(7, 0, 0), []);
assert.deepEqual(m.railWindow(7, 0, 1), [7]);
assert.deepEqual(m.railWindow(7, 0, 2), [7, 8]);
assert.deepEqual(m.railWindow(8, 1, 2), [7, 8]);
assert.equal(m.railWindow(4, 0, 3).length, 7);
assert.deepEqual(m.railBounds(4, 1, 2), { min: 3, max: 4 });
assert.deepEqual(m.railBounds(4, 0, 1), { min: 4, max: 4 });
assert.equal(m.railBounds(4, 0, 3).max, Infinity);
assert.equal(m.mod(-1, 5), 4);
assert.equal(m.mod(3, 0), 0);

// The rubber band follows inside the rail, and gives less than the reach past it.
assert.equal(m.rubberBand(0.5, 0, 1), 0.5);
assert.ok(m.rubberBand(3, 0, 1) < 1.22 && m.rubberBand(3, 0, 1) > 1);
assert.ok(m.rubberBand(-3, 0, 1) > -0.22 && m.rubberBand(-3, 0, 1) < 0);
assert.ok(m.rubberBand(1.2, 0, 1) < m.rubberBand(1.6, 0, 1));

// One tick per piece passing the centre, none while wobbling at the same one.
assert.equal(m.centreTick(5.1, 5), null);
assert.equal(m.centreTick(5.5, 5), null);
assert.equal(m.centreTick(5.8, 5), 6);
assert.equal(m.centreTick(-1.1, 0), -1);

// A box fits the side by its longer edge; an unmeasured picture is a square.
assert.deepEqual(m.fitBox(0.5, 200), { width: 100, height: 200 });
assert.deepEqual(m.fitBox(2, 200), { width: 200, height: 100 });
assert.deepEqual(m.fitBox(undefined, 200), { width: 200, height: 200 });
assert.deepEqual(m.fitBox(0, 200), { width: 200, height: 200 });
// In a portrait room a piece takes the height it is given; a wide one is held by the width.
assert.deepEqual(m.fitBox(0.8, 300, 375), { width: 300, height: 375 });
assert.deepEqual(m.fitBox(0.5, 300, 375), { width: 187.5, height: 375 });
assert.deepEqual(m.fitBox(2, 300, 375), { width: 300, height: 150 });
assert.deepEqual(m.fitBox(null, 300, 375), { width: 300, height: 300 }, 'an unmeasured picture is a square within the room');
// Native echoes count only off the finger and after the discard window.
assert.equal(m.echoCounts({ dragging: true, now: 100, staleUntil: 0 }), false);
assert.equal(m.echoCounts({ dragging: false, now: 100, staleUntil: 150 }), false);
assert.equal(m.echoCounts({ dragging: false, now: 150, staleUntil: 150 }), true);
assert.equal(m.nearestPlace(2.5, 0, 2), 2);
assert.equal(m.nearestPlace(-3.2, 0, 2), 0);
// The focused piece removed: the next one steps in, the last one's neighbour is the new last, an empty list stays at 0.
assert.equal(m.neighbourIndex(2, 5), 2);
assert.equal(m.neighbourIndex(4, 4), 3);
assert.equal(m.neighbourIndex(0, 0), 0);

// A print's picture is centred in its box.
const printed = m.printRect({ width: 100, height: 100 });
assert.ok(Math.abs(printed.x - 8) < 1e-9 && Math.abs(printed.y - 4) < 1e-9 && Math.abs(printed.width - 84) < 1e-9 && Math.abs(printed.height - 92) < 1e-9);
// A name under a paper: its longest word fits the width, never broken across lines; short names keep the full size.
assert.equal(m.wordFitSize('Шёлковая рубашка', 134, 17), 17);
assert.ok(m.wordFitSize('Белая плиссированная юбка миди', 134, 17) < 17, 'a long word sets a long name smaller');
assert.ok(m.wordFitSize('Белая плиссированная юбка миди', 134, 17) * 0.6 * 'плиссированная'.length <= 134, 'and then it fits');
assert.equal(m.wordFitSize('Белая плиссированная юбка миди', 169, 17), 17, 'on a wider paper it fits as it is');
assert.equal(m.wordFitSize('Аааааааааааааааааааааааааааааааа', 134, 17), 13, 'never below the floor');
assert.equal(m.wordFitSize('', 134, 17), 17);
assert.equal(m.wordFitSize('Платье', 0, 17), 17);
// The name over the stage: a long one is set a step smaller, so it still reads as a title on two lines.
assert.equal(m.stageNameSize('Шёлковая рубашка', 358), 32);
assert.equal(m.stageNameSize('Шёлковая рубашка', 288), 30, 'a narrow phone');
assert.ok(m.stageNameSize('Белая плиссированная юбка миди', 358) < 32);
assert.ok(m.stageNameSize('Белая плиссированная юбка миди', 288) < m.stageNameSize('Белая плиссированная юбка миди', 358));
// A print's white border: 6 px at stage size, thinner on a small print, never gone.
assert.equal(m.printBorder(300), 6);
assert.equal(m.printBorder(150), 6);
assert.equal(m.printBorder(100), 4);
assert.equal(m.printBorder(40), 2);
assert.equal(m.printBorder(0), 2);

console.log('wardrobe-rail: ok');
