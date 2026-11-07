import { WardrobeItem } from '../data/mock';
import { isLegwear } from './legwear';

/**
 * How a garment is worn in a try-on, set per garment: a top tucked in or out,
 * something with buttons or a zip worn open or closed. 'auto' leaves it to the
 * look. The same lists live on the server (ai-server tryon_policy).
 */
export type TuckChoice = 'auto' | 'tucked' | 'untucked';
export type FastenChoice = 'auto' | 'closed' | 'open';
export type GarmentOption = { tuck?: TuckChoice; fasten?: FastenChoice };
/** By wardrobe item id. */
export type GarmentOptions = Record<string, GarmentOption>;

const TUCKABLE = new Set(['Футболка', 'Поло', 'Лонгслив', 'Рубашка', 'Блуза', 'Топ', 'Майка', 'Водолазка', 'Свитер', 'Свитшот']);
const FASTENABLE = new Set(['Рубашка', 'Блуза', 'Кардиган', 'Жилет', 'Пиджак', 'Бомбер', 'Куртка', 'Пальто', 'Тренч', 'Плащ', 'Пуховик', 'Парка', 'Шуба']);

/** A top can be tucked only into trousers or a skirt of the same look; tights are no waistband for it. */
export const canTuck = (item: WardrobeItem, look: WardrobeItem[]) =>
  TUCKABLE.has(item.category) && look.some(other => other.section === 'Низ' && !isLegwear(other));
/** Zips or buttons down the front: read from the item's own photo (a zip hoodie does); the category only for an item not read yet. */
export const canFasten = (item: WardrobeItem) => item.traits?.opening ? item.traits.opening === 'front' : FASTENABLE.has(item.category);

/** What can be chosen for this look, derived from each garment's own data: one group per choice, inner layers first as picked. */
/**
 * A look asked for again by the ids it was saved with, some of them gone from the wardrobe since: what is left would be
 * another look, paid for under the old one's name. The dock then opens its setup step instead of starting at once.
 */
export const piecesMissing = (lookIds: string[] | undefined, present: { id: string }[]) =>
  Boolean(lookIds?.some(id => !present.some(item => item.id === id)));

export type WearChoice = { item: WardrobeItem; kind: 'fasten' | 'tuck' };
export function wearChoices(look: WardrobeItem[]): WearChoice[] {
  // A garment without a photo takes no part in the try-on, so nothing is asked about it.
  const worn = look.filter(item => item.imageUri);
  return worn.flatMap(item => [
    ...(canFasten(item) ? [{ item, kind: 'fasten' as const }] : []),
    ...(canTuck(item, look) ? [{ item, kind: 'tuck' as const }] : []),
  ]);
}

/** The choices that mean something for this look, without 'auto'. */
export function effectiveOptions(look: WardrobeItem[], options: GarmentOptions = {}): GarmentOptions {
  const result: GarmentOptions = {};
  for (const item of look) {
    const chosen = options[item.id] || {};
    const option: GarmentOption = {};
    if (chosen.tuck && chosen.tuck !== 'auto' && canTuck(item, look)) option.tuck = chosen.tuck;
    if (chosen.fasten && chosen.fasten !== 'auto' && canFasten(item)) option.fasten = chosen.fasten;
    if (Object.keys(option).length) result[item.id] = option;
  }
  return result;
}
