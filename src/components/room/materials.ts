// The bundled photographs of the room (AI-generated, see assets/room/). Every one has its pixel size here, so a component can
// give its <Image> an explicit width and height (iOS and the web size a bundled image to its file unless told otherwise).

export type RoomImage = { source: number; width: number; height: number };

const image = (source: number, width: number, height: number): RoomImage => ({ source, width, height });

export const ROOM_IMAGES = {
  /** Limewash plaster by day, flat (low detail: drawn stretched under the light layer). */
  plasterDay: image(require('../../../assets/room/plaster-day.jpg'), 450, 800),
  /** The same plaster with the window's light and leaf shadows on it: the layer that drifts. */
  plasterDayLight: image(require('../../../assets/room/plaster-day-light.jpg'), 828, 1472),
  /** Dark plaster in the evening, a lamp's pool of light at the top left. */
  plasterEve: image(require('../../../assets/room/plaster-eve.jpg'), 828, 1472),
  /** Linen, flat. */
  linen: image(require('../../../assets/room/linen.jpg'), 450, 800),
  /** Linen with the window and leaf shadows (by day). */
  linenDayLight: image(require('../../../assets/room/linen-day-light.jpg'), 828, 1472),
  /** The closed oxblood curtain, full frame. */
  curtain: image(require('../../../assets/room/curtain.jpg'), 828, 1472),
  /** One gathered velvet panel, cut out (transparent around it). */
  curtainPanel: image(require('../../../assets/room/curtain-panel.png'), 300, 758),
  /** A straight brass tube, edge to edge: stretches along any width. */
  rail: image(require('../../../assets/room/rail.png'), 1024, 55),
  /** A walnut hanger with a brass hook, frontal, cut out. */
  hanger: image(require('../../../assets/room/hanger.png'), 480, 306),
  /** A brass wall hook on a round backplate, cut out. */
  hook: image(require('../../../assets/room/hook.png'), 200, 259),
  /** A blank ivory woven label with selvedge edges, cut out. */
  label: image(require('../../../assets/room/label.png'), 720, 175),
  /** The fitting room by day, portrait, the mirror empty. */
  roomDay: image(require('../../../assets/room/room-day.jpg'), 1080, 1920),
  /** The fitting room in the evening, portrait, the mirror empty. */
  roomEve: image(require('../../../assets/room/room-eve.jpg'), 1080, 1920)
} as const;

/**
 * The mirror's glass in each room photo, as shares of the image (left, right, top, bottom of the arch's bounding box; the
 * top is the apex of the arch). Day and evening differ a little: the relit day photo moved the mirror.
 */
export const ROOM_MIRROR = {
  day: { left: 0.3585, right: 0.6389, top: 0.376, bottom: 0.7563 },
  evening: { left: 0.355, right: 0.645, top: 0.3882, bottom: 0.7871 }
} as const;

/**
 * The hanger picture's own geometry, as shares of its size: where the hook's bend sits (the rod passes through it), where
 * a garment's neckline meets the wood, where a print card is clipped on, and how far the arms reach.
 */
export const HANGER_GEOMETRY = { hookY: 0.1, neckY: 0.44, clipY: 0.78, aspect: 480 / 306 } as const;

/**
 * Where a room photograph goes to cover a `width` × `height` surface without distortion: its own shape, scaled up until
 * both sides are covered, centred. Draw it with resizeMode="stretch" at this rect (the rect already has its proportions).
 */
export function coverRect(image: RoomImage, width: number, height: number) {
  const scale = Math.max(width / image.width, height / image.height);
  const w = image.width * scale, h = image.height * scale;
  return { left: (width - w) / 2, top: (height - h) / 2, width: w, height: h };
}
