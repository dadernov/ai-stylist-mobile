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
import garmentDress from './garment-dress.jpg';
import garmentSneakers from './garment-sneakers.jpg';
import moodTrench from './mood-trench.jpg';

export interface SiteImage {
  src: ImageMetadata;
  alt: string;
}

/** Portraits (single adult, plain studio background). */
export const portraits = {
  /** Same model as `modelAfter`: simple basics, full body. Use as "before". */
  modelBefore: {
    src: portraitABasics,
    alt: 'Девушка в коричневом лонгсливе и белых джинсах, в полный рост, на сером студийном фоне',
  },
  /** Same model as `modelBefore`, with a quilted jacket and a bucket hat added. Use as "after". */
  modelAfter: {
    src: portraitAJacket,
    alt: 'Та же девушка в светлой стёганой куртке поверх лонгслива и белых джинсах на сером фоне',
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
  shirt: { src: garmentShirt, alt: 'Белая рубашка на вешалке' },
  jacket: { src: garmentJacket, alt: 'Чёрная кожаная куртка на белом фоне' },
  jeans: { src: garmentJeans, alt: 'Три пары джинсов разных оттенков синего на белом фоне' },
  skirt: { src: garmentSkirt, alt: 'Светлая юбка, разложенная на ткани' },
  dress: { src: garmentDress, alt: 'Красное платье с пайетками на светлом фоне' },
  sneakers: { src: garmentSneakers, alt: 'Белые высокие кеды на светлом фоне' },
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
