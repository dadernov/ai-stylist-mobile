// Composes public/og.jpg (1200x630), the picture a shared link shows, with the site's own font and photos.
// Run from site/:  CHROME=/path/to/chrome-or-headless_shell node scripts/make-og.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const dir = mkdtempSync(join(tmpdir(), 'og-'));
const src = (p) => `file://${resolve(root, 'src/assets', p)}`;
const face = (part, range) => `@font-face{font-family:G;font-weight:400 800;src:url(${src(`fonts/geologica-${part}-wght-normal.woff2`)});unicode-range:${range}}`;
const html = `<meta charset="utf-8"><style>${face('cyrillic', 'U+0400-045F')}${face('latin', 'U+0000-00FF')}
body{margin:0;width:1200px;height:630px;background:#F0F0EE;color:#151516;position:relative;overflow:hidden}
b,h1,span,img{position:absolute;margin:0}
b{left:64px;top:52px;font:600 40px/1 G;letter-spacing:-.045em}
h1{left:64px;bottom:60px;font:600 82px/1.02 G;letter-spacing:-.035em}
img{top:40px;width:290px;height:550px;border-radius:28px;object-fit:cover}
span{right:44px;bottom:10px;font:400 14px G;color:#5E5E61}</style>
<b>TryLook</b><h1>Примерь<br>до того,<br>как купить</h1>
<img style="left:560px" src="${src('looks/look-weekend.jpg')}"><img style="left:866px" src="${src('looks/look-evening.jpg')}">
<span>Пример: фото созданы ИИ</span>`;

try {
  writeFileSync(join(dir, 'og.html'), html);
  // Taller than the picture and cut: headless Chrome takes some of the window's height for itself.
  execFileSync(process.env.CHROME || 'chromium', ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--window-size=1200,760',
    '--virtual-time-budget=2000', `--screenshot=${join(dir, 'og.png')}`, `file://${join(dir, 'og.html')}`], { stdio: 'ignore' });
  await sharp(join(dir, 'og.png')).extract({ left: 0, top: 0, width: 1200, height: 630 }).jpeg({ quality: 86, mozjpeg: true }).toFile(resolve(root, 'public/og.jpg'));
  console.log('og.jpg written');
} finally { rmSync(dir, { recursive: true, force: true }); }
