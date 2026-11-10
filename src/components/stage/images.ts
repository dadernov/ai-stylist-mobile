// The stage's prepared light (assets/stage, made with PIL: /var/tmp/podium-app/tools/prep_stage.py). Every image has its
// pixel size here, so a component can give its <Image> an explicit width and height.

export type StageImage = { source: number; width: number; height: number };

const image = (source: number, width: number, height: number): StageImage => ({ source, width, height });

export const STAGE_IMAGES = {
  /** The show's key light: a cone from above down to the floor line, which sits at FLOOR_IN_CONE of its height. */
  spotCone: image(require('../../../assets/stage/spot-cone.jpg'), 520, 1100),
  /** The pool of light on the glossy floor under a subject (white with alpha): lay its middle on the floor line. */
  floorPool: image(require('../../../assets/stage/floor-pool.png'), 640, 160),
  /** The corners falling into the dark (black with alpha), over the whole screen. */
  vignette: image(require('../../../assets/stage/vignette.png'), 260, 560),
  /** The studio's white cyclorama with its soft floor horizon at HORIZON_IN_STUDIO of its height. */
  studioHorizon: image(require('../../../assets/stage/studio-horizon.jpg'), 390, 844),
  /** A soft contact shadow on the studio floor (black with alpha). */
  contactShadow: image(require('../../../assets/stage/contact-shadow.png'), 400, 64),
  /** Flash-grey: the backdrop a flash leaves behind a try-on result. */
  flashGrey: image(require('../../../assets/stage/flash-grey.jpg'), 390, 844),
  // The shades a number stands on where it is laid over a photograph's corner: shade-corner-<corner>-<dark|light>.png,
  // the stage's ground colour with alpha, densest at that corner.
  /** Bottom-left, dark: the runway's result and its share card (the exit number over the photo's lower edge). */
  shadeCornerBottomLeftDark: image(require('../../../assets/stage/shade-corner-bottomleft-dark.png'), 320, 240),
  /** Top-right, dark (the show) and light (the studio): the contact sheet's enlarged frame and its frame number. */
  shadeCornerTopRightDark: image(require('../../../assets/stage/shade-corner-topright-dark.png'), 192, 192),
  shadeCornerTopRightLight: image(require('../../../assets/stage/shade-corner-topright-light.png'), 192, 192)
} as const;

/** Where the floor line is in the cone picture, and the horizon in the studio picture, as shares of their height. */
export const FLOOR_IN_CONE = 0.8;
export const HORIZON_IN_STUDIO = 0.7;

/**
 * Where a stage picture goes to cover a `width` × `height` surface without distortion: its own shape, scaled up until
 * both sides are covered, centred. Draw it with resizeMode="stretch" at this rect (`"cover"` is banned by the tests).
 */
export function coverRect(image: StageImage, width: number, height: number) {
  const scale = Math.max(width / image.width, height / image.height);
  const w = image.width * scale, h = image.height * scale;
  return { left: (width - w) / 2, top: (height - h) / 2, width: w, height: h };
}
