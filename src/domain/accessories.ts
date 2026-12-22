import { WardrobeItem } from '../data/mock';

/**
 * Accessories the try-on can put on: one hat, one scarf, one pair of gloves
 * and one bag per look, each in its own upload slot (ai-server tryon_policy
 * accessory_instruction). Jewellery is not worn yet.
 */
export type AccessorySlot = 'hat' | 'scarf' | 'gloves' | 'bag';
export const ACCESSORY_CATEGORIES: Record<string, AccessorySlot> = {
  Шапка: 'hat', Кепка: 'hat', Шляпа: 'hat', Шарф: 'scarf', Перчатки: 'gloves'
};
/** Sections a try-on can dress: garments, and now bags and accessories too. */
export const TRYON_SECTIONS = ['Верх', 'Низ', 'Обувь', 'Верхняя одежда', 'Аксессуары', 'Сумки'];

/**
 * The old «Платья» section: garments saved before a dress was read as a one-piece top. The server dresses a one-piece by
 * its category (ai-server ONE_PIECE_GARMENTS) in the top's slot, as the analysis files a dress today: such a garment is
 * tried on as a «Верх». Anything else filed there is not (its slot is unknown).
 */
export const LEGACY_DRESS_SECTION = 'Платья';
export const ONE_PIECE_CATEGORIES = new Set(['Платье', 'Сарафан', 'Комбинезон']);
export function tryOnPiece<T extends { section: string; category: string }>(item: T): T {
  return item.section === LEGACY_DRESS_SECTION && ONE_PIECE_CATEGORIES.has(item.category) ? { ...item, section: 'Верх' } : item;
}
/** Whether the try-on can dress a garment's section (the old «Платья» counted as the top it is). */
export const tryOnSection = (item: { section: string; category: string }) => TRYON_SECTIONS.includes(tryOnPiece(item).section);

export const accessorySlot = (item: WardrobeItem): AccessorySlot | null =>
  item.section === 'Сумки' ? 'bag' : ACCESSORY_CATEGORIES[item.category] || null;
