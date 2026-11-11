// The backstage pass's pure maths (no React Native: tests/first-look.cjs runs it in node): how big the name is set, how
// the try-on photo is cropped to the portrait, and the pass's size.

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

/**
 * The pass's size on a screen this wide: a calm card 32 pt in from the sides (24 on a narrow phone), at most 320, short
 * enough that the first rows of the list stand under it on a 390 × 844 phone: the portrait at a third of its width, the
 * name and its one fact beside it.
 */
export function passGeometry(screenWidth: number) {
  const narrow = screenWidth < 360;
  const width = Math.min(320, Math.round(screenWidth - (narrow ? 48 : 64)));
  const pad = narrow ? 14 : 16;
  const inner = width - pad * 2;
  const portraitWidth = Math.round(inner * (narrow ? 0.36 : 0.34));
  const portraitHeight = Math.round(portraitWidth * 1.25);
  return { width, pad, inner, portraitWidth, portraitHeight, columnWidth: inner - portraitWidth - (narrow ? 12 : 16), nameMax: narrow ? 26 : 30 };
}
