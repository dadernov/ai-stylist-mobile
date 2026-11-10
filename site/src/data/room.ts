import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import geo from '../assets/room/hero/geo.json';
import sceneL from '../assets/room/hero/scene-l.jpg';
import sceneP from '../assets/room/hero/scene-p.jpg';

/**
 * The entrance: the evening fitting room with the model in its arched mirror. One room photo per
 * orientation (`scene-l` 2400×1500 for wide screens, `scene-p` 1350×2400 for phones), with the first
 * look already in the glass, and for every look a crop of the glass alone (`glass-<l|p>-<id>`), cut
 * to the same box (`geo.json`, two pixels outside the measured glass), laid over the room to
 * re-dress her. Every picture is AI-generated (see CREDITS.md); the «пример» label stays.
 */

export interface HeroLook {
  id: string;
  /** The button's name and the caption beside the swatches. */
  name: string;
  /** The room photo's alt while this look is in the mirror. */
  alt: string;
  glassL: ImageMetadata;
  glassP: ImageMetadata;
  swatch: ImageMetadata;
}

const glass = import.meta.glob<ImageMetadata>('../assets/room/hero/glass-*.jpg', { eager: true, import: 'default' });
const swatches = import.meta.glob<ImageMetadata>('../assets/room/hero/swatch-*.jpg', { eager: true, import: 'default' });

const pick = (map: Record<string, ImageMetadata>, path: string) => {
  const image = map[path];
  if (!image) throw new Error(`[room] missing ${path}`);
  return image;
};

const ROOM = 'Примерочная вечером: арочное зеркало в латунной раме, по краям бархатные шторы. В зеркале отражается девушка';

const LIST: Array<Pick<HeroLook, 'id' | 'name'> & { wearing: string }> = [
  { id: 'emerald', name: 'Изумрудное платье', wearing: 'в изумрудном шёлковом платье, с чёрной сумкой' },
  { id: 'red', name: 'Красное платье', wearing: 'в красном атласном платье миди и золотых босоножках' },
  { id: 'blazer', name: 'Жёлтый пиджак и джинсы', wearing: 'в жёлтом пиджаке, белой футболке и голубых джинсах' },
  { id: 'cobalt', name: 'Синяя блуза и белая юбка', wearing: 'в синей шёлковой блузе и белой плиссированной юбке' },
  { id: 'base', name: 'Белая футболка и джинсы', wearing: 'в белой футболке и голубых джинсах' },
];

export const HERO_LOOKS: HeroLook[] = LIST.map(({ id, name, wearing }) => ({
  id,
  name,
  alt: `${ROOM} ${wearing}. Пример, создано ИИ`,
  glassL: pick(glass, `../assets/room/hero/glass-l-${id}.jpg`),
  glassP: pick(glass, `../assets/room/hero/glass-p-${id}.jpg`),
  swatch: pick(swatches, `../assets/room/hero/swatch-${id}.jpg`),
}));

/** Where the glass sits in each room photo, as percentages of the photo (for CSS). */
function box(o: { w: number; h: number; crop: number[]; glass: number[] }) {
  const [x0, y0, x1, y1] = o.crop;
  const [gx0, gx1] = o.glass;
  const pct = (v: number) => `${((v * 100) / 1).toFixed(4)}%`;
  return {
    left: pct(x0 / o.w),
    top: pct(y0 / o.h),
    width: pct((x1 - x0) / o.w),
    height: pct((y1 - y0) / o.h),
    /** The arch: a semicircle as wide as the glass, as a share of the box height. */
    archY: pct((gx1 - gx0) / 2 / (y1 - y0)),
    /** The glass's share of the photo width (for the type around it). */
    glassW: (gx1 - gx0) / o.w,
    /** The glass top and bottom as shares of the photo height. */
    glassTop: o.glass[2] / o.h,
    glassBottom: o.glass[3] / o.h,
  };
}

export const HERO_GEO = { l: box(geo.l), p: box(geo.p), ratioL: geo.l.w / geo.l.h, ratioP: geo.p.w / geo.p.h };

/** Wide screens get the landscape room; phones and tall windows the portrait one. */
export const LANDSCAPE = '(min-aspect-ratio: 1/1) and (min-width: 760px)';

/**
 * The room box covers the section: wide, 106 % of the width or 170 % of the height (whichever is
 * larger), anchored at the floor; tall, up to 150 % of the height and never narrower than the screen.
 */
export const SIZES_L = 'max(106.25vw, 170vh)';
export const SIZES_P = 'max(min(177vw, 84vh), 100vw)';

/** The two room photos, AVIF and WebP (the landing preloads the AVIF of the one its screen uses). */
export async function heroScenes() {
  const [lAvif, lWebp, pAvif, pWebp, fallback] = await Promise.all([
    getImage({ src: sceneL, widths: [1280, 1920, 2400], format: 'avif', quality: 62 }),
    getImage({ src: sceneL, widths: [1280, 1920, 2400], format: 'webp', quality: 78 }),
    getImage({ src: sceneP, widths: [720, 1080, 1350], format: 'avif', quality: 62 }),
    getImage({ src: sceneP, widths: [720, 1080, 1350], format: 'webp', quality: 78 }),
    getImage({ src: sceneP, width: 1080, format: 'webp', quality: 78 }),
  ]);
  return { lAvif, lWebp, pAvif, pWebp, fallback };
}
