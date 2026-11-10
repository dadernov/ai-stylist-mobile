// One-off: composes public/og.jpg (1200x630), the link preview: the evening fitting room from the
// landing's entrance with the model in the mirror, the headline split around the mirror, the
// wordmark and the honest «пример» line. Headless Chromium lays it out with the site's own fonts and
// files; sharp crops and compresses it.
// Run from site/:  CHROME=/path/to/chrome-or-headless_shell node scripts/make-og.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'og-'));
const file = (...p) => `file://${resolve(root, ...p)}`;
const chrome = process.env.CHROME || 'chromium';

const serif = (subset) => file('node_modules/@fontsource/playfair-display/files', `playfair-display-${subset}-400-normal.woff2`);
const sans = (subset) => file('node_modules/@fontsource-variable/golos-text/files', `golos-text-${subset}-wght-normal.woff2`);
const mark = JSON.parse(readFileSync(resolve(root, 'src/assets/wordmark.json'), 'utf8'));
const geo = JSON.parse(readFileSync(resolve(root, 'src/assets/room/hero/geo.json'), 'utf8')).l;

// The room photo at 1200 px wide (750 tall), anchored at the floor: the top 120 px fall away.
const k = 1200 / geo.w;
const top = 750 - 630;
const [gx0, gx1] = geo.glass;
const left = gx0 * k - 30;
const right = gx1 * k + 30;

const css = `
@font-face{font-family:'Playfair Display';src:url(${serif('cyrillic')}) format('woff2');unicode-range:U+0400-045F}
@font-face{font-family:'Playfair Display';src:url(${serif('latin')}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
@font-face{font-family:'Golos Text';font-weight:400 700;src:url(${sans('cyrillic')}) format('woff2');unicode-range:U+0400-045F}
@font-face{font-family:'Golos Text';font-weight:400 700;src:url(${sans('latin')}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
*{box-sizing:border-box;margin:0}
html,body{margin:0;background:#15110f}
.og{position:relative;width:1200px;height:630px;overflow:hidden;color:#f3ece0;font-family:'Golos Text',sans-serif}
.scene{position:absolute;left:0;top:-${top}px;width:1200px;height:750px;background:url(${file('src/assets/room/hero/scene-l.jpg')}) center/cover}
.shade{position:absolute;inset:0;background:
  linear-gradient(180deg,rgba(12,8,7,.55) 0,rgba(12,8,7,0) 22%),
  radial-gradient(40% 34% at 22% 52%,rgba(12,8,7,.6),rgba(12,8,7,0)),
  radial-gradient(40% 34% at 78% 52%,rgba(12,8,7,.6),rgba(12,8,7,0)),
  linear-gradient(0deg,rgba(12,8,7,.8) 0,rgba(12,8,7,0) 26%)}
.mark{position:absolute;left:48px;top:40px;height:34px;width:auto;color:#f3ece0}
h1{position:absolute;top:255px;font:400 64px/1 'Playfair Display',serif;letter-spacing:-.012em;text-shadow:0 2px 24px rgba(0,0,0,.6)}
.a{right:${1200 - left}px;text-align:right}
.b{left:${right}px}
.url{position:absolute;left:48px;bottom:40px;font-size:22px;font-weight:500}
.ex{position:absolute;right:48px;bottom:42px;font-size:17px;color:#cbbcab}
`;
const svg = `<svg class="mark" viewBox="${mark.viewBox}" fill="currentColor" xmlns="http://www.w3.org/2000/svg">${mark.paths.map((d) => `<path d="${d}"/>`).join('')}</svg>`;
const html = `<!doctype html><meta charset="utf-8"><style>${css}</style>
<div class="og">
  <div class="scene"></div><div class="shade"></div>
  ${svg}
  <h1 class="a">Примерь<br>платье</h1>
  <h1 class="b">до&nbsp;того,<br>как купить</h1>
  <p class="url">trylook.ru</p>
  <p class="ex">Пример: девушка и одежда созданы ИИ</p>
</div>`;

const page = join(dir, 'og.html');
writeFileSync(page, html);
const raw = join(dir, 'raw.png');
execFileSync(chrome, [
  '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
  '--force-device-scale-factor=1', '--window-size=1200,900', '--virtual-time-budget=5000',
  `--screenshot=${raw}`, `file://${page}`,
], { stdio: 'inherit' });
await sharp(raw)
  .extract({ left: 0, top: 0, width: 1200, height: 630 })
  .jpeg({ quality: 86, mozjpeg: true })
  .toFile(resolve(root, 'public/og.jpg'));
rmSync(dir, { recursive: true, force: true });
console.log('public/og.jpg written');
