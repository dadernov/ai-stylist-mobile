import type { ImageMetadata } from 'astro';

import portraitABasics from './portrait-a-basics.jpg';
import portraitAJacket from './portrait-a-jacket.jpg';
import portraitBBlack from './portrait-b-black.jpg';
import portraitCMan from './portrait-c-man.jpg';
import garmentTee from './garment-tee.jpg';
import garmentShirt from './garment-shirt.jpg';
import garmentJacket from './garment-jacket.jpg';
import garmentJeans from './garment-jeans.jpg';
import garmentSkirt from './garment-skirt.jpg';
import garmentSneakers from './garment-sneakers.jpg';
import moodTrench from './mood-trench.jpg';

export interface SiteImage {
  src: ImageMetadata;
  alt: string;
}

/** Portraits (single adult, plain studio background). */
export const portraits = {
  /**
   * "Before" of the before/after pair. Pre-cropped to an exact 3:4 frame (1500x2000), same
   * head scale and position as `modelAfter` (source crops 2100x2800 from the originals,
   * head top at ~10% of frame height), so the two can be stacked in a slider with
   * `object-fit: cover; object-position: center` and no extra alignment.
   */
  modelBefore: {
    src: portraitABasics,
    alt: 'Девушка в коричневом лонгсливе и белых джинсах, по пояс и ниже, на сером студийном фоне',
  },
  /** "After" of the pair: same model, same studio, quilted jacket added. 3:4, aligned to `modelBefore`. */
  modelAfter: {
    src: portraitAJacket,
    alt: 'Та же девушка в светлой стёганой куртке поверх лонгслива и белых джинсах на том же сером фоне',
  },
  womanBlack: {
    src: portraitBBlack,
    alt: 'Девушка в чёрном топе и чёрных джинсах в полный рост на белом студийном фоне',
  },
  manCasual: {
    src: portraitCMan,
    alt: 'Мужчина в светлой футболке и бежевых брюках в полный рост на светлом студийном фоне',
  },
} satisfies Record<string, SiteImage>;

/** Garments on plain backgrounds (the showcase reads them through `wardrobe` below). */
export const garments = {
  tee: { src: garmentTee, alt: 'Белая футболка на светло-сером фоне' },
  shirt: { src: garmentShirt, alt: 'Синяя льняная рубашка на деревянной вешалке на светлой стене' },
  jacket: { src: garmentJacket, alt: 'Чёрная кожаная куртка на белом фоне' },
  jeans: { src: garmentJeans, alt: 'Три пары джинсов разных оттенков синего на белом фоне' },
  skirt: { src: garmentSkirt, alt: 'Чёрная юбка с воланами из лент, разложенная на белом фоне' },
  sneakers: { src: garmentSneakers, alt: 'Белые кроссовки, вид спереди, на белом фоне' },
} satisfies Record<string, SiteImage>;

/** Lifestyle / mood shots. */
export const moods = {
  trench: {
    src: moodTrench,
    alt: 'Девушка в бежевом тренче, голубой рубашке и джинсах у стены на городской улице',
  },
} satisfies Record<string, SiteImage>;

export const portraitList: SiteImage[] = Object.values(portraits);
export const garmentList: SiteImage[] = Object.values(garments);

export const moodList: SiteImage[] = Object.values(moods);

/**
 * The boutique wardrobe: one entry per slot, shared by the showcase grid and the collage in
 * «Как это работает». To swap in a new photo, import the file at the top of this module and
 * set `image: { src, alt }` on its entry; a slot without `image` renders the line sketch named
 * in `sketch` (see components/GarmentSketch.astro) on the same studio stage.
 *
 * Photos work best on a plain white or very light background: the stage multiplies them onto
 * its light-grey sweep, so a white backdrop disappears into it.
 */
export type SketchKind = 'dress' | 'bag' | 'heels';

export interface WardrobeItem {
  id: string;
  /** Card title in the showcase. */
  name: string;
  /** Small line under the title: the wardrobe section the item lives in. */
  kind: string;
  image?: SiteImage;
  /** Shown while `image` is missing. */
  sketch?: SketchKind;
  /** Accessible name of the sketch placeholder. */
  sketchAlt?: string;
  /** CSS object-position for the photo inside the 4:5 card. */
  fit?: string;
}

export const wardrobe = {
  // New photo: garment-dress.jpg → image: { src: garmentDress, alt: '…' }
  dress: { id: 'dress', name: 'Платье', kind: 'Платья', sketch: 'dress', sketchAlt: 'Эскиз платья на бретелях' },
  // New photo: garment-bag.jpg
  bag: { id: 'bag', name: 'Сумка', kind: 'Сумки', sketch: 'bag', sketchAlt: 'Эскиз сумки с ручкой' },
  // New photo: garment-heels.jpg
  heels: { id: 'heels', name: 'Туфли на шпильке', kind: 'Обувь', sketch: 'heels', sketchAlt: 'Эскиз туфли на шпильке' },
  jacket: { id: 'jacket', name: 'Кожаная куртка', kind: 'Верхняя одежда', image: garments.jacket, fit: '50% 55%' },
  shirt: { id: 'shirt', name: 'Рубашка', kind: 'Верх', image: garments.shirt, fit: '50% 45%' },
  jeans: { id: 'jeans', name: 'Джинсы', kind: 'Низ', image: garments.jeans, fit: '42% 50%' },
} satisfies Record<string, WardrobeItem>;

/** Showcase order: the look first (dress, bag, heels), then the everyday pieces. */
export const wardrobeList: WardrobeItem[] = Object.values(wardrobe);

/** «Как это работает», step 2: the pieces of one evening look. */
export const lookCollage: WardrobeItem[] = [wardrobe.dress, wardrobe.bag, wardrobe.heels];
