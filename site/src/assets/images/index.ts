import type { ImageMetadata } from 'astro';
import type { PaperName } from '../../data/papers';

import baseFull from './base-full.jpg';
import emeraldFull from './emerald-full.jpg';
import dressEmerald from '../garments/dress-emerald.png';
import dressRed from '../garments/dress-red.png';
import bagPink from '../garments/bag-pink.png';
import bagBlack from '../garments/bag-black.png';
import heelsBlack from '../garments/heels-black.png';
import sandalsGold from '../garments/sandals-gold.png';
import blouseCobalt from '../garments/blouse-cobalt.png';
import skirtWhite from '../garments/skirt-white.png';
import blazerButter from '../garments/blazer-butter.png';
import shirtSilk from '../garments/shirt-silk.png';
import jacketLeather from '../garments/jacket-leather.png';
import jeansBlue from '../garments/jeans-blue.png';

/**
 * Every image here is AI-generated for illustration (see CREDITS.md): the woman is not a real
 * person, and the garments are not real products. Wherever she appears, the «пример» label stays.
 */
export interface SiteImage {
  src: ImageMetadata;
  alt: string;
}

/**
 * The before/after pair: the same model in the same pose, 1536×2048 each and aligned by the eyes,
 * so they stack in the slider with no extra alignment. Only the clothes change.
 */
export const portraits = {
  before: {
    src: baseFull,
    alt: 'Девушка в белой футболке, голубых джинсах и бежевых балетках в полный рост на светло-сером студийном фоне',
  },
  after: {
    src: emeraldFull,
    alt: 'Та же девушка в той же позе в изумрудном шёлковом платье, с чёрной сумкой и в чёрных туфлях на шпильке, фон тот же',
  },
} satisfies Record<string, SiteImage>;

export type GarmentId =
  | 'dress-emerald'
  | 'dress-red'
  | 'bag-pink'
  | 'bag-black'
  | 'heels-black'
  | 'sandals-gold'
  | 'blouse-cobalt'
  | 'skirt-white'
  | 'blazer-butter'
  | 'shirt-silk'
  | 'jacket-leather'
  | 'jeans-blue';

/**
 * A garment of the sample wardrobe. `src` is a cut-out (PNG with alpha) that stands on its paper;
 * a photo with its own ground (JPEG) would be shown as a print with a white border instead
 * (see components/WardrobeImage.astro).
 */
export interface Garment {
  id: GarmentId;
  src: ImageMetadata;
  alt: string;
  /** The title on its tile, in the serif. */
  name: string;
  /** The wardrobe section it lives in, in Jost. */
  kind: string;
  /** The paper that flatters it (the site's fixed version of the app's paperFor). */
  paper: PaperName;
}

export const garments: Record<GarmentId, Garment> = {
  'dress-emerald': {
    id: 'dress-emerald', src: dressEmerald, paper: 'peony',
    name: 'Изумрудное платье', kind: 'Платья',
    alt: 'Изумрудное шёлковое платье макси на тонких бретелях',
  },
  'dress-red': {
    id: 'dress-red', src: dressRed, paper: 'sky',
    name: 'Красное платье', kind: 'Платья',
    alt: 'Красное атласное платье миди на широких бретелях',
  },
  'bag-pink': {
    id: 'bag-pink', src: bagPink, paper: 'pistachio',
    name: 'Розовая сумочка', kind: 'Сумки',
    alt: 'Розовая мини-сумка с жёсткой ручкой и золотистой застёжкой',
  },
  'bag-black': {
    // Black leather and gold hardware on the orange of a gift box.
    id: 'bag-black', src: bagBlack, paper: 'mandarin',
    name: 'Чёрная сумка', kind: 'Сумки',
    alt: 'Чёрная кожаная сумка с двумя ручками и золотистым замком',
  },
  'heels-black': {
    id: 'heels-black', src: heelsBlack, paper: 'lilac',
    name: 'Лодочки', kind: 'Обувь',
    alt: 'Пара чёрных лакированных туфель на шпильке',
  },
  'sandals-gold': {
    id: 'sandals-gold', src: sandalsGold, paper: 'chocolate',
    name: 'Золотые босоножки', kind: 'Обувь',
    alt: 'Пара золотых босоножек на шпильке с тонкими ремешками',
  },
  'blouse-cobalt': {
    id: 'blouse-cobalt', src: blouseCobalt, paper: 'butter',
    name: 'Синяя блуза', kind: 'Верх',
    alt: 'Синяя шёлковая блуза с V-образным вырезом и длинными рукавами',
  },
  'skirt-white': {
    id: 'skirt-white', src: skirtWhite, paper: 'cherry',
    name: 'Юбка плиссе', kind: 'Низ',
    alt: 'Белая плиссированная юбка миди',
  },
  'blazer-butter': {
    id: 'blazer-butter', src: blazerButter, paper: 'cobalt',
    name: 'Жёлтый пиджак', kind: 'Верхняя одежда',
    alt: 'Однобортный пиджак нежно-жёлтого цвета',
  },
  'shirt-silk': {
    id: 'shirt-silk', src: shirtSilk, paper: 'sky',
    name: 'Шёлковая рубашка', kind: 'Верх',
    alt: 'Шёлковая рубашка цвета слоновой кости',
  },
  'jacket-leather': {
    id: 'jacket-leather', src: jacketLeather, paper: 'peony',
    name: 'Косуха', kind: 'Верхняя одежда',
    alt: 'Чёрная кожаная куртка-косуха на молнии',
  },
  'jeans-blue': {
    id: 'jeans-blue', src: jeansBlue, paper: 'mandarin',
    name: 'Джинсы', kind: 'Низ',
    alt: 'Синие прямые джинсы с высокой посадкой',
  },
};

/**
 * «Гардероб как витрина»: feminine pieces first (dresses, bags, heels and sandals, the blouse, the
 * skirt, the blazer), then the rest. Papers never repeat side by side or one above the other at 2,
 * 3 or 4 columns (checked below, at build time).
 */
export const showcase: Garment[] = (
  [
    'dress-emerald', 'dress-red',
    'bag-pink', 'bag-black',
    'heels-black', 'sandals-gold',
    'blouse-cobalt', 'skirt-white', 'blazer-butter',
    'shirt-silk', 'jacket-leather', 'jeans-blue',
  ] satisfies GarmentId[]
).map((id) => garments[id]);

for (const cols of [2, 3, 4]) {
  showcase.forEach((g, i) => {
    const right = i % cols < cols - 1 ? showcase[i + 1] : undefined;
    const below = showcase[i + cols];
    for (const next of [right, below]) {
      if (next && next.paper === g.paper) {
        throw new Error(`[showcase] ${g.id} and ${next.id} touch on the same paper (${g.paper}) at ${cols} columns`);
      }
    }
  });
}

/** «Как это работает», step 2: the pieces of the emerald look, fanned on butter. */
export const lookPieces = {
  dress: garments['dress-emerald'],
  bag: garments['bag-black'],
  heels: garments['heels-black'],
};

/** «Что надеть сегодня»: the outfit for a cool dry +12°, a light layer instead of a coat. */
export const dayOutfit = {
  blazer: garments['blazer-butter'],
  jeans: garments['jeans-blue'],
  heels: garments['heels-black'],
  bag: garments['bag-black'],
};
