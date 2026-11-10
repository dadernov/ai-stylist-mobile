// «Обложка»: which coloured studio paper a garment or a look is shown on. No React Native here (tests/paper.cjs runs it in
// node): the paper is read from the garment's colour family, then picked from that family's list by a stable hash of the
// item's id, so the same piece always stands on the same paper and a wardrobe of black clothes is still many colours.
import { PAPER_NAMES, PAPERS, PaperName } from '../../constants/theme';

export type ColourFamily = 'black' | 'white' | 'blue' | 'green' | 'red' | 'pink' | 'yellow' | 'orange' | 'purple' | 'turquoise' | 'grey';

/** The papers that flatter each colour family (the spec's table). */
export const FAMILY_PAPERS: Record<ColourFamily, PaperName[]> = {
  black: ['butter', 'peony', 'lilac', 'sky', 'pistachio'],
  white: ['cobalt', 'cherry', 'chocolate', 'sky'],
  blue: ['mandarin', 'butter', 'peony'],
  green: ['peony', 'lilac', 'butter'],
  red: ['sky', 'pistachio', 'butter'],
  pink: ['pistachio', 'cobalt', 'sky'],
  yellow: ['cobalt', 'lilac', 'chocolate'],
  orange: ['sky', 'cobalt', 'lilac'],
  purple: ['butter', 'pistachio'],
  turquoise: ['mandarin', 'peony'],
  grey: ['cherry', 'cobalt', 'peony']
};

/** The paper of nothing in particular: an empty look, a screen with no garment in focus that still wants colour. */
export const DEFAULT_PAPER: PaperName = 'lilac';

// Stems of the colour names (lower case, ё as е), checked in this order: the dark neutrals first («тёмно-серый» is
// black), the colours before the light neutrals and greys («серо-голубой» is blue).
const NAME_STEMS: Array<[ColourFamily, string[]]> = [
  ['black', ['черн', 'графит', 'темно-сер', 'темносер', 'антрацит']],
  ['turquoise', ['бирюз', 'тиффани']],
  ['blue', ['син', 'деним', 'голуб', 'индиго', 'васильк']],
  ['green', ['зелен', 'олив', 'хаки', 'мят', 'изумруд', 'салат']],
  ['pink', ['розов', 'пудр', 'фукси', 'малин']],
  ['red', ['красн', 'бордо', 'винн', 'вишн', 'алый', 'кирпич']],
  ['yellow', ['желт', 'горчич', 'лимон', 'золот']],
  ['orange', ['оранж', 'карамел', 'коричн', 'шоколад', 'терракот', 'рыж', 'персик', 'корал', 'кэмел']],
  ['purple', ['фиолет', 'лаванд', 'сирен', 'лилов', 'баклаж']],
  ['white', ['бел', 'молоч', 'крем', 'беж', 'песоч', 'айвори', 'экрю']],
  ['grey', ['сер']]
];

const HEX = /^#?([0-9a-f]{6})$/i;

/** The family of a colour by its hue, saturation and lightness. */
function familyOfHex(hex: string): ColourFamily | null {
  const match = HEX.exec(hex.trim());
  if (!match) return null;
  const n = parseInt(match[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), chroma = max - min, l = (max + min) / 2;
  if (l < 0.14) return 'black';
  if (chroma < 0.1) return l < 0.3 ? 'black' : l > 0.86 ? 'white' : 'grey';
  const sector = max === r ? ((g - b) / chroma) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  const h = (sector * 60 + 360) % 360;
  // Cream, beige, sand: light warm neutrals belong with white.
  if (h >= 20 && h < 70 && l >= 0.74 && chroma <= 0.3) return 'white';
  if (h < 15 || h >= 345) return l > 0.7 ? 'pink' : 'red';
  if (h < 40) return 'orange';
  // Dark yellows are browns (warmer) or olives (greener).
  if (h < 70) return l < 0.32 ? (h < 52 ? 'orange' : 'green') : 'yellow';
  if (h < 165) return 'green';
  if (h < 195) return 'turquoise';
  if (h < 255) return 'blue';
  if (h < 320) return 'purple';
  return l > 0.45 ? 'pink' : 'red';
}

function familyOfName(name: string): ColourFamily | null {
  const text = name.trim().toLowerCase().replace(/ё/g, 'е');
  if (!text || text.startsWith('не определ')) return null;
  for (const [family, stems] of NAME_STEMS) if (stems.some(stem => text.includes(stem))) return family;
  return null;
}

/**
 * A garment's colour family: from the photo's own colour (the stylist profile's hex, or a hex in the colour field) when
 * there is one, else from its colour name; null when neither says.
 */
export function colourFamily(name?: string, hex?: string | null): ColourFamily | null {
  const fromHex = (hex && familyOfHex(hex)) || (name && HEX.test(name.trim()) ? familyOfHex(name) : null);
  return fromHex || (name ? familyOfName(name) : null);
}

/** FNV-1a with a final mix: the same id gives the same number on every device, close ids land far apart. */
function stableHash(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export type PaperSubject = { id: string; color?: string; profile?: { hex?: string | null } | null };

/** The paper a garment is shown on: one of the papers that flatter its colour, the same one every time. */
export function paperFor(item?: PaperSubject | null): PaperName {
  if (!item) return DEFAULT_PAPER;
  const family = colourFamily(item.color, item.profile?.hex);
  const list = family ? FAMILY_PAPERS[family] : PAPER_NAMES;
  return list[stableHash(item.id || '') % list.length];
}

/** A look takes the paper of its first top or one-piece garment; without one, of its outer layer, else its first piece. */
export function paperForLook(items: Array<PaperSubject & { section?: string }>): PaperName {
  const lead = items.find(item => item.section === 'Верх' || item.section === 'Платья')
    ?? items.find(item => item.section === 'Верхняя одежда')
    ?? items[0];
  return paperFor(lead ?? null);
}

/** Text on a paper: its ink, its secondary text, and whether the paper is dark (cobalt, cherry, chocolate). */
export function onPaper(name: PaperName): { ink: string; soft: string; isDark: boolean } {
  const paper = PAPERS[name];
  return { ink: paper.ink, soft: paper.soft, isDark: paper.ink === '#FFFFFF' };
}

type Timers = { set: (run: () => void, ms: number) => unknown; clear: (id: any) => void };
const realTimers: Timers = { set: (run, ms) => setTimeout(run, ms), clear: id => clearTimeout(id) };

/**
 * When text over a changing paper takes the new paper's ink: halfway through the cross-fade, once the new paper is most
 * of what shows (butter to cobalt never shows white on butter), or at once when the colour itself changes at once.
 * Each change is applied in turn, so over a run of papers the ink follows the colours as they take over.
 */
export function inkSwitch(apply: (paper: PaperName | null) => void, halfway: number, timers: Timers = realTimers) {
  const waiting = new Set<unknown>();
  const cancel = () => { waiting.forEach(id => timers.clear(id)); waiting.clear(); };
  return {
    change(paper: PaperName | null, instant: boolean) {
      if (instant) { cancel(); apply(paper); return; }
      const id = timers.set(() => { waiting.delete(id); apply(paper); }, halfway);
      waiting.add(id);
    },
    dispose: cancel
  };
}

/** The paper a hex stands for (a paper's own hex, as studioTint hands it around), or null for any other colour. */
export function paperOfHex(hex?: string | null): PaperName | null {
  if (!hex) return null;
  const wanted = hex.toUpperCase();
  return PAPER_NAMES.find(name => PAPERS[name].hex === wanted) ?? null;
}
