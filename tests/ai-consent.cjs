// The consent is to a version of the text: an older answer counts as none, nothing is wiped by that, and giving it again sets things going.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);

const store = new Map();
const storage = { getItem: async key => (store.has(key) ? store.get(key) : null), setItem: async (key, value) => { store.set(key, value); }, removeItem: async key => { store.delete(key); } };
const load = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === './keyValueStorage') return { __esModule: true, default: storage };
  if (request === './accountStorage') return { accountKey: (login, name) => `${login}:${name}` };
  return load.call(this, request, parent, isMain);
};
const consent = require('../src/services/aiConsent.ts');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

(async () => {
  const key = 'me:aiConsent';
  assert.notEqual(consent.AI_CONSENT_VERSION, '2026-09-28', 'the text changed: the version moved on');
  assert.equal(await consent.hasAiConsent('me'), false, 'never asked');

  // An acceptance of any older text is not one, and is not wiped by being read.
  for (const old of ['2026-09-28', 'true', '1']) {
    store.set(key, old);
    assert.equal(await consent.hasAiConsent('me'), false, old);
    assert.equal(store.get(key), old);
  }

  // Given again: on record, once, and what waited is told.
  const told = [];
  const off = consent.onAiConsentChange((login, granted) => told.push([login, granted]));
  await consent.saveAiConsent('me', true);
  assert.equal(await consent.hasAiConsent('me'), true);
  assert.deepEqual(told, [['me', true]]);
  assert.equal(await consent.hasAiConsent('other'), false, 'per account');
  await consent.saveAiConsent('me', false);
  assert.equal(await consent.hasAiConsent('me'), false);
  off();

  // A read that fails counts as no consent, not as a crash.
  const getItem = storage.getItem;
  storage.getItem = async () => { throw new Error('disk'); };
  assert.equal(await consent.hasAiConsent('me'), false);
  storage.getItem = getItem;

  // The sync asks the same question before photos, and goes on by itself when the answer comes; the dialog can't trap: it can be declined, and a dialog iOS dropped settles by itself.
  const sync = read('src/components/useClosetSync.ts');
  assert.match(sync, /photos: \(\) => hasAiConsent\(session\.login\)/);
  assert.match(sync, /onAiConsentChange\(\(login, granted\) => \{ if \(granted && login === session\.login\) void run\(\); \}\)/);
  const context = read('src/components/AiConsentContext.tsx');
  // The decline button (a StageButton since the stage's restyle: its words are its label).
  assert.match(context, /label=\{t\('Не сейчас'\)\}/);
  assert.match(context, /setTimeout\(\(\) => settle\(false\), CONSENT_SHOW_PATIENCE\)/);
  // The profile row opens the conditions themselves; with nothing to withdraw they can be accepted there, so accepting
  // does not wait for an AI action.
  const sheet = read('src/components/profile/ConsentSheet.tsx');
  assert.match(sheet, /consentPoints\(t\)/);
  assert.match(sheet, /saveAiConsent\(login, true\)/);
  assert.match(sheet, /label=\{t\('Отозвать согласие'\)\}/);

  // Whose model draws the try-on is part of what is agreed to: since 2026-12-28 Google's, with ByteDance's for flat cards and as the stand-in.
  assert.ok(consent.AI_CONSENT_VERSION >= '2026-12-28', 'photos go to another company: everyone is asked again');
  for (const file of ['src/components/AiConsentContext.tsx', 'src/data/help.ts', 'src/data/help.en.ts', 'src/data/help.zh.ts', 'src/constants/translations.ts', 'src/constants/translations.en.ts']) {
    assert.match(read(file), /Nano Banana/, file);
    assert.match(read(file), /Google|谷歌/, file);
    assert.match(read(file), /Seedream/, file);
  }

  // FASHN is gone from what the user agrees to and from the policy.
  for (const file of ['src/components/AiConsentContext.tsx', 'ai-server/deploy/privacy.html', 'ai-server/deploy/privacy-en.html', 'ai-server/deploy/privacy-zh.html']) assert.ok(!/FASHN/i.test(read(file)), file);
  for (const file of ['src/constants/translations.ts', 'src/constants/translations.en.ts']) {
    assert.ok(!/в резервном режиме|fallback mode|备用模式/.test(read(file)), file);
  }
  console.log('PASS: AI consent — versioned, older answers lapse without wiping anything, no dead end, FASHN gone from the wording');
})().catch(error => { console.error(error); process.exit(1); });
