const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: false }
}).outputText, filename);
const { canTryOn, firstLookDecision, hasLocalHistory, magicView, nextStep, QUESTIONS, remoteHasCloset } = require('../src/components/onboarding/firstLookLogic.ts');
const { EVENTS, STYLES } = require('../src/domain/outfits.ts');

// Existing accounts never see it; an account that could not be checked sees it neither, and is asked again later.
assert.equal(firstLookDecision({ unreadable: false, local: true, remote: null }), 'hide-and-remember');
assert.equal(firstLookDecision({ unreadable: false, local: false, remote: true }), 'hide-and-remember');
assert.equal(firstLookDecision({ unreadable: false, local: false, remote: null }), 'hide');
assert.equal(firstLookDecision({ unreadable: true, local: false, remote: false }), 'hide');
assert.equal(firstLookDecision({ unreadable: false, local: false, remote: false }), 'show');
const none = { items: 0, photo: false, jobs: 0, looks: 0 };
assert.equal(hasLocalHistory(none), false);
for (const part of [{ items: 1 }, { photo: true }, { jobs: 1 }, { looks: 1 }]) assert.equal(hasLocalHistory({ ...none, ...part }), true);
assert.equal(remoteHasCloset({ items: [], profile: null }), false);
assert.equal(remoteHasCloset({ items: [{ deleted: true }], profile: { data: { gender: 'male', modelBlob: undefined } } }), false, 'a bare gender is not a history');
assert.equal(remoteHasCloset({ items: [{ deleted: false }], profile: null }), true);
assert.equal(remoteHasCloset({ items: [], profile: { data: { avatarBlob: 'b' } } }), true);

// A try-on starts only with both a photo and a garment.
assert.equal(nextStep('you', { hasPhoto: false, hasGarment: false }), 'garment');
assert.equal(nextStep('garment', { hasPhoto: true, hasGarment: true }), 'magic');
assert.equal(nextStep('garment', { hasPhoto: false, hasGarment: true }), 'app');
assert.equal(nextStep('garment', { hasPhoto: true, hasGarment: false }), 'app');

const item = (section, category) => ({ section, category, imageUri: 'x' });
assert.equal(canTryOn(item('Верх', 'Футболка')), true);
assert.equal(canTryOn(item('Аксессуары', 'Шапка')), true);
assert.equal(canTryOn(item('Аксессуары', 'Ремень')), false);
assert.equal(canTryOn({ ...item('Верх', 'Футболка'), imageUri: '' }), false);

assert.equal(magicView(undefined, false), 'starting');
assert.equal(magicView(undefined, true), 'failed');
assert.equal(magicView({ status: 'pending' }, false), 'waiting');
assert.equal(magicView({ status: 'retry' }, false), 'failed');
assert.equal(magicView({ status: 'failed' }, false), 'failed');
assert.equal(magicView({ status: 'succeeded', result: { imageUri: 'r' } }, false), 'ready');
assert.equal(magicView({ status: 'succeeded' }, false), 'failed');

// Answers must be values the ideas understand.
for (const option of QUESTIONS.find(q => q.id === 'style').options) assert.ok(STYLES.includes(option.value), option.value);
for (const option of QUESTIONS.find(q => q.id === 'event').options) assert.ok(EVENTS.includes(option.value), option.value);
// The gender is the first question, with the values the profile keeps; App sets it, the rest go to the ideas' context.
const { isGender } = require('../src/types/profile.ts');
assert.equal(QUESTIONS[0].id, 'gender');
for (const option of QUESTIONS[0].options) assert.ok(isGender(option.value), option.value);

// The flow lives behind the session and asks consent before any try-on; the old pre-login card is gone.
const app = fs.readFileSync(path.join(__dirname, '../App.tsx'), 'utf8');
assert.ok(!app.includes('<Onboarding'), 'no text-card onboarding before sign-in');
assert.ok(app.indexOf('<FirstLook') > app.indexOf('function AppContent'), 'the flow opens only inside the signed-in app');
const flow = fs.readFileSync(path.join(__dirname, '../src/components/onboarding/FirstLook.tsx'), 'utf8');
assert.ok(flow.indexOf('aiConsent.ensure()', flow.indexOf('const start = async')) < flow.indexOf('store.start('), 'consent comes before the try-on');
const storage = fs.readFileSync(path.join(__dirname, '../src/services/accountStorage.ts'), 'utf8');
assert.ok(storage.includes("'favoriteColors'"), 'deleting the account deletes the colour answer');
console.log('PASS: first look gate, steps, try-on eligibility, job views, question values, consent order');

{
  // «Подождать в приложении» hands the try-on to the small window, also when its id comes after the exit.
  const dock = fs.readFileSync(path.join(__dirname, '../src/components/GenerationDock.tsx'), 'utf8');
  assert.match(flow, /waiting\.current = true; onDone\('wardrobe', jobId\)/);
  assert.match(flow, /if \(waiting\.current\) onLateJob\(id\)/);
  assert.ok(flow.indexOf('askReadyNotificationPermission(', flow.indexOf('const start = async')) > flow.indexOf('aiConsent.ensure()', flow.indexOf('const start = async')), 'notifications are asked after the consent');
  assert.match(app, /initialDocked=\{firstLookJob\}/);
  assert.match(dock, /useState<string\[\]>\(\(\) => initialDocked \? \[initialDocked\] : \[\]\)/, 'in the dock from its first render, finished or not');
  // Once per account, and existing accounts are never shown it.
  assert.match(app, /accountKey\(next\.login, ONBOARDING_SEEN\)/);
  assert.match(app, /accountKey\(stored\.login, ONBOARDING_SEEN\), 'true'/, 'the old device flag goes to the signed-in account');
  assert.ok(storage.includes("'onboardingSeen'"), 'deleting the account deletes the flag');
  console.log('PASS: first try-on reaches the dock; onboarding is per account');
}

{
  // First run is sign-up, photo, garment, try-on: no language screen, no screen of preferences, no name to type.
  assert.ok(!app.includes('LanguageChooser') && !fs.existsSync(path.join(__dirname, '../src/components/LanguageChooser.tsx')), 'no language screen');
  assert.ok(!app.includes('PreferencesScreen') && !/if \(!gender\)/.test(app), 'no gender gate before the app');
  assert.match(app, /if \(field === 'gender'\) \{ if \(isGender\(value\)\) setGender\(value\); \}/, 'the gender answer reaches the profile');
  assert.match(app, /<AuthScreen initialMode=\{authMode\}/);
  assert.match(app, /setAuthMode\('signIn'\);\s*setSession\(null\)/, 'after a sign-out the screen opens on sign-in');
  assert.match(app, /if \(active\) \{ setAuthMode\('signIn'\); setSession\(current =>/, 'an expired session also comes back to sign-in');
  const auth = fs.readFileSync(path.join(__dirname, '../src/screens/AuthScreen.tsx'), 'utf8');
  assert.ok(!auth.includes("t('Имя')"), 'no name field');
  assert.match(auth, /initialMode = 'register'/, 'a new phone opens on registration');
  assert.match(auth, /<ChoiceSheet[^>]*title=\{t\('Язык'\)\}/, 'the language can be changed before signing up');
  // Step 1 asks the consent before the picker, which waits for the window to close; step 2 has no cropper and no dead end.
  const you = flow.slice(flow.indexOf('function YouStep'), flow.indexOf('function GarmentStep'));
  assert.ok(you.indexOf('consentFirst(aiConsent)') > -1 && you.indexOf('consentFirst(aiConsent)') < you.indexOf('pickPhoto(source)'), 'step 1: consent, then the picker');
  assert.match(flow, /await aiConsent\.ensure\(\);\s*await new Promise\(resolve => setTimeout\(resolve, SHEET_CLOSE_MS\)\)/);
  const garment = flow.slice(flow.indexOf('function GarmentStep'), flow.indexOf('function MagicStep'));
  assert.ok(garment.indexOf('consentFirst(aiConsent)') < garment.indexOf("pickPhoto(source, { crop: false })"), 'step 2: consent, then the picker without the cropper');
  assert.ok(!garment.includes('Да, верно'), 'an unsure reading is saved, not asked about');
  assert.match(garment, /needsReview: unsure \|\| undefined/);
  const picker = fs.readFileSync(path.join(__dirname, '../src/components/usePhotoPicker.tsx'), 'utf8');
  assert.match(picker, /\{ crop = true \}: \{ crop\?: boolean \} = \{\}/, 'the cropper stays on by default');
  console.log('PASS: first run is three steps after sign-up; consent before the picker; no garment cropper');
}

{
  // «Вход» = house lights: the wordmark on the floor line in the cone, its reflection under it, the line, all on screen.
  const { houseLayout, REFLECTION_BANDS } = require('../src/screens/authLights.ts');
  const { WORDMARK_METRICS: wordmark } = require('../src/components/stage/numbers.ts');
  for (const [width, height, top] of [[320, 568, 20], [375, 667, 20], [390, 844, 59], [430, 932, 59]]) {
    const L = houseLayout(width, top, wordmark, height);
    assert.ok(L.mark.left >= 16 && L.mark.left + L.mark.width <= width - 16, `${width}: the wordmark fits with a gutter`);
    assert.ok(Math.abs(L.mark.height - L.mark.width * wordmark.ratio) < 0.01, `${width}: the wordmark keeps its proportions`);
    assert.ok(L.mark.top >= top + 40, `${width}: the wordmark clears the clock and the language button`);
    assert.ok(Math.abs(L.floor - (L.mark.top + L.mark.height * wordmark.baseline)) <= 1.5, `${width}: the wordmark stands on the floor line`);
    assert.ok(Math.abs(L.cone.height * 0.8 - L.floor) < 0.5, `${width}: the cone comes down onto the floor line`);
    assert.ok(L.pool.top < L.floor && L.pool.top + L.pool.height > L.floor, `${width}: the pool lies on the floor line`);
    assert.equal(L.reflection.top, L.floor, `${width}: the reflection starts at the floor`);
    assert.ok(L.reflection.band * REFLECTION_BANDS >= L.reflection.height - REFLECTION_BANDS, `${width}: the bands cover the reflection`);
    assert.ok(L.lineTop >= L.reflection.top + L.reflection.height, `${width}: the line is under the reflection`);
    // The whole form (about 300 pt: the two words, two fields, the rule, the button, the policy line) and its button fit
    // under the stage without scrolling, 320 × 568 included.
    assert.ok(L.height + 300 <= height, `${width}×${height}: the stage leaves room for the whole form`);
  }
  const auth = fs.readFileSync(path.join(__dirname, '../src/screens/AuthScreen.tsx'), 'utf8');
  assert.ok(!/Apple|sendCode|verifyCode/.test(auth), 'only the sign-in methods the app has: login and password')
  assert.match(auth, /registerAccount\(login\.trim\(\), password, ''\)/, 'registration as before');
  assert.match(auth, /signIn\(login\.trim\(\), password\)/, 'sign-in as before');
  assert.match(auth, /keyboardDidShow/, 'the form scrolls above the keyboard');
  console.log('PASS: house lights at 320–430 pt: wordmark on the floor, cone, pool, reflection, room for the form');
}

{
  // «Профиль» = the backstage pass, kept calm: the name never breaks a word, the portrait, a pass small enough for the list.
  const pass = require('../src/components/profile/pass.ts');
  for (const width of [228, 260, 294, 304]) {
    for (const name of ['Аня', 'qalook', 'Александра Константинопольская', 'Анна-Мария Ивановна Шереметьева', 'aleksandra.konstantinopolskaya', '王小明']) {
      const { fontSize, lines } = pass.nameFit(name, width, 42);
      const words = name.trim().split(/\s+/);
      assert.ok(fontSize <= 42 && fontSize >= 16, `${name} @${width}: ${fontSize}`);
      if (fontSize > 16) for (const word of words) assert.ok(pass.displayEm(word) * fontSize <= width, `${name} @${width}: «${word}» fits its line`);
      assert.ok(lines === 1 || lines === 2, `${name}: one or two lines`);
    }
  }
  assert.equal(pass.nameFit('Аня', 294, 42).fontSize, 42, 'a short name is set at full size');
  assert.equal(pass.nameFit('Аня', 294, 42).lines, 1);
  // No barcode, no season code: the pass says only the name and one fact in words.
  assert.ok(!('barcodeBars' in pass) && !('seasonCode' in pass));
  const passFile = fs.readFileSync(path.join(__dirname, '../src/components/profile/BackstagePass.tsx'), 'utf8');
  assert.ok(!/Проход всюду|За кулисы|'Модель'|Barcode|ExitNumber/.test(passFile), 'none of the invented badges');
  // The owner (2026-11-11): the whole photo in the window, never cropped: portrait and landscape photos fit inside it.
  for (const aspect of [0.5625, 0.75, 1, 1.5, 16 / 9, null]) {
    const fit = pass.portraitFit(aspect, 112, 146);
    assert.ok(fit.left >= -0.01 && fit.top >= -0.01 && fit.left + fit.width <= 112.01 && fit.top + fit.height <= 146.01, `${aspect}: the whole photo inside the frame`);
    assert.ok(Math.abs(fit.width - 112) < 0.01 || Math.abs(fit.height - 146) < 0.01, `${aspect}: as large as the frame allows`);
    if (aspect) assert.ok(Math.abs(fit.width / fit.height - aspect) < 0.001, `${aspect}: never stretched`);
  }
  assert.ok(!/AppPressable|onPortraitPress/.test(passFile), 'the portrait is a picture, not a button');
  for (const width of [320, 375, 390, 430]) {
    const g = pass.passGeometry(width);
    assert.ok(g.width <= width - 40 && g.inner === g.width - g.pad * 2 && g.columnWidth >= 100, `${width}: the pass fits with its column`);
    // Short enough that the list's first rows stand under it: the card (its pads, the slot, the portrait) under 200 pt.
    assert.ok(g.pad * 2 + 16 + g.portraitHeight <= 200, `${width}: a calm, short pass`);
  }
  console.log('PASS: backstage pass — name sizes at 228–304 pt, no invented badges, the whole portrait, a short pass');
}
