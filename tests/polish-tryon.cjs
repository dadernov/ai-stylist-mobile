// The polish round (2026-12-22) of the try-on side: sign-in rules checked before sending, «Забыл пароль?», the consent
// in three lines, the old «Платья» tried on as the one-piece it is, the try-on sheet's strip that wraps, no badge on the
// active tab, the sign-out that never says it failed after it worked, and the dictionary («образ», never «выход»).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const cred = require(path.join(root, 'src/domain/credentials.ts'));
const pieces = require(path.join(root, 'src/domain/accessories.ts'));
const { en } = require(path.join(root, 'src/constants/translations.en.ts'));
const { zh } = require(path.join(root, 'src/constants/translations.ts'));

// --- sign-in: the server's rules, before anything is sent ------------------------------------------------------------
const check = (mode, login, password) => cred.checkCredentials(mode, login, password);
assert.deepEqual(check('signIn', '', 'whatever1'), { field: 'login', message: 'Введи логин' });
assert.equal(check('signIn', 'анна', 'password1').field, 'login', 'cyrillic is not a login');
assert.equal(check('signIn', 'an na', 'password1').field, 'login', 'nor a space');
assert.equal(check('register', 'an', 'password1').message, 'Логин — от 3 до 32 символов');
assert.equal(check('register', 'a'.repeat(33), 'password1').field, 'login');
assert.equal(check('register', 'anna', '').message, 'Введи пароль');
assert.equal(check('register', 'anna', 'short').message, 'Пароль — не короче 8 символов');
assert.match(check('signIn', 'anna', 'short').message, /введён целиком/);
assert.equal(check('register', ' Anna.K_1-x ', 'password1'), null, 'the server lowercases; dots, dashes, underscores are fine');
assert.equal(cred.resetMessage(' Anna '), 'Сброс пароля для логина anna');
for (const message of ['Введи логин', 'Введи пароль', 'В логине только латиница, цифры, точка, дефис или подчёркивание', 'Логин — от 3 до 32 символов',
  'Пароль — не короче 8 символов', 'Пароль — не короче 8 символов. Проверь, что он введён целиком']) {
  assert.ok(en[message] && zh[message], `«${message}» is translated`);
}
const auth = read('src/screens/AuthScreen.tsx');
assert.match(auth, /const problem = checkCredentials\(mode, login, password\);\s*if \(problem\) \{ setError\(t\(problem\.message\)\); setWrong\(problem\.field\); return; \}\s*setBusy\(true\);/,
  'a wrong login or a short password never reaches the server');
assert.match(auth, /secureTextEntry=\{!reveal\}/);
assert.match(auth, /t\(reveal \? 'Скрыть пароль' : 'Показать пароль'\)/);
assert.match(auth, /<ForgotPasswordSheet visible=\{forgotOpen\} login=\{login\}/);
assert.ok(!/выходишь/.test(auth), 'no «выход» on the sign-in screen');
const forgot = read('src/components/auth/ForgotPassword.tsx');
assert.match(forgot, /form\.append\('kind', 'password_reset'\)/);
assert.ok(!/X-Session-Token/.test(forgot), 'signed out: the app token only');

// --- sign-out: once signed out, nothing says it failed ---------------------------------------------------------------
const app = read('App.tsx');
const logout = app.split('const logout = async () => {')[1].split('const removeAccount')[0];
assert.match(logout, /catch \{ setError\(t\('Не удалось выйти из аккаунта\. Попробуй ещё раз\.'\)\); return; \}\s*\/\/[^\n]*\n\s*setError\(''\);/);
assert.equal((logout.match(/setError\(t\(/g) || []).length, 1, 'only the sign-out itself can fail aloud');
assert.match(read('src/services/keyValueStorage.web.ts'), /async removeItem\(key: string\)/, 'the web storage can remove (it threw before)');

// --- the tab bar: the active tab is ink and weight, no red dot ------------------------------------------------------
const tabBar = app.split('function TabBar')[1].split('const tabStyles')[0];
assert.ok(!/tally/.test(tabBar), 'no badge-like dot on the active tab');

// --- consent: three lines first, the full text under «Подробнее», «Не сейчас» says where to turn it on ----------------
const consent = read('src/components/AiConsentContext.tsx');
const { consentLines } = (() => { const lines = []; const t = key => { lines.push(key); return key; };
  const src = consent.split('export function consentLines')[1].split('/** The consent')[0];
  for (const m of src.matchAll(/t\('([^']+)'\)/g)) t(m[1]); return { consentLines: lines }; })();
assert.equal(consentLines.length, 3);
assert.ok(consentLines.every(line => line.length <= 130), 'short lines');
assert.match(consentLines[0], /fal\.ai, США/);
assert.match(consentLines[1], /не дольше суток/);
assert.match(consentLines[2], /Профиле/);
assert.match(consent, /onPress=\{\(\) => setDeclined\(true\)\}/, '«Не сейчас» explains first');
assert.match(consent, /label=\{t\('Понятно'\)\} onPress=\{\(\) => void answer\(false\)\}/);
assert.match(consent, /\{more \? <>/, 'the full conditions only when asked');

// --- the old «Платья»: a dress goes on as the one-piece top it is -----------------------------------------------------
const dress = { id: 'd', section: 'Платья', category: 'Платье' };
assert.equal(pieces.tryOnPiece(dress).section, 'Верх');
assert.equal(pieces.tryOnPiece(dress).id, 'd');
assert.equal(pieces.tryOnSection(dress), true);
assert.equal(pieces.tryOnSection({ section: 'Платья', category: 'Юбка' }), false, 'what is not a one-piece keeps no slot');
const shirt = { section: 'Верх', category: 'Рубашка' };
assert.equal(pieces.tryOnPiece(shirt), shirt, 'everything else as it was');
assert.match(read('src/components/GenerationDock.tsx'), /const garments = chosen\.map\(tryOnPiece\);/);
assert.match(read('src/components/runway/resend.ts'), /\.map\(tryOnPiece\)/);

// --- the try-on sheet: every garment in view, the look's name never cut mid-chain ---------------------------------------
const options = read('src/components/TryOnOptions.tsx');
assert.match(options, /flexWrap: 'wrap'/);
assert.ok(!/<ScrollView horizontal/.test(options), 'no row running off the sheet');
const stage = read('src/components/GenerationStage.tsx');
assert.match(stage, /numberOfLines=\{2\}>\{heading\}/);
assert.match(stage, /noPhoto \? \(\s*<StageButton label=\{t\('Добавить фото'\)\}/, 'no photo: the sheet adds it, no dead end');

// --- the dictionary in these screens ------------------------------------------------------------------------------------
const mine = ['src/components/FittingRoom.tsx', 'src/components/GenerationStage.tsx', 'src/components/ResultKit.tsx', 'src/screens/WardrobeScreen.tsx',
  'src/screens/ProfileScreen.tsx', 'src/screens/AuthScreen.tsx', 'src/components/AiConsentContext.tsx', 'src/components/runway/FailureScreen.tsx',
  'src/components/runway/ExitsSheet.tsx', 'src/components/wardrobe/Collection.tsx', 'src/components/studio/AddQueueStrip.tsx', 'App.tsx'];
for (const file of mine) {
  const source = read(file);
  for (const m of source.matchAll(/\bt\(\s*'([^']*)'/g)) {
    assert.ok(!/[Вв]ыход(?! из аккаунта)|енерац|^Ещё раз$|Сохранить в|^Сохранён$|^Новое фото$|История вещи|Недавние примерки|Коллекция/.test(m[1]), `${file}: «${m[1]}»`);
  }
}
for (const key of ['История примерок', 'Что-то пошло не так. Попробуй ещё раз.']) {
  assert.ok(!/generation|unknown/i.test(en[key]), `en «${key}»: ${en[key]}`);
  assert.ok(!/生成|未知/.test(zh[key]), `zh «${key}»: ${zh[key]}`);
}
assert.equal(en['Образ {n}'], 'Look {n}');
console.log('PASS: polish (try-on side) — sign-in rules, forgot password, consent in three lines, dresses, the sheet, no tab badge, sign-out, the dictionary');
