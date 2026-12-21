// The closed beta's try-on rules: the photo's two tiers (mirroring the server), the plan, what a failed try-on needs,
// and the status line that only moves forward.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const root = path.join(__dirname, '..');
const fit = require(path.join(root, 'src/domain/photoFitness.ts'));
const plans = require(path.join(root, 'src/domain/plan.ts'));
const fail = require(path.join(root, 'src/domain/tryOnFailure.ts'));
const line = require(path.join(root, 'src/domain/tryOnLine.ts'));

// Photo tiers: the same lists as ai-server/photo_check.py (BLOCKING / WARNING), when that file is here.
assert.deepEqual([...fit.BLOCKING_PHOTO_ISSUES], ['person', 'face', 'people', 'head', 'feet', 'small']);
assert.deepEqual([...fit.WARNING_PHOTO_ISSUES], ['arms', 'hands', 'coat']);
const server = path.join(root, 'ai-server/photo_check.py');
if (fs.existsSync(server)) {
  const source = fs.readFileSync(server, 'utf8');
  const list = name => { const m = new RegExp(`^${name} = \\(([^)]*)\\)`, 'm').exec(source); return m ? [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1]) : null; };
  if (list('BLOCKING')) assert.deepEqual(list('BLOCKING'), [...fit.BLOCKING_PHOTO_ISSUES], 'the app mirrors the server');
  if (list('WARNING')) assert.deepEqual(list('WARNING'), [...fit.WARNING_PHOTO_ISSUES], 'the app mirrors the server');
}
assert.equal(fit.photoTier([]), 'ok');
assert.equal(fit.photoTier(['arms']), 'warning');
assert.equal(fit.photoTier(['arms', 'feet']), 'blocking');
for (const code of fit.BLOCKING_PHOTO_ISSUES) assert.equal(fit.photoTier([code]), 'blocking', code);
assert.equal(fit.photoTier(['unknown-code']), 'ok', 'an unknown code from a newer server holds nothing back');
assert.equal(fit.mainIssue(['coat', 'small', 'person']), 'person', 'the most basic problem is said first');
assert.equal(fit.mainIssue(['hands', 'arms']), 'arms');
// Verdicts: checking waits, a failed check is «unchecked» (allowed after a tap), a blocking photo never starts.
const v = (status, issues) => fit.photoVerdict(status, issues);
assert.equal(v('checking').tier, 'checking');
assert.equal(v('failed').tier, 'unchecked');
assert.equal(v('none').tier, 'unchecked');
assert.equal(v('done', ['feet']).issue, 'feet');
assert.equal(fit.canStartOn(v('done', ['feet'])), false);
assert.equal(fit.canStartOn(v('checking')), false);
assert.equal(fit.canStartOn(v('done', ['arms'])), true);
assert.equal(fit.canStartOn(v('failed')), true, 'a check that failed lets the person decide');
assert.equal(fit.startsByItself(v('done', [])), true);
assert.equal(fit.startsByItself(v('done', ['arms'])), false, 'a warning is said before anything starts');
assert.equal(fit.startsByItself(v('failed')), false, 'never on an unchecked photo by itself');
assert.equal(fit.startsByItself(v('done', ['arms']), { warningsToo: true }), true);
assert.equal(fit.startsByItself(v('done', ['small']), { warningsToo: true }), false);
assert.deepEqual(fit.knownProblems(['feet', 'x', 3]), ['feet']);

// The plan from /auth/me: beta grants, the free daily default, an older server without one.
const me = { login: 'a', plan: { kind: 'beta', credits: 25, used: 2, remaining: 23, renewsAt: '2027-01-12T00:00:00Z' } };
const plan = plans.readPlan(me);
assert.deepEqual({ ...plan, renewsAt: undefined }, { kind: 'beta', credits: 25, used: 2, remaining: 23, renewsAt: undefined });
assert.equal(plan.renewsAt, Date.parse('2027-01-12T00:00:00Z'));
assert.equal(plans.readPlan({ login: 'a' }), undefined);
assert.equal(plans.readPlan({ plan: { kind: 'free', credits: null, remaining: null } }), undefined, 'no daily limit: nothing to show');
assert.equal(plans.readPlan({ kind: 'beta', credits: 25, used: 25, remaining: 0 }).remaining, 0, 'a 429 body carries the plan itself');
assert.equal(plans.planExhausted(plans.readPlan({ plan: { kind: 'beta', credits: 25, used: 25, remaining: 0 } })), true);
assert.equal(plans.planExhausted(undefined), false, 'unknown never holds anything back');
assert.equal(plans.planAfterStart(plan).remaining, 22);
assert.equal(plans.planTime(1798675200), 1798675200000);

// What a try-on that did not finish needs.
const k = (status, error, p) => fail.failureKind({ status, error, plan: p });
assert.equal(k('retry', 'Network request failed'), 'offline');
assert.equal(k('retry', 'Failed to fetch'), 'offline');
assert.equal(k('retry', 'Не удалось отправить фото. Проверь интернет и попробуй ещё раз.'), 'offline');
assert.equal(k('retry', 'Сервер не ответил вовремя. Проверь соединение и попробуй ещё раз.'), 'offline');
assert.equal(k('failed', 'Примерки на этот период закончились (25 из 25). Новые появятся 12 января.'), 'limit');
assert.equal(k('failed', 'Для этой примерки недостаточно дневного лимита (5). Попробуй завтра.'), 'limit');
assert.equal(k('failed', 'Дневной лимит сервиса исчерпан. Попробуй завтра.'), 'busy', 'the service-wide cap is not the account\'s limit');
assert.equal(k('failed', 'Сейчас очень много примерок. Попробуй через пару минут.'), 'busy');
assert.equal(k('failed', 'Слишком много примерок сразу. Дождись, пока одна из них закончится.'), 'busy');
const refusal = 'Это фото не подходит: не видно стоп, человек слишком далеко. Выбери другое фото — лимит не списан.';
assert.equal(k('failed', refusal), 'photo');
assert.deepEqual(fail.refusedProblems(refusal), ['feet', 'small']);
assert.equal(fail.photoReason(refusal), 'Не видно стоп, человек слишком далеко');
assert.equal(k('failed', 'Не получилось одеть фото: на снимке не видно ног. Лимит не списан.'), 'server');
assert.equal(k('failed', 'Модель не ответила', { kind: 'beta', credits: 25, used: 25, remaining: 0 }), 'limit');
assert.equal(k('retry', 'Примерка ещё не завершена. Повтори проверку результата.'), 'server');
assert.equal(fail.humanReason('AI returned non-JSON (502): <html>'), '');
assert.equal(fail.humanReason('Не получилось одеть фото: на снимке не видно ног. Лимит не списан.'), 'Не получилось одеть фото: на снимке не видно ног.');
assert.equal(fail.humanReason('Не удалось выполнить запрос. Попробуй ещё раз.'), '');
assert.deepEqual([0, 1, 2, 7].map(fail.autoRetrySeconds), [10, 20, 30, 30]);

// The status line: forward only, whatever the server reports, in any window.
const ledger = line.createLineLedger();
const steps = ['upload', 'queue', 'queue', 'outfit', 'queue', 'upload', 'composite', 'outfit', null];
const said = steps.map(stage => ledger.advance('job', stage, 3).step);
for (let i = 1; i < said.length; i++) assert.ok(said[i] >= said[i - 1], `step ${i} never goes back: ${said}`);
assert.deepEqual(said, [0, 1, 1, 2, 2, 2, 3, 3, 3]);
const q = line.createLineLedger();
assert.equal(q.advance('j', 'queue', 4).position, 4);
assert.equal(q.advance('j', 'queue', 2).position, 2);
assert.equal(q.advance('j', 'queue', 5).position, 2, 'the queue only gets shorter');
assert.equal(line.lineStep(undefined), line.DRESSING, 'no stage known yet: the look is being put on');

// The wiring: every try-on window says its status through the one forward-only line, never the old stage words.
const read = file => fs.readFileSync(path.join(root, 'src/components', file), 'utf8');
for (const file of ['GenerationDock.tsx', 'FittingRoom.tsx', 'onboarding/FirstLook.tsx']) {
  assert.match(read(file), /tryOnLine\(/, file);
  assert.ok(!/tryOnStatusLabel\(/.test(read(file)), `${file}: no backward-moving labels`);
}
// The first run never starts the try-on before the photo has been judged.
const first = read('onboarding/FirstLook.tsx');
const start = first.indexOf('const start = async');
assert.ok(first.indexOf('checkPhoto(', start) < first.indexOf('store.start(', start), 'the photo is checked before the first try-on');
// A try-on never starts by itself on anything but a clean photo.
assert.match(read('GenerationDock.tsx'), /canSend\(look\) && startsByItself\(photoRef\.current\) && await send\(look\)/);
console.log('PASS: beta try-on — photo tiers mirror the server, plan, failure kinds, forward-only status line');
