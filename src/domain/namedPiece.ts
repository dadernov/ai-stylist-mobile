// The piece the stylist's line names («Горчичный акцент. Шёлковая рубашка под горчичный жакет…»): the board marks it with
// the red dot. Found on the client from the look's title and why until the server says it itself.

type Piece = { id: string; name?: string; category?: string };

// Russian endings cut off so that «горчичный жакет» meets «горчичную куртку»'s «горчичн», «джинсы» meets «джинсах».
const RU_ENDING = /(иями|ями|ами|ого|его|ому|ему|ыми|ими|ая|яя|ое|ее|ые|ие|ый|ий|ой|ую|юю|ым|им|ом|ем|ах|ях|ам|ям|ов|ев|ей|а|я|о|е|ы|и|у|ю|ь)$/;

/** A word's stem: lower case, ё as е, its ending cut (Russian) or its plural «s» (Latin); short words stay whole. */
export function stemOf(word: string): string {
  const w = word.toLocaleLowerCase('ru').replace(/ё/g, 'е');
  if (/^[a-z]+$/.test(w)) return w.length > 3 ? w.replace(/sses$/, 'ss').replace(/([^s])s$/, '$1') : w;
  if (/^[а-я]+$/.test(w) && w.length > 3) {
    const cut = w.replace(RU_ENDING, '');
    return cut.length >= 3 ? cut : w;
  }
  return w;
}

const wordsOf = (text: string) => (text.match(/[\p{L}\p{N}]+/gu) || []).map(stemOf);
/** Words that say nothing about which piece: «и», «под», «с», «in», «the». */
const significant = (stem: string) => stem.length >= 3;
const CJK = /[㐀-鿿]/;

/** How much of `phrase` the text says: its length when every significant word of it is there (any order), else 0. */
function said(phrase: string | undefined, text: string, stems: Set<string>): number {
  const value = (phrase || '').trim();
  if (!value) return 0;
  // Chinese has no spaces between words: the phrase itself, as it is.
  if (CJK.test(value)) return text.includes(value) ? value.length : 0;
  const words = wordsOf(value).filter(significant);
  return words.length && words.every(word => stems.has(word)) ? value.length : 0;
}

/** Part of the name in the title: a stylist names a look by its accent («Горчичный акцент» for «Горчичный жакет»). */
function partly(phrase: string | undefined, stems: Set<string>): number {
  return wordsOf(phrase || '').filter(word => word.length >= 4 && stems.has(word)).reduce((sum, word) => sum + word.length, 0);
}

/**
 * The id of the piece the stylist's line names, or null. In turn: a piece's whole name in the title, its category word
 * in the title, part of its name in the title, then its whole name in the why, its category in the why. At each step the
 * longest match wins; two pieces tied for it say nothing there (the next step decides). `category` may give the
 * category word in the interface's language as well (Jeans for Джинсы).
 */
export function namedPiece(pieces: Piece[], title: string | undefined, why: string | undefined, category: (piece: Piece) => string[] = piece => [piece.category || '']): string | null {
  if (pieces.length < 2) return null;
  const head = title || '', body = why || '';
  const headStems = new Set(wordsOf(head)), bodyStems = new Set(wordsOf(body));
  const categories = (piece: Piece) => [...new Set(category(piece).filter(word => word && word !== 'Не определено'))];
  const steps: Array<(piece: Piece) => number> = [
    piece => said(piece.name, head, headStems),
    piece => Math.max(0, ...categories(piece).map(word => said(word, head, headStems))),
    piece => partly(piece.name, headStems),
    piece => said(piece.name, body, bodyStems),
    piece => Math.max(0, ...categories(piece).map(word => said(word, body, bodyStems)))
  ];
  for (const score of steps) {
    let best = 0, winner: string | null = null, tied = false;
    for (const piece of pieces) {
      const value = score(piece);
      if (value > best) { best = value; winner = piece.id; tied = false; }
      else if (value > 0 && value === best) tied = true;
    }
    if (winner && !tied) return winner;
  }
  return null;
}
