// One-off: composes public/og.png (1200x630), the link preview, as a mini «Обложка» cover:
// peony paper with its sweep and grain, the TryLook masthead, the emerald look standing in
// front of it, and the cover line. Headless Chromium lays it out with the site's own fonts and
// files; sharp crops and compresses it.
// Run from site/:  CHROME=/path/to/chrome node scripts/make-og.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const dir = mkdtempSync(join(tmpdir(), 'og-'));
const file = (...p) => `file://${resolve(root, ...p)}`;
const chrome = process.env.CHROME || 'chromium';

const serif = (style) => file('node_modules/@fontsource-variable/noto-serif-display/files', `noto-serif-display-cyrillic-wght-${style}.woff2`);
const serifLatin = (style) => file('node_modules/@fontsource-variable/noto-serif-display/files', `noto-serif-display-latin-wght-${style}.woff2`);
const jost = (subset) => file('node_modules/@fontsource-variable/jost/files', `jost-${subset}-wght-normal.woff2`);
const mark = JSON.parse(readFileSync(resolve(root, 'src/assets/wordmark.json'), 'utf8'));

// Papers and their inks, as in src/styles/tokens.css.
const PEONY = '#f2a7c3';
const MAST = '#7a0f2b';
const SHADE = '#855c6b';

const css = `
@font-face{font-family:'Noto Serif Display';font-style:italic;font-weight:100 900;src:url(${serif('italic')}) format('woff2');unicode-range:U+0400-045F}
@font-face{font-family:'Noto Serif Display';font-style:italic;font-weight:100 900;src:url(${serifLatin('italic')}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
@font-face{font-family:'Jost';font-weight:100 900;src:url(${jost('cyrillic')}) format('woff2');unicode-range:U+0400-045F}
@font-face{font-family:'Jost';font-weight:100 900;src:url(${jost('latin')}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
*{box-sizing:border-box;margin:0}
html,body{margin:0;background:#fff}
.cover{position:relative;width:1200px;height:630px;overflow:hidden;background:${PEONY};color:#000;font-family:'Jost',sans-serif}
.cover::before,.cover::after{content:'';position:absolute;inset:0}
.cover::before{background:linear-gradient(180deg,rgba(255,255,255,.18) 0%,rgba(255,255,255,0) 55%,rgba(0,0,0,.1) 100%)}
.cover::after{background:url(${file('public/grain.png')}) repeat 0 0/256px}
.mast{position:absolute;z-index:1;left:44px;top:34px;width:1112px;height:auto;color:${MAST}}
.figure{position:absolute;z-index:2;left:612px;bottom:-14px;height:640px;width:480px}
.figure img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:50% 100%}
.shadow{position:absolute;left:50%;bottom:1.6%;width:38%;height:3.4%;transform:translateX(-50%);border-radius:50%;background:${SHADE};opacity:.85;filter:blur(8px)}
.line{position:absolute;z-index:3;left:52px;bottom:108px;width:660px;font-family:'Noto Serif Display',serif;font-style:italic;font-weight:300;font-size:60px;line-height:1.02;letter-spacing:-.012em}
.sub{position:absolute;z-index:3;left:52px;bottom:52px;font-size:22px;font-weight:500;color:#3a282f}
.example{position:absolute;z-index:3;left:1024px;bottom:58px;display:inline-flex;align-items:center;height:30px;padding:0 13px;border:1.5px solid #000;border-radius:999px;font-size:17px;font-weight:500}
`;
const svg = `<svg class="mast" viewBox="${mark.viewBox}" fill="currentColor" xmlns="http://www.w3.org/2000/svg">${mark.paths.map((d) => `<path d="${d}"/>`).join('')}</svg>`;
const html = `<!doctype html><meta charset="utf-8"><style>${css}</style>
<div class="cover">
  ${svg}
  <div class="figure"><span class="shadow"></span><img src="${file('src/assets/cover/looks/emerald.png')}"></div>
  <p class="line">Примерь платье до&nbsp;того, как купить</p>
  <p class="sub">trylook.ru</p>
  <span class="example">пример</span>
</div>`;

const page = join(dir, 'og.html');
writeFileSync(page, html);
const raw = join(dir, 'raw.png');
execFileSync(chrome, [
  '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
  '--force-device-scale-factor=1', '--window-size=1200,900', '--virtual-time-budget=4000',
  `--screenshot=${raw}`, `file://${page}`,
], { stdio: 'inherit' });
await sharp(raw)
  .extract({ left: 0, top: 0, width: 1200, height: 630 })
  .png({ palette: true, quality: 95, dither: 0.6, compressionLevel: 9, effort: 10 })
  .toFile(resolve(root, 'public/og.png'));
rmSync(dir, { recursive: true, force: true });
console.log('public/og.png written');
