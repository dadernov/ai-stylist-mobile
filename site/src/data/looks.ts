import type { ImageMetadata } from 'astro';
import { PAPERS, type PaperName } from './papers';
import manifest from '../assets/cover/looks/manifest.json';

/**
 * The cover's looks: the same AI-generated model in the same pose and framing, re-dressed by
 * TryLook's try-on, each on its own paper. Built from the assets manifest
 * (`assets/cover/looks/manifest.json`, copied from the assets task with `<id>.png` beside it and
 * each look's first piece in `assets/cover/garments/`), so a new look is a new manifest entry.
 *
 * `person` is the cut-out (RGBA, one canvas and framing for every look), `chip` the garment in
 * the look's round chip, `alt` describes the person, `name` is the chip's accessible name.
 */
export interface CoverLook {
  id: string;
  paper: PaperName;
  person: ImageMetadata;
  chip: ImageMetadata;
  alt: string;
  name: string;
}

interface ManifestLook {
  id: string;
  paper: string;
  pieces: string[];
  alt: string;
}

const persons = import.meta.glob<ImageMetadata>('../assets/cover/looks/*.png', { eager: true, import: 'default' });
const garments = import.meta.glob<ImageMetadata>('../assets/cover/garments/*.png', { eager: true, import: 'default' });

/** Short names for the chips. */
const NAMES: Record<string, string> = {
  emerald: 'Изумрудное платье',
  red: 'Красное платье',
  blazer: 'Жёлтый жакет',
  cobalt: 'Синяя блузка и белая юбка',
  base: 'Белая футболка и джинсы',
};

/** The cover opens on the most striking look; the rest follow in manifest order. */
const FIRST = 'emerald';

function isPaper(name: string): name is PaperName {
  return Object.hasOwn(PAPERS, name);
}

function toLook(entry: ManifestLook): CoverLook | null {
  const person = persons[`../assets/cover/looks/${entry.id}.png`];
  const chip = garments[`../assets/cover/garments/${entry.pieces[0]}.png`];
  if (!person || !chip) {
    console.warn(`[cover] look «${entry.id}» skipped: ${!person ? `looks/${entry.id}.png` : `garments/${entry.pieces[0]}.png`} is missing`);
    return null;
  }
  if (!isPaper(entry.paper)) throw new Error(`[cover] look «${entry.id}»: unknown paper «${entry.paper}»`);
  // Each alt stands on its own (the manifest words later looks as «Та же девушка…»).
  const alt = entry.alt.replace(/^Та же девушка/, 'Девушка');
  return { id: entry.id, paper: entry.paper, person, chip, alt, name: NAMES[entry.id] ?? alt };
}

const all = (manifest as ManifestLook[]).map(toLook).filter((look): look is CoverLook => look !== null);

export const COVER_LOOKS: CoverLook[] = [
  ...all.filter((look) => look.id === FIRST),
  ...all.filter((look) => look.id !== FIRST),
];

/** Responsive widths of the person cut-outs, and their rendered width (in step with Hero.astro). */
export const PERSON_WIDTHS = [480, 720, 960, 1200];
export const PERSON_SIZES = '(min-width: 900px) calc(75vh - 82px), (min-width: 600px) 48vh, 104vw';
