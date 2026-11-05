// Several photos at once: one at a time, retry per photo, cancel, and nothing paid starts by itself.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const q = require('../src/domain/addQueue.ts');

let n = 0;
const makeId = () => `e${++n}`;
const start = count => q.enqueue([], Array.from({ length: count }, (_, i) => `file://${i}.jpg`), makeId).queue;
const stages = queue => queue.map(entry => entry.stage);

// Bounded; the rest is counted, not lost silently.
const big = q.enqueue([], Array.from({ length: 13 }, (_, i) => `u${i}`), makeId);
assert.equal(big.queue.length, q.MAX_BATCH);
assert.equal(big.dropped, 3);
assert.equal(q.roomInQueue(big.queue), 0);
const topUp = q.enqueue(big.queue, ['more'], makeId);
assert.equal(topUp.dropped, 1);
assert.equal(topUp.queue.length, q.MAX_BATCH);
assert.ok(big.queue.every(entry => entry.stage === 'waiting'));

// One at a time, in order.
let queue = start(3);
const [a, b, c] = queue.map(entry => entry.id);
assert.equal(q.nextToRun(queue).id, a);
queue = q.markAnalyzing(queue, a);
assert.equal(q.nextToRun(queue), null, 'none while one is being read');
queue = q.markLanded(queue, a, 'item-a', false);
assert.equal(queue[0].stage, 'done');
assert.equal(q.queueSummary(queue).landed, 1);
assert.equal(q.nextToRun(queue).id, b);

// A low-confidence photo is flagged; failure is per photo, with a retry.
queue = q.markAnalyzing(queue, b);
queue = q.markLanded(queue, b, 'item-b', true);
assert.equal(q.queueSummary(queue).review, 1);
queue = q.markAnalyzing(queue, c);
queue = q.markFailed(queue, c, 'network');
assert.equal(queue[2].stage, 'failed');
assert.equal(q.nextToRun(queue), null, 'a failed one does not run by itself');
assert.equal(q.queueSummary(queue).active, false);
queue = q.retryEntry(queue, c);
assert.equal(q.nextToRun(queue).id, c);
assert.equal(queue[2].error, undefined);
queue = q.markAnalyzing(queue, c);
queue = q.markLanded(queue, c, 'item-c', false);
assert.deepEqual([q.queueSummary(queue).total, q.queueSummary(queue).landed, q.queueSummary(queue).failed], [3, 3, 0]);

// The paid flat starts from its button only: not in the batch, not on a single add, not at the first look.
{
  const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  for (const file of ['src/components/useAddQueue.ts', 'src/domain/addQueue.ts', 'src/components/onboarding/FirstLook.tsx']) assert.ok(!/flattenGarment/.test(read(file)), file);
  const screen = read('src/screens/WardrobeScreen.tsx');
  assert.equal(screen.match(/flattenGarment\(/g).length, 2, 'the card and the draft');
  assert.match(screen, /const flattenExisting = async[\s\S]*?flattenGarment\(/);
  assert.match(screen, /const flattenDraft = async[\s\S]*?aiConsent\.ensure\(\)[\s\S]*?flattenGarment\(/);
  const applyAi = screen.split('const applyAi = async')[1].split('const handleAnalyze')[0];
  assert.ok(!/flattenGarment|flattenDraft\(/.test(applyAi), 'the analysis starts no flat');
  assert.match(screen, /onPress=\{\(\) => \{ void flattenDraft\(\); \}\}/);
  assert.match(screen, /onPress=\{\(\) => \{ void flattenExisting\(detail\); \}\}/);
  assert.ok(!/only_for/.test(read('src/services/ai.ts')));
  assert.match(read('src/components/studio/AddQueueStrip.tsx'), /Выровнять фото/, 'said after a batch');
  for (const file of ['help.ts', 'help.en.ts', 'help.zh.ts']) assert.match(read(`src/data/${file}`), /Выровнять фото|Smooth the photo|整理照片/, file);
}

// Waiting for consent: nothing has been sent yet, and it runs again once given.
let consent = start(2);
consent = q.markFailed(consent, consent[0].id, 'consent');
consent = q.retryFailed(consent, 'consent');
assert.equal(consent[0].stage, 'waiting');

// Leaving the app: the cut-off photo runs again by itself.
let leaving = start(2);
leaving = q.markAnalyzing(leaving, leaving[0].id);
leaving = q.markInterrupted(leaving, leaving[0].id);
assert.deepEqual(stages(leaving), ['waiting', 'waiting']);

// A closed app, read back: what was being read goes again; a queue written before flats went behind the button reads as landed.
let closed = start(3);
closed = q.markAnalyzing(closed, closed[0].id);
closed = q.markLanded(closed, closed[0].id, 'i', false);
closed = q.markAnalyzing(closed, closed[1].id);
const reread = q.recoverQueue(q.decodeAddQueue(JSON.parse(JSON.stringify(closed))));
assert.deepEqual(stages(reread), ['done', 'waiting', 'waiting']);
assert.equal(reread[0].itemId, 'i');
assert.deepEqual(q.decodeAddQueue([{ id: 'old', uri: 'u', stage: 'flat', askFlat: true, itemId: 'i' }]).map(entry => [entry.stage, entry.askFlat]), [['done', undefined]]);
assert.deepEqual(q.decodeAddQueue('junk'), []);
assert.deepEqual(q.decodeAddQueue([{ id: 'x' }, null, { id: 'x', uri: 'u', stage: 'nonsense' }]), []);

// Cancel: nothing further starts, an item in the wardrobe stays.
let stop = start(3);
stop = q.markAnalyzing(stop, stop[0].id);
stop = q.markLanded(stop, stop[0].id, 'kept', false);
const cancelled = q.cancelQueue(stop);
assert.deepEqual(stages(cancelled), ['done', 'cancelled', 'cancelled']);
assert.equal(q.nextToRun(cancelled), null);
let reading = start(1);
reading = q.markAnalyzing(reading, reading[0].id);
assert.deepEqual(stages(q.cancelQueue(reading)), ['cancelled'], 'a photo being read does not land');

// A result that comes after a cancel cannot fail or requeue it.
const late = q.cancelQueue(reading);
assert.deepEqual(stages(q.markFailed(late, late[0].id, 'network')), ['cancelled']);
assert.deepEqual(stages(q.markInterrupted(late, late[0].id)), ['cancelled']);

// A finished batch: the next one starts clean; what can be retried stays and keeps its place.
const done = q.markLanded(q.markAnalyzing(start(1), `e${n}`), `e${n}`, 'i', false);
assert.equal(q.enqueue(done, ['new'], makeId).queue.length, 1);
let withFailed = start(2);
withFailed = q.markFailed(withFailed, withFailed[0].id, 'network');
withFailed = q.markLanded(q.markAnalyzing(withFailed, withFailed[1].id), withFailed[1].id, 'i', false);
const again = q.enqueue(withFailed, ['new'], makeId).queue;
assert.deepEqual(stages(again), ['failed', 'waiting']);
assert.equal(q.clearFinished(withFailed).length, 0, 'closing the strip empties it');

assert.equal(q.needsCheck({ needsReview: true }), true);
assert.equal(q.needsCheck({ backgroundRemoved: false }), true);
assert.equal(q.needsCheck({ backgroundRemoved: true }), false);
assert.equal(q.needsCheck({}), false);

// The single add is not touched: its picker still crops one photo, and only the batch asks for several.
const picker = fs.readFileSync(path.join(__dirname, '../src/components/usePhotoPicker.tsx'), 'utf8');
assert.ok(!picker.includes('allowsMultipleSelection'));
const screen = fs.readFileSync(path.join(__dirname, '../src/screens/WardrobeScreen.tsx'), 'utf8');
assert.match(screen, /aiConsent\.ensure\(\)\)\) \{ Alert\.alert\(t\('Нужно согласие'\)[\s\S]*allowsMultipleSelection: true, selectionLimit: room/, 'the consent comes before the gallery');

// A photo over the limit: its own error, no retry, no place taken; a path written down before an update is re-anchored on reading.
{
  assert.equal(q.requestOutcome(413, false), 'tooLarge');
  assert.equal(q.requestOutcome(413, true), 'tooLarge');
  assert.equal(q.requestOutcome(500, false), 'network');
  assert.equal(q.requestOutcome(undefined, false), 'network');
  assert.equal(q.requestOutcome(undefined, true), 'interrupted');
  const running = q.markAnalyzing(q.enqueue([], ['x'], () => 'big').queue, 'big');
  const big413 = q.markFailed(running, 'big', 'tooLarge');
  assert.equal(big413[0].error, 'tooLarge');
  assert.equal(q.canRetry(big413[0]), false);
  assert.deepEqual(q.retryEntry(big413, 'big'), big413);
  assert.deepEqual(q.retryFailed(big413), big413);
  assert.equal(q.roomInQueue(big413), q.MAX_BATCH);
  assert.equal(q.queueSummary(big413).retryable, 0);
  assert.equal(q.queueSummary(big413).failed, 1);
  assert.equal(q.decodeAddQueue(JSON.parse(JSON.stringify(big413)))[0].error, 'tooLarge');
  const network = q.markFailed(running, 'big', 'network');
  assert.equal(q.retryEntry(network, 'big')[0].stage, 'waiting');

  assert.equal(q.uploadResize(4096, 3000), null);
  assert.deepEqual(q.uploadResize(6000, 4000), { width: 4096 });
  assert.deepEqual(q.uploadResize(4000, 6000), { height: 4096 });

  const stored = [{ id: 'a', uri: 'old/photos/a.jpg', stage: 'waiting' }, { id: 'b', uri: 'bad', stage: 'waiting' }];
  const anchored = q.decodeAddQueue(stored, uri => uri === 'bad' ? undefined : uri.replace('old', 'new'));
  assert.deepEqual(anchored.map(entry => entry.uri), ['new/photos/a.jpg']);
  const hook = fs.readFileSync(path.join(__dirname, '../src/components/useAddQueue.ts'), 'utf8');
  assert.match(hook, /decodeAddQueue\(value, reanchorPhoto\)/);
  assert.ok(!/loadValidated\([^)]*, decodeAddQueue\)/.test(hook), 'every read of the queue re-anchors');
  const manipulated = hook.match(/async function uprightCopy[\s\S]*?\n}\n/)[0];
  for (const name of ['source', 'rendered', 'scaling', 'resized']) assert.match(manipulated, new RegExp(`finally \\{ ${name}\\.release\\(\\); \\}`));
  assert.ok(!/compress: 1\b/.test(manipulated));
}

// Dialogs change the newest list, so what the queue landed while they were open stays.
{
  const screen = fs.readFileSync(path.join(__dirname, '../src/screens/WardrobeScreen.tsx'), 'utf8');
  const calls = screen.match(/onItemsChange\([^\n]*/g);
  assert.ok(calls.length >= 5);
  calls.forEach(call => assert.match(call, /onItemsChange\(\(?latest\)? =>/, call));
}

console.log('PASS: add queue runs one photo at a time and starts nothing paid');
