/** The photos with a paid flat under way: two flats of different photos may overlap, the same photo never goes twice. */
export function createFlatLedger() {
  const running = new Set<string>();
  return {
    claim(photo: string) { if (running.has(photo)) return false; running.add(photo); return true; },
    release(photo: string) { running.delete(photo); },
    has: (photo: string) => running.has(photo),
  };
}

/** The picture a flat replaces: the first cut-out stays through further flats, so undoing always gets back to it. */
export const cutoutToKeep = (item: { imageUri?: string; cutoutUri?: string }) => item.cutoutUri || item.imageUri;
