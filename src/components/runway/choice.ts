// The choice of garments for one try-on, the same in «Примерка» and in «Гардероб» (its «Примерить · N вещи» bar).
// No React Native here (tests/home-harmony.cjs).
import { WardrobeItem } from '../../data/mock';
import { isLegwear } from '../../domain/legwear';
import { accessorySlot } from '../../domain/accessories';

const ONE_PIECE = new Set(['Платье', 'Сарафан', 'Комбинезон']);
// How many garments of a section one look can layer, and how many the upper
// body takes in all: a T-shirt, a long-sleeve, a hoodie and a jacket.
const LAYERS: Record<string, number> = { 'Верх': 4, 'Верхняя одежда': 2 };
export const UPPER = ['Верх', 'Верхняя одежда'];
const MAX_UPPER = 4;

/**
 * `item` tapped in the choice `previous` (ids): out if it was in; else in, and what it cannot go with leaves. Upper layers
 * combine (the server puts them on in their natural order); one more of a full section, or of a full upper body, replaces
 * the oldest of it; tights pair with a skirt or a dress; one of each accessory; a one-piece and a top or a bottom exclude
 * each other.
 */
export function toggleChoice(previous: string[], item: WardrobeItem, items: WardrobeItem[]): string[] {
  if (previous.includes(item.id)) return previous.filter(id => id !== item.id);
  const find = (id: string) => items.find(candidate => candidate.id === id);
  const sectionOf = (id: string) => find(id)?.section || '';
  const groupOf = (candidate?: WardrobeItem) => candidate ? isLegwear(candidate) ? 'legwear' : accessorySlot(candidate) || candidate.section : '';
  const layers = LAYERS[item.section] || 1;
  const sameSection = previous.filter(id => groupOf(find(id)) === groupOf(item));
  const dropped = new Set(sameSection.slice(0, Math.max(0, sameSection.length - layers + 1)));
  if (UPPER.includes(item.section)) {
    const upper = previous.filter(id => UPPER.includes(sectionOf(id)) && !dropped.has(id));
    upper.slice(0, Math.max(0, upper.length - MAX_UPPER + 1)).forEach(id => dropped.add(id));
  }
  return [...previous.filter(id => {
    const current = find(id);
    if (!current || dropped.has(id)) return false;
    if (ONE_PIECE.has(item.category) && ['Верх', 'Низ'].includes(current.section) && !isLegwear(current) && current.id !== item.id) return false;
    if (ONE_PIECE.has(current.category) && ['Верх', 'Низ'].includes(item.section) && !isLegwear(item)) return false;
    return true;
  }), item.id];
}
