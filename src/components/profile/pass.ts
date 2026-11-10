// The backstage pass's pure maths (no React Native: tests/backstage-pass.cjs runs it in node): how big the name is set,
// the barcode drawn from the login, the season on the pass, how the try-on photo is cropped to a credential portrait.

/**
 * Inter Tight 900 capitals, measured (advance in em at size 1). Letters not listed are taken as 0.74 em; a character the
 * face has no glyph for (Chinese, say) falls back to a system face about 1 em wide.
 */
const WIDE: Record<string, number> = {
  I: 0.268, J: 0.564, L: 0.548, F: 0.561, E: 0.599, Ё: 0.599, Е: 0.599, Г: 0.562, Б: 0.624, Ь: 0.631, P: 0.633, Р: 0.633,
  M: 0.908, М: 0.908, W: 1.066, Ж: 1.152, Ш: 0.994, Щ: 1.1, Ю: 1.062, Ы: 0.899, Ф: 0.889, Ц: 0.8, Ъ: 0.799, Д: 0.79,
  '1': 0.429, '-': 0.451, '.': 0.35, "'": 0.349, '_': 0.5, '@': 0.95, ' ': 0.176
};
/** The tracking the name is set with, in em. */
export const NAME_TRACKING = -0.02;

const glyphWidth = (char: string) => {
  if (char in WIDE) return WIDE[char];
  // Latin and Cyrillic capitals and digits the table leaves out sit around 0.74 em; anything else is a fallback glyph.
  return /[A-ZА-ЯЁ0-9]/.test(char) ? 0.74 : /[⺀-鿿가-힯豈-﫿]/.test(char) ? 1.0 : 0.74;
};

/** How wide `text` is set in Inter Tight 900 capitals, in em. */
export function displayEm(text: string) {
  const chars = Array.from(text.toUpperCase());
  return chars.reduce((sum, char) => sum + glyphWidth(char) + NAME_TRACKING, 0) - (chars.length ? NAME_TRACKING : 0);
}

/**
 * The name on the pass, in display capitals: the largest size (≤ `max`) at which its longest word fits the width on one
 * line and the whole name wraps into at most two lines at word breaks. A word is never broken; past `min` it stays at
 * `min` (a very long login shrinks on its one line instead: fitLines). `lines` is how many lines it takes.
 */
export function nameFit(name: string, width: number, max: number, min = 16): { fontSize: number; lines: 1 | 2 } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length || width <= 0) return { fontSize: max, lines: 1 };
  const space = glyphWidth(' ');
  // 2 % spare: a platform's rounding must never push the last letter onto a line of its own.
  const usable = width * 0.98;
  const pack = (size: number) => {
    let lines = 1, line = 0;
    for (const word of words) {
      const w = displayEm(word) * size;
      if (line === 0) line = w;
      else if (line + space * size + w <= usable) line += space * size + w;
      else { lines += 1; line = w; }
    }
    return lines;
  };
  const longest = Math.max(...words.map(displayEm));
  let size = Math.min(max, usable / longest);
  while (pack(size) > 2 && size > min) size -= 1;
  size = Math.max(min, Math.floor(size));
  return { fontSize: size, lines: pack(size) > 1 ? 2 : 1 };
}

/** A 32-bit FNV-1a hash of a string: the same login always draws the same barcode. */
export function hash32(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/**
 * The barcode strip: bars of 1–3 pt with gaps of 1–3 pt across `width`, drawn from the login (deterministic, not a
 * real code). Guard bars at both ends, as on a printed code. Returns each bar's x and width.
 */
export function barcodeBars(seed: string, width: number): { x: number; w: number }[] {
  let state = hash32(seed || 'trylook') || 1;
  const next = () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 0x100000000; };
  const bars: { x: number; w: number }[] = [{ x: 0, w: 1 }, { x: 2, w: 1 }];
  let x = 5;
  while (x < width - 6) {
    const w = 1 + Math.floor(next() * 3);
    if (x + w > width - 6) break;
    bars.push({ x, w });
    x += w + 1 + Math.floor(next() * 3);
  }
  bars.push({ x: width - 3, w: 1 }, { x: width - 1, w: 1 });
  return bars;
}

/**
 * The show season of a date, as a fashion calendar writes it: spring–summer (March to August) «SS26», autumn–winter
 * (September to February) «FW26»; January and February still belong to the autumn–winter of the year before.
 */
export function seasonCode(date: Date) {
  const month = date.getMonth();
  const year = date.getFullYear();
  if (month >= 2 && month <= 7) return `SS${String(year % 100).padStart(2, '0')}`;
  return `FW${String((month <= 1 ? year - 1 : year) % 100).padStart(2, '0')}`;
}

/**
 * The credential portrait cut from the full-length try-on photo: the middle `share` of its width from near its top
 * (head and shoulders to the waist), scaled to fill the frame. Where to draw the whole picture inside the frame (it is
 * clipped by the frame); a photo too wide for that is fitted by its height instead, centred.
 */
export function portraitCrop(aspect: number | null | undefined, frameWidth: number, frameHeight: number, share = 0.52, headroom = 0.05) {
  const ratio = aspect && aspect > 0 && Number.isFinite(aspect) ? aspect : 0.75;
  let width = frameWidth / share;
  let height = width / ratio;
  if (height < frameHeight) { height = frameHeight; width = height * ratio; }
  const left = (frameWidth - width) / 2;
  const top = -Math.min(height * headroom, height - frameHeight);
  return { left, top, width, height };
}

/** The pass's size on a screen this wide: a tall card 30 pt in from the sides (22 on a narrow phone), at most 340. */
export function passGeometry(screenWidth: number) {
  const narrow = screenWidth < 360;
  const width = Math.min(340, Math.round(screenWidth - (narrow ? 44 : 60)));
  const pad = narrow ? 14 : 18;
  const inner = width - pad * 2;
  const portraitWidth = Math.round(inner * (narrow ? 0.4 : 0.38));
  const portraitHeight = Math.round(portraitWidth * 1.25);
  return { width, pad, inner, portraitWidth, portraitHeight, columnWidth: inner - portraitWidth - (narrow ? 12 : 16), nameMax: narrow ? 34 : 42 };
}
