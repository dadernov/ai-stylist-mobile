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
  // The sign-up cover: the TryLook masthead behind the model's head, the model re-dressing on her own paper.
  const { coverLayout, coverCycles, nextLook, mastheadInk, COVER_FIGURE } = require('../src/screens/authCover.ts');
  const { PAPERS } = require('../src/constants/theme.ts');
  const mark = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/redesign/wordmark.json'), 'utf8'));
  const [, , viewWidth, viewHeight] = mark.viewBox.split(' ').map(Number);
  const wordmark = { ratio: viewHeight / viewWidth, capTop: mark.capHeight / viewHeight, baseline: mark.baseline / viewHeight };
  for (const width of [320, 360, 375, 390, 430]) {
    const { mast, figure, note } = coverLayout(width, wordmark);
    assert.ok(mast.left >= 12 && mast.left + mast.width <= width - 12, `${width}: the masthead fits with a gutter`);
    assert.ok(Math.abs(mast.height - mast.width * wordmark.ratio) < 0.01, `${width}: the masthead keeps its proportions`);
    assert.ok(figure.left >= 0 && figure.left + figure.width <= width, `${width}: the figure stays on screen`);
    assert.ok(Math.abs(figure.width / figure.height - COVER_FIGURE.width / COVER_FIGURE.height) < 0.001, `${width}: the figure keeps its proportions`);
    // The head stands in front of the lower letters: their tops still show above it, the head is not below the word.
    const capLine = mast.top + mast.height * wordmark.capTop, baseline = mast.top + mast.height * wordmark.baseline;
    assert.ok(figure.top > capLine + (baseline - capLine) * 0.3 && figure.top < baseline - (baseline - capLine) * 0.3, `${width}: the head overlaps the letters`);
    const head = figure.left + figure.width * COVER_FIGURE.headCentre;
    assert.ok(head > mast.left + mast.width * 0.4 && head < mast.left + mast.width * 0.6, `${width}: the head covers the middle of the word`);
    // A 700 px cut-out is not stretched past 1.25 source pixels a point.
    assert.ok(COVER_FIGURE.height / figure.height >= 1.25, `${width}: the figure keeps its sharpness`);
    // The handwritten remark stands beside her arm (the cut-outs reach 0.92 of their width there) and on screen.
    assert.ok(note.left >= figure.left + figure.width * 0.92, `${width}: the remark clears the figure`);
    assert.ok(note.left + note.width <= width - 8 && note.width >= 70, `${width}: the remark fits on screen`);
  }
  assert.ok(coverLayout(430, wordmark).figure.height > coverLayout(320, wordmark).figure.height, 'a wider phone gets a bigger figure');

  // Re-dressing goes round the looks in order and never to a picture that has not loaded.
  assert.equal(nextLook(0, [true, true, true]), 1);
  assert.equal(nextLook(2, [true, true, true]), 0);
  assert.equal(nextLook(0, [true, false, true]), 2);
  assert.equal(nextLook(1, [false, true, false]), 1);
  // It never runs by itself under reduced motion, nor while the person types or waits for the server.
  const calm = { reduced: false, looks: 3, typing: false, busy: false };
  assert.equal(coverCycles(calm), true);
  assert.equal(coverCycles({ ...calm, reduced: true }), false);
  assert.equal(coverCycles({ ...calm, typing: true }), false);
  assert.equal(coverCycles({ ...calm, busy: true }), false);
  assert.equal(coverCycles({ ...calm, looks: 1 }), false);

  // The masthead reads on every cover paper; peony takes the spec's deep rose.
  const channel = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const luminance = hex => { const n = parseInt(hex.slice(1), 16); return 0.2126 * channel(n >> 16 & 255) + 0.7152 * channel(n >> 8 & 255) + 0.0722 * channel(n & 255); };
  const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const paper of ['peony', 'sky', 'cobalt']) assert.ok(contrast(mastheadInk(paper), PAPERS[paper].hex) >= 4.5, `${paper}: masthead contrast`);
  assert.equal(mastheadInk('peony'), '#7A0F2B');
  // «Примерочная»: every paper is a neutral print now, so the masthead takes the print's own ink.
  assert.equal(mastheadInk('cobalt'), PAPERS.cobalt.ink);
  console.log('PASS: sign-up cover layout at 320–430 pt, re-dressing order and pauses, masthead contrast');
}
