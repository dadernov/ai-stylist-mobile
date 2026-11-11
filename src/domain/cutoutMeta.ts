// What the server measured of a cut-out it tidied (ai-server cutout_tidy): its trimmed size, the opaque share of it, how
// far it was turned upright. Kept with the item for the picture it describes (imageUri): the board weighs the garment by it.

export type CutoutMeta = {
  /** The tidied picture's size in pixels (the garment trimmed to its pixels): its shape is w ÷ h. */
  w: number;
  h: number;
  /** The share of the picture its opaque pixels cover (0–1). */
  fill: number;
  /** How far the garment was turned to stand straight (degrees; 0 when it was not). */
  rotatedDeg: number;
  /** The picture is the server's tidied one: the re-tidy queue leaves it alone. */
  tidied: boolean;
};

const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value);

/** The server's meta (camelCase, or snake_case from an older build), or undefined when it is not one. */
export function decodeCutoutMeta(value: unknown): CutoutMeta | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const meta = value as Record<string, unknown>;
  const w = meta.w, h = meta.h, fill = meta.fill;
  if (!finite(w) || !finite(h) || !finite(fill) || (w as number) <= 0 || (h as number) <= 0) return undefined;
  const rotated = finite(meta.rotatedDeg) ? meta.rotatedDeg as number : finite(meta.rotated_deg) ? meta.rotated_deg as number : 0;
  return { w: Math.round(w as number), h: Math.round(h as number), fill: Math.max(0.01, Math.min(1, fill as number)), rotatedDeg: rotated,
    tidied: meta.tidied === undefined ? true : meta.tidied === true };
}

type Tidyable = { id: string; imageUri?: string; sourceImageUri?: string; cutoutMeta?: CutoutMeta };

/**
 * Whether the background re-tidy should take this item: a cut-out picture (a transparent PNG, the app's own test for it)
 * that the server has not tidied yet. Photographs with their own ground and pictures already tidied are left alone.
 */
export function needsTidy(item: Tidyable, isCutout: (uri?: string) => boolean): boolean {
  return Boolean(item.imageUri && isCutout(item.imageUri) && !item.cutoutMeta?.tidied);
}

/** The key a try is remembered by: the item and the very picture it had (a new picture is a new try). */
export function tidyKey(item: Tidyable) { return `${item.id}:${item.imageUri?.length ?? 0}:${item.imageUri?.slice(-32) ?? ''}`; }

/** The next item the queue takes: the first that needs it and was not tried this session. */
export function nextToTidy<T extends Tidyable>(items: T[], tried: ReadonlySet<string>, isCutout: (uri?: string) => boolean): T | undefined {
  return items.find(item => needsTidy(item, isCutout) && !tried.has(tidyKey(item)));
}

/**
 * What a failed request means for the queue: the server lacks the endpoint, refuses or is down, or there is no network
 * (no status) → stop for this session; a garment it could not read (422) or a passing refusal → skip that garment.
 */
export const tidyFailure = (status: number | undefined): 'stop' | 'skip' =>
  status === undefined || status === 401 || status === 403 || status === 404 || status === 405 || status === 501 || status === 502 || status === 503 || status === 429 ? 'stop' : 'skip';

/**
 * The tidied picture put on the item, only if the item still shows the picture that was sent (it may have been changed,
 * flattened or deleted meanwhile). The source photo and the cut-out kept for «Вернуть прежнее фото» stay as they are; the
 * style vector too (the same garment, read the same). An item with no source photo keeps the picture sent as its source:
 * the try-on (sourceImageUri || imageUri) receives exactly what it received before.
 */
export function applyTidy<T extends Tidyable>(items: T[], id: string, sent: string, image: string, meta: CutoutMeta): T[] {
  return items.map(item => item.id === id && item.imageUri === sent ? { ...item, imageUri: image, sourceImageUri: item.sourceImageUri || sent, cutoutMeta: { ...meta, tidied: true } } : item);
}
