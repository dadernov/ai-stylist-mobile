import { WardrobeItem } from '../data/mock';
import { isLegwear } from './legwear';

/**
 * A look named by its pieces, top first: «Свитшот с вышивкой и голубые джинсы», three or more as a list («Рубашка, жилет и
 * брюки»). Empty when it has no such pieces.
 */
export function lookName(selection: WardrobeItem[], and: string) {
  // A dress of the old «Платья» section names a look as any dress does.
  const named = selection.filter(item => ['Верх', 'Низ', 'Платья'].includes(item.section) && !isLegwear(item)).map(item => item.name.trim()).filter(Boolean);
  const words = named.map((name, i) => i ? name.charAt(0).toLocaleLowerCase() + name.slice(1) : name);
  if (words.length < 3) return words.join(` ${and} `);
  return `${words.slice(0, -1).join(and === '和' ? '、' : ', ')} ${and} ${words[words.length - 1]}`;
}

/**
 * The name a look or a try-on is shown by, the same in «Избранное» and «Примерки» (and on the result): a name the person
 * gave (or the stylist's) stays; a name that only lists its pieces («Шёлковая рубашка + Голубые джинсы», the try-on's own
 * default) reads as a phrase of the top and the bottom («Шёлковая рубашка и голубые джинсы»), else the leading piece.
 * `rest`: the pieces the title does not name (shown under it on the result).
 */
export function lookTitleOf(name: string, pieces: WardrobeItem[], and: string, garments?: { name: string }[]): { title: string; rest: WardrobeItem[] } {
  const known = new Set([...pieces, ...(garments || [])].map(piece => piece.name.trim()).filter(Boolean));
  const parts = name.split(' + ').map(part => part.trim()).filter(Boolean);
  // Only the pieces' own names, in any order, a piece gone from the wardrobe included: a name made by the app, not a person.
  const listed = !parts.length || parts.every(part => known.has(part));
  if (!listed || !pieces.length) return { title: name, rest: pieces };
  const phrase = lookName(pieces, and);
  if (phrase) return { title: phrase, rest: pieces.filter(piece => !(['Верх', 'Низ', 'Платья'].includes(piece.section) && !isLegwear(piece))) };
  const lead = pieces.find(piece => piece.section === 'Верх' || piece.section === 'Платья')
    ?? pieces.find(piece => piece.section === 'Верхняя одежда') ?? pieces[0];
  return { title: lead.name, rest: pieces.filter(piece => piece !== lead) };
}
