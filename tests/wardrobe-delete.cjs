// Deleting garments where the owner looks for it: under the garment in the light and in «Все вещи», several at once; always asked
// first. And the window of try-ons opens on the one just started, not on whichever began first.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');

const screen = read('screens/WardrobeScreen.tsx');
const remove = screen.split('const askDelete = useCallback(')[1].split('\n  );')[0];
assert.match(remove, /Alert\.alert\(/, 'asked first');
assert.match(remove, /style: 'destructive'/);
assert.match(remove, /onItemsChange\(latest => latest\.filter\(item => !gone\.has\(item\.id\)\)\)/, 'one change for all of them');
assert.ok((screen.match(/onItemsChange\(\(?latest\)? => latest\.filter/g) || []).length === 1, 'one way to delete');
assert.match(screen, /<Collection [\s\S]*?onDelete=\{askDelete\}/);

const collection = read('components/wardrobe/Collection.tsx');
assert.match(collection, /<IconButton icon=\{Trash2\}[^>]*onPress=\{\(\) => onDelete\(\[item\.id\]\)\}/, 'the bin beside the name of the garment in the light');
assert.match(collection, /neighbourIndex\(place\.current\.index, list\.length \|\| count\)/, 'the last one deleted: the garment before it, not the add place');
assert.match(collection, /<AllItemsSheet [\s\S]*?onDelete=\{onDelete\}/);

const sheet = read('components/wardrobe/AllItemsSheet.tsx');
assert.match(sheet, /const \[leaving, setLeaving\] = useState<string\[\] \| null>\(null\)/);
assert.match(sheet, /disabled=\{!leaving\.length\}/, 'nothing marked: nothing to delete');
assert.match(sheet, /if \(!visible\) setLeaving\(null\)/, 'closed, the marks are forgotten');
assert.match(sheet, /onDelete\?\.\(leaving, \(\) => setLeaving\(null\)\)/, 'the marks stay when the answer is «Отмена»');

const dock = read('components/GenerationDock.tsx');
const started = dock.split('const started = useCallback(')[1].split('}, [')[0];
assert.match(started, /openWindow\(id\)/);
assert.match(started, /setScrollTo\(\{ key: id, at: Date\.now\(\) \}\)/, 'also in a window already open («Примерить снова»)');
assert.ok(!/openWindow\(0\)/.test(dock));
const stage = read('components/GenerationStage.tsx');
assert.match(stage, /pages\.findIndex\(page => page\.key === scrollTo\.key\)/, 'by its key: it may join the pages a moment later');
console.log('PASS: garments are deleted from the light and from the grid, asked first; the window opens on the try-on just started');
