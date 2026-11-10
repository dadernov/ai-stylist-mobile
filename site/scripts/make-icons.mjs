// Writes public/favicon.svg and public/apple-touch-icon.png: a black square, a heavy «T» built from two
// bars (no font needed), and the tally light. Run from site/:  node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const svg = (r) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${r}" fill="#08080a"/>` +
  `<rect x="14" y="15" width="36" height="9.5" fill="#f2f0eb"/><rect x="27" y="15" width="10" height="35" fill="#f2f0eb"/>` +
  `<circle cx="51" cy="51" r="4" fill="#ff3b2f"/></svg>`;
writeFileSync(resolve(root, 'public/favicon.svg'), svg(12));
await sharp(Buffer.from(svg(0))).resize(180, 180).png({ compressionLevel: 9 }).toFile(resolve(root, 'public/apple-touch-icon.png'));
console.log('icons written');
