// One system for the app and the site: colours, corners and faces come from design/tokens.ts, never typed in a screen.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
const code = file => fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
const report = (found, what) => assert.deepEqual(found, [], what);

// The app: garment colour names (domain, data) and the tokens' own files are the only places with raw colours.
const app = [...walk(path.join(root, 'src')).filter(file => /\.tsx?$/.test(file)), path.join(root, 'App.tsx')];
const drawn = app.filter(file => !/src\/(constants|domain|data)\//.test(file) && !file.endsWith('kit/palette.ts'));
report(drawn.filter(file => /['"`]#[0-9a-f]{3,8}['"`]|['"`]rgba?\(\s*\d/i.test(code(file))).map(file => path.relative(root, file)), 'colours come from the palette');
report(drawn.filter(file => /borderRadius: (999|100)\b/.test(code(file))).map(file => path.relative(root, file)), 'no capsules');
report(drawn.filter(file => !file.endsWith('kit/text.ts') && /fontFamily: '/.test(code(file))).map(file => path.relative(root, file)), 'faces come from kit/text');
report(app.filter(file => /from '(expo-blur|@shopify\/react-native-skia|react-native-reanimated)'/.test(code(file))).map(file => path.relative(root, file)), 'no run-time blur, nothing Expo Go lacks');

// Text is readable on every ground it is set on, in both themes.
const ts = require('typescript');
const compiled = { exports: {} };
new Function('module', 'exports', ts.transpileModule(fs.readFileSync(path.join(root, 'design/tokens.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(compiled, compiled.exports);
const { PALETTES } = compiled.exports;
const light = hex => { const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const [name, p] of Object.entries(PALETTES)) {
  for (const ground of [p.ground, p.surface, p.raised]) {
    assert.ok(ratio(p.ink, ground) >= 7, `${name}: ink on ${ground}`);
    assert.ok(ratio(p.soft, ground) >= 4.5, `${name}: soft on ${ground} ${ratio(p.soft, ground).toFixed(2)}`);
  }
  for (const ground of [p.ground, p.surface]) {
    assert.ok(ratio(p.faint, ground) >= 3, `${name}: faint on ${ground}`);
    assert.ok(ratio(p.accent, ground) >= 4.5, `${name}: accent on ${ground}`);
  }
  assert.ok(ratio(p.onPrimary, p.primary) >= 7, `${name}: the main button`);
}
console.log('PASS: every colour, corner and face comes from the tokens; text contrast holds in both themes');
