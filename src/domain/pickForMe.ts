// «Подобрать за меня» in «Примерка»: a whole look made of the wardrobe, or the garments already chosen completed to one.
// No React Native here (tests/pick-for-me.cjs).
import { WardrobeItem } from '../data/mock';
import { Gender } from '../types/profile';
import { tryOnSection } from './accessories';
import { isLegwear } from './legwear';
import { buildLooks, isBottom, isOnePiece, Precipitation } from './outfits';

export type PickContext = { style: string; event: string; temperature: number | null; precipitation?: Precipitation; wind?: number | null; gender?: Gender };

/** What the try-on can dress: a garment with a photo, of a section it knows. */
const dressable = (item: WardrobeItem) => Boolean(item.imageUri) && tryOnSection(item);

/** How many looks are worth leafing through. */
const ENOUGH = 3;

/** The places on the body a garment takes; one that is taken gets nothing more from the app. */
function places(item: WardrobeItem): string[] {
  if (isLegwear(item)) return ['legwear'];
  if (isOnePiece(item)) return ['Верх', 'Низ'];
  return [item.section];
}

/** What a look is built around: the garment that says most about it. */
const ANCHOR_ORDER = [(item: WardrobeItem) => isOnePiece(item), (item: WardrobeItem) => item.section === 'Верх', isBottom,
  (item: WardrobeItem) => item.section === 'Обувь', (item: WardrobeItem) => item.section === 'Верхняя одежда'];

/** Whether the choice still wants a top, a bottom or shoes the wardrobe has. */
export function choiceIncomplete(items: WardrobeItem[], chosenIds: string[]) {
  const known = items.filter(dressable);
  const chosen = known.filter(item => chosenIds.includes(item.id));
  const taken = new Set(chosen.flatMap(places));
  return ['Верх', 'Низ', 'Обувь'].some(place => !taken.has(place) && known.some(item => !isOnePiece(item) && !isLegwear(item) && item.section === place));
}

/**
 * The looks on offer, the best first, as lists of ids. What is chosen always stays, and only the places it leaves free are
 * filled. A look already tried on (`tried`) comes after the new ones. Empty when nothing can be put together.
 */
export function picksFor(items: WardrobeItem[], chosenIds: string[], context: PickContext, tried: readonly (readonly string[])[] = []): string[][] {
  const wardrobe = items.filter(dressable);
  const chosen = chosenIds.map(id => wardrobe.find(item => item.id === id)).filter(Boolean) as WardrobeItem[];
  const anchor = ANCHOR_ORDER.map(rule => chosen.find(rule)).find(Boolean) ?? chosen[0];
  const taken = new Set(chosen.flatMap(places));
  const keyOf = (ids: readonly string[]) => [...ids].sort().join(',');
  const found = new Map<string, string[]>();
  const gather = (excludedIds: string[] = []) => {
    const looks = buildLooks(wardrobe, context.style, context.event, '', context.temperature, context.gender, false,
      { anchorId: anchor?.id, precipitation: context.precipitation, wind: context.wind, excludedIds });
    for (const look of looks) {
      const added = look.itemIds.map(id => wardrobe.find(item => item.id === id)).filter((item): item is WardrobeItem =>
        Boolean(item) && !chosen.includes(item!) && places(item!).every(place => !taken.has(place)));
      const items = [...chosen, ...added], ids = items.map(item => item.id);
      if (ids.length < 2 || !added.length || found.has(keyOf(ids))) continue;
      // Leaving a garment out may leave nobody dressed: a look without its top or bottom is no other option.
      const covered = new Set(items.flatMap(places));
      if (excludedIds.length && !(covered.has('Верх') && covered.has('Низ'))) continue;
      found.set(keyOf(ids), ids);
    }
  };
  gather();
  // A small wardrobe has one best look; the others are found without its bottom, its top, its shoes.
  const best = [...found.values()][0];
  if (best) for (const place of ['Низ', 'Верх', 'Обувь']) {
    if (found.size >= ENOUGH) break;
    const out = best.filter(id => !chosenIds.includes(id) && places(wardrobe.find(item => item.id === id)!).includes(place));
    if (out.length) gather(out);
  }
  const worn = new Set(tried.map(keyOf));
  return [...found.entries()].sort(([a], [b]) => Number(worn.has(a)) - Number(worn.has(b))).map(([, ids]) => ids);
}
