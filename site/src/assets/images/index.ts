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

/** Garments on plain backgrounds, for the showcase strip. */
export const garments = {
  tee: { src: garmentTee, alt: 'Белая футболка на светло-сером фоне' },
  shirt: { src: garmentShirt, alt: 'Синяя льняная рубашка на деревянной вешалке на светлой стене' },
  jacket: { src: garmentJacket, alt: 'Чёрная кожаная куртка на белом фоне' },
  jeans: { src: garmentJeans, alt: 'Три пары джинсов разных оттенков синего на белом фоне' },
  skirt: { src: garmentSkirt, alt: 'Чёрная юбка с воланами из лент, разложенная на белом фоне' },
  sneakers: { src: garmentSneakers, alt: 'Пара светлых кроссовок без логотипов, вид спереди, на белом фоне' },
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
