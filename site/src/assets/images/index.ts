import type { ImageMetadata } from 'astro';

import lookBefore from './look-before.jpg';
import lookAfter from './look-after.jpg';
import garmentDress from './garment-dress.jpg';
import garmentBag from './garment-bag.jpg';
import garmentHeels from './garment-heels.jpg';
import garmentJacket from './garment-jacket.jpg';
import garmentShirt from './garment-shirt.jpg';
import garmentJeans from './garment-jeans.jpg';
import moodLook from './mood-look.jpg';

/**
 * Every photo here is AI-generated for illustration (see CREDITS.md): the woman is not a real
 * person, and the garments are not real products.
 */
export interface SiteImage {
  src: ImageMetadata;
  alt: string;
}

/** The before/after pair: one generated model, one studio. */
export const portraits = {
  /**
   * "Before": the generated source photo. 3:4 (1536x2048), the whole figure from head to feet.
   * `modelAfter` is the product's try-on of this very photo, shifted so the faces coincide, so the
   * two stack in a slider with `object-fit: cover; object-position: center` and no extra alignment.
   */
  modelBefore: {
    src: lookBefore,
    alt: 'Девушка в белой футболке, светлых джинсах и бежевых балетках в полный рост на светло-сером студийном фоне',
  },
  /** "After": the same photo after the try-on of the dress, bag and heels. 3:4, aligned to `modelBefore`. */
  modelAfter: {
    src: lookAfter,
    alt: 'Та же девушка в изумрудном шёлковом платье на бретелях, с чёрной сумкой в руке и в чёрных туфлях на шпильке на том же фоне',
  },
} satisfies Record<string, SiteImage>;

/** Garments alone on white (the showcase and the collage read them through `wardrobe` below). */
export const garments = {
  dress: { src: garmentDress, alt: 'Изумрудное шёлковое платье макси на тонких бретелях на белом фоне' },
  bag: { src: garmentBag, alt: 'Чёрная кожаная сумка с жёсткой ручкой и золотистым замком на белом фоне' },
  heels: { src: garmentHeels, alt: 'Пара чёрных лакированных туфель на шпильке на белом фоне' },
  jacket: { src: garmentJacket, alt: 'Чёрная кожаная косуха на молнии на белом фоне' },
  shirt: { src: garmentShirt, alt: 'Светлая шёлковая рубашка цвета слоновой кости на белом фоне' },
  jeans: { src: garmentJeans, alt: 'Синие прямые джинсы с высокой посадкой на белом фоне' },
} satisfies Record<string, SiteImage>;

/** Lifestyle / mood shots. */
export const moods = {
  look: {
    src: moodLook,
    alt: 'Девушка в изумрудном шёлковом платье с чёрной сумкой и в туфлях на шпильке в светлой студии',
  },
} satisfies Record<string, SiteImage>;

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
  dress: { id: 'dress', name: 'Платье', kind: 'Платья', image: garments.dress },
  bag: { id: 'bag', name: 'Сумка', kind: 'Сумки', image: garments.bag },
  heels: { id: 'heels', name: 'Туфли на шпильке', kind: 'Обувь', image: garments.heels },
  jacket: { id: 'jacket', name: 'Кожаная куртка', kind: 'Верхняя одежда', image: garments.jacket },
  shirt: { id: 'shirt', name: 'Шёлковая рубашка', kind: 'Верх', image: garments.shirt },
  jeans: { id: 'jeans', name: 'Джинсы', kind: 'Низ', image: garments.jeans },
} satisfies Record<string, WardrobeItem>;

/** Showcase order: the look first (dress, bag, heels), then the everyday pieces. */
export const wardrobeList: WardrobeItem[] = Object.values(wardrobe);

/** «Как это работает», step 2: the pieces of the evening look tried on in the before/after pair. */
export const lookCollage: WardrobeItem[] = [wardrobe.dress, wardrobe.bag, wardrobe.heels];
