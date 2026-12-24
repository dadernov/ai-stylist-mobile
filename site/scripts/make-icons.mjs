// Every icon of the app and the site from one drawing, design/icon.svg (a T-shirt, before and after).
// Run from site/:  node scripts/make-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const repo = resolve(import.meta.dirname, '../..');
const GROUND = '#FFFFFF';
const svg = readFileSync(resolve(repo, 'design/icon.svg'), 'utf8').replace(/<!--.*?-->/, '');
const bare = svg.replace(/<rect[^>]*\/>/, '');
/** The drawing with `k` times its room around it. */
const roomy = (s, k) => s.replace('0 0 100 100', `${50 - 50 * k} ${50 - 50 * k} ${100 * k} ${100 * k}`);
const png = (s, size) => sharp(Buffer.from(s), { density: 96 * size / 100 }).resize(size, size).png({ compressionLevel: 9, palette: true });

await png(svg, 1024).flatten({ background: GROUND }).toFile(resolve(repo, 'assets/icon.png'));
await png(roomy(bare, 1.35), 1024).toFile(resolve(repo, 'assets/adaptive-icon.png'));
await png(roomy(bare, 1.1), 512).toFile(resolve(repo, 'assets/splash-icon.png'));
await png(svg, 180).flatten({ background: GROUND }).toFile(resolve(repo, 'site/public/apple-touch-icon.png'));
writeFileSync(resolve(repo, 'site/public/favicon.svg'), svg.replace('height="100"', 'height="100" rx="22"'));
console.log('icons written');
