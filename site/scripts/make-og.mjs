// One-off: composes public/og.jpg (1200x630), the link preview: the runway photograph from the opening,
// the headline in Inter Tight, the show notes and the honest «Пример» line. Headless Chromium lays it
// out with the site's own fonts and files; sharp crops and compresses it.
// Run from site/:  CHROME=/path/to/chrome-or-headless_shell node scripts/make-og.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'og-'));
const file = (...p) => `file://${resolve(root, ...p)}`;
const chrome = process.env.CHROME || 'chromium';
const font = (name) => file('src/assets/fonts', name);

const css = `
@font-face{font-family:'Inter Tight';font-weight:100 900;src:url(${font('inter-tight-cyrillic-wght-normal.woff2')}) format('woff2');unicode-range:U+0400-045F}
@font-face{font-family:'Inter Tight';font-weight:100 900;src:url(${font('inter-tight-latin-wght-normal.woff2')}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
@font-face{font-family:'Golos Text';font-weight:400 900;src:url(${font('golos-text-cyrillic-wght-normal.woff2')}) format('woff2');unicode-range:U+0400-045F}
@font-face{font-family:'Golos Text';font-weight:400 900;src:url(${font('golos-text-latin-wght-normal.woff2')}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
@font-face{font-family:'Plex';font-weight:500;src:url(${font('ibm-plex-mono-cyrillic-500-normal.woff2')}) format('woff2');unicode-range:U+0400-045F}
@font-face{font-family:'Plex';font-weight:500;src:url(${font('ibm-plex-mono-latin-500-normal.woff2')}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
*{box-sizing:border-box;margin:0}
html,body{margin:0;background:#08080a}
.og{position:relative;width:1200px;height:630px;overflow:hidden;color:#f2f0eb;font-family:'Golos Text',sans-serif;background:#08080a}
.photo{position:absolute;inset:0;background:url(${file('src/assets/podium/hero/hero-l.jpg')}) 62% 24%/auto 118%}
.shade{position:absolute;inset:0;background:linear-gradient(90deg,#08080a 0,rgba(8,8,10,.88) 26%,rgba(8,8,10,0) 54%),linear-gradient(0deg,rgba(8,8,10,.85) 0,rgba(8,8,10,0) 30%)}
.wm{position:absolute;left:52px;top:40px;font:800 30px/1 'Inter Tight';letter-spacing:-.035em}
h1{position:absolute;left:48px;top:150px;font:900 92px/.9 'Inter Tight';text-transform:uppercase;letter-spacing:-.045em}
h1 span{display:block}
h1 span:last-child{margin-top:14px}
.mono{font:500 15px/1 'Plex';letter-spacing:.14em;text-transform:uppercase}
.tc{position:absolute;left:52px;top:112px}
.tc i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#ff3b2f;box-shadow:0 0 12px 2px rgba(255,59,47,.7);margin-right:10px;vertical-align:1px}
.url{position:absolute;left:52px;bottom:44px;font-size:22px;font-weight:600}
.ex{position:absolute;right:48px;bottom:46px;color:#a9a6a1}
`;
const html = `<!doctype html><meta charset="utf-8"><style>${css}</style>
<div class="og">
  <div class="photo"></div><div class="shade"></div>
  <div class="wm">TryLook</div>
  <div class="tc mono"><i></i>Выход 01 / 05</div>
  <h1><span>Примерь</span><span>до того,</span><span>как купить</span></h1>
  <p class="url">trylook.ru</p>
  <p class="ex mono">Пример: модель и одежда созданы ИИ</p>
</div>`;

const page = join(dir, 'og.html');
writeFileSync(page, html);
const raw = join(dir, 'raw.png');
execFileSync(chrome, [
  '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
  '--force-device-scale-factor=1', '--window-size=1200,900', '--virtual-time-budget=5000',
  `--screenshot=${raw}`, `file://${page}`,
], { stdio: 'inherit' });
await sharp(raw).extract({ left: 0, top: 0, width: 1200, height: 630 }).jpeg({ quality: 86, mozjpeg: true }).toFile(resolve(root, 'public/og.jpg'));
rmSync(dir, { recursive: true, force: true });
console.log('public/og.jpg written');
