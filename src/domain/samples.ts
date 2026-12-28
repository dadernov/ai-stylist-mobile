import type { GarmentProfile, GarmentTraits, WardrobeItem } from '../data/mock';
import type { CutoutMeta } from './cutoutMeta';
import type { Gender } from '../types/profile';

// «Готовые вещи»: a small wardrobe that comes with the app, so that the first try-on, the look of the day and the ideas can
// be seen before a single garment has been photographed. The pictures are made by a neural network (said wherever they are
// offered). Once taken they are ordinary garments of the wardrobe, told apart by their id alone, and go in one tap.
// No React Native here (tests/samples.cjs runs it in node); the pictures themselves are services/samples.ts.

export type SampleKey = 'sweater' | 'jacket' | 'dress' | 'jeans' | 'shirt' | 'skirt' | 'boots' | 'trousers' | 'bag';

type Sample = Pick<WardrobeItem, 'category' | 'section' | 'color' | 'season' | 'material'> & {
  key: SampleKey;
  /** A key of the dictionaries: the garment is named in the language the app is in when it is taken. */
  name: string;
  meta: Pick<CutoutMeta, 'w' | 'h' | 'fill'>;
  traits?: GarmentTraits;
  profile: GarmentProfile;
  /** A piece cut for a woman: left out of what a man is given in one go (it can still be taken alone). */
  women?: boolean;
};

/** In the order they are offered: the ones that change a photo the most come first. */
export const SAMPLES: readonly Sample[] = [
  { key: 'sweater', name: 'Красный свитер', category: 'Свитер', section: 'Верх', color: 'Красный', season: 'Демисезон', material: 'Шерсть', meta: { w: 860, h: 592, fill: 0.571 },
    traits: { sleeves: 'long', length: 'hip', opening: 'none', bulk: 'bulky' },
    profile: { kind: 'chunky cable-knit sweater', colors: ['red'], hex: '#c81414', pattern: 'solid', material: 'wool', fit: 'relaxed', formality: 2, warmth: 4, styles: ['Кэжуал'], occasions: ['walk', 'travel', 'date'], seasons: ['winter', 'autumn', 'spring'] } },
  { key: 'jacket', name: 'Кожаная куртка', category: 'Куртка', section: 'Верхняя одежда', color: 'Черный', season: 'Демисезон', material: 'Кожа', meta: { w: 622, h: 860, fill: 0.669 },
    traits: { sleeves: 'long', length: 'hip', opening: 'front', bulk: 'thin' },
    profile: { kind: 'leather biker jacket', colors: ['black'], hex: '#1b1b1d', pattern: 'solid', material: 'leather', fit: 'slim', formality: 2, warmth: 3, styles: ['Кэжуал', 'Гранж', 'Стритвир'], occasions: ['walk', 'party', 'concert'], seasons: ['autumn', 'spring'] } },
  { key: 'dress', name: 'Изумрудное платье', category: 'Платье', section: 'Верх', color: 'Зеленый', season: 'Лето', material: 'Атлас', meta: { w: 271, h: 860, fill: 0.587 }, women: true,
    traits: { sleeves: 'none', length: 'long', opening: 'none', bulk: 'thin' },
    profile: { kind: 'satin slip maxi dress', colors: ['emerald green'], hex: '#1f5c49', pattern: 'solid', material: 'satin', fit: 'slim', formality: 5, warmth: 1, styles: ['Романтичный', 'Классика', 'Вечерний'], occasions: ['date', 'party', 'theatre'], seasons: ['summer', 'spring', 'autumn'] } },
  { key: 'jeans', name: 'Синие джинсы', category: 'Джинсы', section: 'Низ', color: 'Синий деним', season: 'Круглый год', material: 'Деним', meta: { w: 333, h: 860, fill: 0.863 },
    profile: { kind: 'straight-leg blue jeans', colors: ['blue'], hex: '#4a78b0', pattern: 'solid', material: 'denim', fit: 'regular', formality: 2, warmth: 2, styles: ['Кэжуал', 'Минимализм'], occasions: ['walk', 'travel', 'date'], seasons: ['winter', 'spring', 'summer', 'autumn'] } },
  { key: 'shirt', name: 'Шёлковая рубашка', category: 'Рубашка', section: 'Верх', color: 'Молочный', season: 'Круглый год', material: 'Шёлк', meta: { w: 585, h: 860, fill: 0.772 },
    traits: { sleeves: 'long', length: 'hip', opening: 'front', bulk: 'thin' },
    profile: { kind: 'ivory silk shirt', colors: ['ivory'], hex: '#efe6d8', pattern: 'solid', material: 'silk', fit: 'regular', formality: 4, warmth: 2, styles: ['Классика', 'Минимализм', 'Офисный'], occasions: ['office', 'date', 'theatre'], seasons: ['winter', 'spring', 'summer', 'autumn'] } },
  { key: 'skirt', name: 'Синяя юбка плиссе', category: 'Юбка', section: 'Низ', color: 'Синий', season: 'Демисезон', material: 'Атлас', meta: { w: 440, h: 860, fill: 0.779 }, women: true,
    profile: { kind: 'pleated satin midi skirt', colors: ['cobalt blue'], hex: '#0f4fc4', pattern: 'solid', material: 'satin', fit: 'long', formality: 4, warmth: 2, styles: ['Романтичный', 'Классика'], occasions: ['office', 'date', 'theatre'], seasons: ['spring', 'summer', 'autumn'] } },
  { key: 'boots', name: 'Ботинки на платформе', category: 'Ботинки', section: 'Обувь', color: 'Черный', season: 'Демисезон', material: 'Кожа', meta: { w: 860, h: 685, fill: 0.474 },
    profile: { kind: 'chunky platform chelsea boots', colors: ['black'], hex: '#151516', pattern: 'solid', material: 'leather', fit: 'regular', formality: 2, warmth: 3, styles: ['Кэжуал', 'Гранж', 'Стритвир'], occasions: ['walk', 'concert', 'travel'], seasons: ['autumn', 'winter', 'spring'] } },
  { key: 'trousers', name: 'Серые брюки', category: 'Брюки', section: 'Низ', color: 'Графит', season: 'Демисезон', material: 'Шерсть', meta: { w: 293, h: 860, fill: 0.784 },
    profile: { kind: 'charcoal wide-leg wool trousers', colors: ['charcoal grey'], hex: '#3c3c40', pattern: 'solid', material: 'wool', fit: 'relaxed', formality: 4, warmth: 3, styles: ['Классика', 'Офисный', 'Минимализм'], occasions: ['office', 'theatre', 'date'], seasons: ['autumn', 'winter', 'spring'] } },
  { key: 'bag', name: 'Чёрная сумка', category: 'Сумка', section: 'Сумки', color: 'Черный', season: 'Круглый год', material: 'Кожа', meta: { w: 665, h: 860, fill: 0.567 }, women: true,
    profile: { kind: 'structured leather top-handle bag', colors: ['black'], hex: '#1a1a1b', pattern: 'solid', material: 'leather', fit: 'regular', formality: 4, warmth: null, styles: ['Классика', 'Офисный'], occasions: ['office', 'date', 'theatre'], seasons: ['winter', 'spring', 'summer', 'autumn'] } },
];

const PREFIX = 'sample-';
/** A garment that came with the app. Its id says so; everything else about it is a garment like any other. */
export const isSample = (item: Pick<WardrobeItem, 'id'>) => item.id.startsWith(PREFIX);
export const sampleKeyOf = (item: Pick<WardrobeItem, 'id'>): SampleKey | undefined =>
  isSample(item) ? SAMPLES.find(sample => item.id.startsWith(`${PREFIX}${sample.key}-`))?.key : undefined;

/** The set given in one go: enough for several whole looks (tops, bottoms, shoes, a jacket); a man gets no dress, skirt or bag. */
export const starterKeys = (gender?: Gender): SampleKey[] =>
  SAMPLES.filter(sample => gender !== 'male' || !sample.women).map(sample => sample.key);

/** Of the set, what the wardrobe does not have yet: a second tap never brings doubles. */
export function missingSamples(items: readonly Pick<WardrobeItem, 'id'>[], keys: readonly SampleKey[]) {
  const have = new Set(items.map(sampleKeyOf));
  return keys.filter(key => !have.has(key));
}

/**
 * The garment a sample becomes. The id carries the time it was taken: one put away and taken again is a new garment (the
 * closet on the server remembers deleted ids).
 */
export function sampleItem(key: SampleKey, pictures: { card: string; photo: string }, name: (source: string) => string, now: number): WardrobeItem {
  const sample = SAMPLES.find(one => one.key === key)!;
  return {
    id: `${PREFIX}${key}-${now}`, name: name(sample.name), category: sample.category, section: sample.section, color: sample.color, season: sample.season,
    pattern: 'Однотонный', tags: [sample.color], material: name(sample.material || ''), size: '', store: '',
    imageUri: pictures.card, sourceImageUri: pictures.photo,
    cutoutMeta: { ...sample.meta, rotatedDeg: 0, tidied: true }, traits: sample.traits, profile: sample.profile,
  };
}

/** «Убрать готовые вещи» is offered once the wardrobe can do without them: this many garments of one's own. */
export const OWN_ENOUGH = 3;
export function samplesDone(items: readonly Pick<WardrobeItem, 'id'>[]) {
  const samples = items.filter(isSample).length;
  return samples > 0 && items.length - samples >= OWN_ENOUGH;
}
