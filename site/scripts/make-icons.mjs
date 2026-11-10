// Writes public/favicon.svg and public/apple-touch-icon.png: the «T» of the wordmark in ivory on velvet, inside a brass hairline.
// Run from site/:  node scripts/make-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const mark = JSON.parse(readFileSync(resolve(root, 'src/assets/wordmark.json'), 'utf8'));
const T = mark.paths[0]; // the «T» spans about x 0..557, y 0..784 in wordmark units

const svg = (r) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><rect width="1000" height="1000" rx="${r}" fill="#5a1622"/><rect x="60" y="60" width="880" height="880" rx="${Math.max(0, r - 50)}" fill="none" stroke="#b08a4f" stroke-width="14" opacity=".75"/><path transform="translate(${500 - 279 * 0.86} ${520 - 392 * 0.86}) scale(0.86)" d="${T}" fill="#f3ece0"/></svg>`;

writeFileSync(resolve(root, 'public/favicon.svg'), svg(180));
await sharp(Buffer.from(svg(0))).resize(180, 180).png({ compressionLevel: 9 }).toFile(resolve(root, 'public/apple-touch-icon.png'));
console.log('icons written');
