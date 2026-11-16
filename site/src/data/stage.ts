import { getImage } from 'astro:assets';
import heroL from '../assets/podium/hero/hero-l.jpg';
import heroP from '../assets/podium/hero/hero-p.jpg';

/** Wide screens get the landscape runway photograph; phones and tall windows the portrait one. */
export const WIDE = '(min-width: 900px) and (min-aspect-ratio: 5/4)';
/** The landscape photo covers the section: its width is the screen's, or more on a squarer window. */
export const SIZES_HERO = 'max(100vw, 178vh)';

/** The two hero photographs (AVIF and WebP); the landing preloads the AVIF its screen will use. */
export async function heroImages() {
  const [lAvif, lWebp, pAvif, pWebp, fallback] = await Promise.all([
    getImage({ src: heroL, widths: [1280, 1920, 2400, 2880], format: 'avif', quality: 60 }),
    getImage({ src: heroL, widths: [1280, 1920, 2400, 2880], format: 'webp', quality: 78 }),
    getImage({ src: heroP, widths: [720, 1080, 1350, 1620], format: 'avif', quality: 60 }),
    getImage({ src: heroP, widths: [720, 1080, 1350, 1620], format: 'webp', quality: 78 }),
    getImage({ src: heroP, width: 1080, format: 'webp', quality: 78 }),
  ]);
  return { lAvif, lWebp, pAvif, pWebp, fallback };
}
