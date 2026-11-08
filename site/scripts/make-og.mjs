// One-off: composes public/og.png (1200x630) and public/apple-touch-icon.png (180x180).
// Text is laid out by headless Chromium (needs the self-hosted woff fonts); sharp does the
// resizing and PNG compression. Run: node scripts/make-og.mjs   (CHROME env = chromium binary)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const dir = mkdtempSync(join(tmpdir(), 'og-'));
const font = (pkg, file) => resolve(root, 'node_modules/@fontsource', pkg, 'files', file);
const img = (n) => resolve(root, 'src/assets/images', n);
const chrome = process.env.CHROME || 'chromium';

const css = `
@font-face{font-family:Onest;font-weight:900;src:url(file://${font('onest', 'onest-cyrillic-900-normal.woff')})}
@font-face{font-family:Onest;font-weight:900;unicode-range:U+0000-00FF;src:url(file://${font('onest', 'onest-latin-900-normal.woff')})}
@font-face{font-family:Manrope;font-weight:600;src:url(file://${font('manrope', 'manrope-cyrillic-600-normal.woff')});unicode-range:U+0301,U+0400-045F}
@font-face{font-family:Manrope;font-weight:600;src:url(file://${font('manrope', 'manrope-latin-600-normal.woff')});unicode-range:U+0000-00FF}
*{box-sizing:border-box;margin:0}
html,body{margin:0}body{width:1200px;height:630px;background:#fff;color:#000;font-family:Manrope,sans-serif;position:relative;overflow:hidden}
.t{position:absolute;left:64px;top:170px;width:450px}
.w{font-family:Onest;font-weight:900;font-size:112px;letter-spacing:-0.03em;line-height:1}
.h{font-weight:600;font-size:34px;line-height:1.25;margin-top:28px;color:#222}
.ph{position:absolute;top:95px;width:310px;height:413px;border-radius:28px;background:#f2f2f2 center/cover}
.pill{position:absolute;left:14px;padding:6px 14px;border-radius:99px;background:rgba(255,255,255,.75);border:1px solid rgba(0,0,0,.12);font-size:17px;font-weight:600}
.cap{position:absolute;left:560px;top:545px;font-size:20px;color:#5c6068;font-weight:600}
`;
const html = `<!doctype html><meta charset=utf-8><style>${css}</style>
<div class=t><div class=w>TryLook</div><div class=h>ИИ-стилист: гардероб и виртуальная примерка</div></div>
<div class=ph style="left:560px;background-image:url(file://${img('portrait-a-basics.jpg')})"><span class=pill style="top:14px">До</span></div>
<div class=ph style="left:886px;background-image:url(file://${img('portrait-a-jacket.jpg')})"><span class=pill style="top:14px">После</span><span class=pill style="bottom:14px">пример</span></div>
<div class=cap>trylook.ru</div>`;
const f = join(dir, 'og.html');
writeFileSync(f, html);
const raw = join(dir, 'raw.png');
execFileSync(chrome, ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', '--window-size=1200,900', `--screenshot=${raw}`, `file://${f}`], { stdio: 'inherit' });
await sharp(raw).extract({ left: 0, top: 0, width: 1200, height: 630 }).png({ palette: true, quality: 90, compressionLevel: 9 }).toFile(resolve(root, 'public/og.png'));

const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><rect width="180" height="180" fill="#000"/><text x="90" y="128" text-anchor="middle" font-family="Georgia,serif" font-size="112" font-weight="700" fill="#fff">T</text></svg>`;
await sharp(Buffer.from(icon)).png().toFile(resolve(root, 'public/apple-touch-icon.png'));
