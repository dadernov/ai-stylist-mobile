// The closed beta's app side: the plan from /auth/me and how the pass says it, the support window's queue rules, and the
// names that must not move (Expo Go's link and storage hang on the slug).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const { decodePlan, decodeTime, planLines } = require('../src/domain/plan.ts');
const q = require('../src/domain/supportQueue.ts');

// --- plan ---
assert.equal(decodePlan(undefined), null, 'an older server: no plan');
assert.equal(decodePlan({ kind: 'gold', credits: 5 }), null, 'an unknown kind is no plan');
const beta = decodePlan({ kind: 'beta', credits: 25, used: 2, remaining: 23, renewsAt: '2027-01-12T09:00:00Z' });
assert.deepEqual({ ...beta, renewsAt: undefined }, { kind: 'beta', credits: 25, used: 2, remaining: 23, renewsAt: undefined });
assert.equal(beta.renewsAt, Date.parse('2027-01-12T09:00:00Z'));
assert.equal(decodePlan({ kind: 'beta', credits: 25, used: 30 }).remaining, 0, 'remaining worked out, never below zero');
assert.equal(decodePlan({ kind: 'beta', credits: 25, remaining: 40 }).remaining, 25, 'never more than the allowance');
assert.equal(decodeTime(1768208400), 1768208400000, 'seconds become milliseconds');
assert.equal(decodeTime(1768208400000), 1768208400000);
assert.equal(decodeTime('nonsense'), undefined);

const t = (key, vars = {}) => Object.keys(vars).reduce((out, name) => out.split(`{${name}}`).join(String(vars[name])), key);
const now = Date.parse('2026-12-21T12:00:00Z');
const lines = planLines(beta, t, 'ru-RU', now);
assert.equal(lines.headline, 'Осталось 23 примерки');
assert.match(lines.detail, /^из 25, до 12 января$/);
const free = decodePlan({ kind: 'free', credits: 5, used: 2, remaining: 3 });
assert.deepEqual(planLines(free, t, 'ru-RU', now), { headline: 'Осталось 3 примерки', detail: 'из 5 на сегодня' });
const spent = planLines({ ...beta, remaining: 0 }, t, 'ru-RU', now);
assert.equal(spent.headline, 'Примерки закончились');
assert.match(spent.detail, /^Снова будут 12 января$/);
assert.equal(planLines({ kind: 'free', credits: 5, used: 5, remaining: 0 }, t, 'ru-RU', now).detail, 'Снова будут завтра');

// --- the support queue ---
assert.equal(q.screenField({ screen: 'fitting' }), 'fitting');
assert.equal(q.screenField({ screen: 'tryon-error', error: 'Не получилось.\n Лимит не списан.' }), 'tryon-error · Не получилось. Лимит не списан.');
assert.ok(q.screenField({ screen: 'x', error: 'a'.repeat(500) }).length <= 200, 'the screen field stays short');
assert.equal(q.canSend('  ', []), false);
assert.equal(q.canSend('', ['file:///a.jpg']), true, 'a screenshot alone is a message');
assert.equal(q.failedSend(new TypeError('Network request failed')), 'queue', 'no network: it waits');
assert.equal(q.failedSend({ status: 503 }), 'queue', 'the server down: it waits');
assert.equal(q.failedSend({ status: 404 }), 'queue', 'the server not deployed yet: it waits');
assert.equal(q.failedSend({ status: 429 }), 'limited');
assert.equal(q.failedSend({ status: 413 }), 'refused', 'too big: the user is told');
const queue = q.decodeSupportQueue([{ id: 'a', text: 'hi', images: ['f1', 2, 'f2', 'f3', 'f4', 'f5'], screen: 'profile', createdAt: 5 }, { id: 3 }, null]);
assert.equal(queue.length, 1, 'broken entries dropped');
assert.deepEqual(queue[0].images, ['f1', 'f2', 'f3', 'f4'], 'at most four screenshots');
assert.equal(queue[0].attempts, 0);
const server = q.decodeSupportList({ messages: [{ id: 7, text: 'old', createdAt: '2026-12-20T10:00:00Z', status: 'read' }, { id: 8, createdAt: 'x' }] });
assert.equal(server.length, 1);
const merged = q.mergeMessages(server, [{ ...queue[0], createdAt: Date.parse('2026-12-21T10:00:00Z') }]);
assert.deepEqual(merged.map(message => message.id), ['a', '7'], 'newest first, the waiting one included');
assert.equal(q.statusKey(merged[0]), 'Ждёт сети');
assert.equal(q.statusKey(merged[1]), 'Прочитано');
assert.equal(q.statusKey({ status: 'new' }), 'Отправлено');
assert.equal(q.statusKey({ status: 'resolved' }), 'Разобрали');

// --- wiring ---
const app = JSON.parse(read('app.json')).expo;
assert.equal(app.name, 'TryLook');
// Expo Go keys a project's storage (sessions, wardrobes) by `@anonymous/<slug>-…`, and EAS links the slug to its project id.
assert.equal(app.slug, 'ai-stylist-mobile', 'the slug never moves: testers would lose their data and the update link');
assert.equal(app.scheme, 'aistylist');
for (const file of ['src/data/help.ts', 'src/data/help.en.ts', 'src/data/help.zh.ts']) assert.ok(!/AI Стилист|AI Stylist|AI 造型师/.test(read(file)), `${file}: old name`);
const profile = read('src/screens/ProfileScreen.tsx');
assert.ok(profile.includes("t('Тема')") && profile.includes("t('Тёмная')") && profile.includes("t('Светлая')") && !profile.includes("t('Свет')"), 'theme row in plain words');
assert.ok(profile.includes('ConsentSheet') && profile.includes("t('Написать в поддержку')") && profile.includes("t('О бете')"));
const appSource = read('App.tsx');
assert.ok(/<PlanProvider session=\{session\}><SupportProvider session=\{session\}><AppContent/.test(appSource), 'the beta providers wrap the app');
assert.ok(appSource.includes('useSupportScreen(activeTab)'), 'the support window knows the tab');
const ai = read('src/services/ai.ts');
for (const name of ['fetchAccountState', 'sendSupport', 'listSupport']) assert.ok(ai.includes(`export async function ${name}(`), name);

// --- «Запросить ещё примерки» and the reminder ---
const more = require('../src/domain/moreTryons.ts');
const zero = { ...beta, used: 25, remaining: 0 };
assert.equal(more.canAskForMore(zero), true);
assert.equal(more.canAskForMore({ ...free, remaining: 0 }), false, 'the free plan keeps its own words, no request');
assert.equal(more.canAskForMore(null), false);
const asked = { period: more.planPeriod(zero), at: now };
assert.equal(more.askedThisPeriod(asked, zero, now), true, 'asked in this period: «Запрос отправлен»');
assert.equal(more.askedThisPeriod(asked, { ...zero, renewsAt: zero.renewsAt + 30 * 86_400_000 }, now), false, 'a new period: ask again');
assert.equal(more.askedThisPeriod(asked, { ...zero, credits: 40, used: 40 }, now), false, 'more granted and spent again: ask again');
assert.equal(more.askedThisPeriod(null, zero, now), false);
const undated = { ...zero, renewsAt: undefined };
const askedUndated = { period: more.planPeriod(undated), at: now };
assert.equal(more.askedThisPeriod(askedUndated, undated, now + 86_400_000), true);
assert.equal(more.askedThisPeriod(askedUndated, undated, now + 31 * 86_400_000), false, 'without a date it is forgotten after a month');
assert.deepEqual(more.decodeAsked({ period: 'x', at: 5 }), { period: 'x', at: 5 });
assert.equal(more.decodeAsked({ period: 'x' }), null);
assert.equal(more.reminderKind(null, 'beta-2@1.0.0'), 'full', 'the first launch: the full welcome');
assert.equal(more.reminderKind('beta-1@1.0.0', 'beta-2@1.0.0'), 'full', 'the welcome says something new: full once more');
assert.equal(more.reminderKind('beta-2@1.0.0', 'beta-2@1.0.0'), 'short', 'every later launch: the short reminder');
const kept = q.decodeSupportQueue([{ id: 'k', text: more.MORE_TRYONS_TEXT, images: [], screen: 'profile', createdAt: 5, kind: 'more_tryons' }]);
assert.equal(kept[0].kind, 'more_tryons', 'a queued request keeps its kind');
assert.ok(ai.includes("form.append('kind', fields.kind)"), 'the kind field is sent');
const welcome = read('src/components/beta/BetaWelcome.tsx');
assert.ok(welcome.includes('remindedThisLaunch') && !/AppState/.test(welcome), 'once per cold launch, not on every foreground');
assert.ok(!welcome.includes('Больше не напоминать'), 'no opt-out until the owner asks');
for (const file of ['src/components/FittingRoom.tsx', 'src/components/GenerationStage.tsx', 'src/components/tryon/FailureScreen.tsx', 'src/screens/ProfileScreen.tsx'])
  assert.ok(read(file).includes('useMoreTryons('), `${file}: the limit asks for more try-ons`);
assert.ok(appSource.includes('<HelpPill top={insets.top + 12} onPress={() => onSupport({ screen: activeTab })} />'), '«Помощь» on every tab, same place');
assert.ok(appSource.includes("onSupport({ screen: 'first-look' })"), '«Помощь» on the first run too');
for (const file of ['src/components/wardrobe/Collection.tsx', 'src/components/FittingRoom.tsx', 'src/screens/RecommendationsScreen.tsx', 'src/components/looks/LooksHeader.tsx'])
  assert.ok(read(file).includes('useHelpRoom()'), `${file}: the title row keeps clear of «Помощь»`);
assert.ok(profile.includes("t('Написать в поддержку')"), 'the big support button stays in Profile');

console.log('PASS: beta plan, support queue, names and wiring');
