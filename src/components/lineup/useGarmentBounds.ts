import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import type { WardrobeItem } from '../../data/mock';
import { isCutout } from '../studio/studio';
import { boundsFromPixels, GarmentBounds, gridSize } from './garmentBounds';

// Each cut-out's opaque box, read once a session from a small copy of its picture (garmentBounds): on the phone through
// Skia (already in Expo Go: the generation view draws with it), on the web through a canvas. One picture at a time, a
// frame apart, so a line-up of looks never stalls the stage. A picture that can't be read gets null: the figure then
// trims it by the server's own margin (assumedBounds).

type Reader = (uri: string) => Promise<{ pixels: ArrayLike<number>; w: number; h: number } | null>;

const known = new Map<string, GarmentBounds | null>();
const listeners = new Set<() => void>();
const queue: string[] = [];
let running = false;

/** A long data uri is known by its length and two slices of it: hashing it whole would cost more than reading it. */
const keyOf = (uri: string) => uri.length > 512 ? `${uri.length}:${uri.slice(40, 120)}:${uri.slice(-80)}` : uri;

let reader: Reader | null | undefined;
function loadReader(): Reader | null {
  if (reader !== undefined) return reader;
  reader = null;
  try {
    if (Platform.OS === 'web') {
      const doc = (globalThis as { document?: any }).document;
      if (!doc) return null;
      reader = uri => new Promise(resolve => {
        const image = new (globalThis as any).Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => {
          try {
            const { w, h } = gridSize(image.naturalWidth || image.width, image.naturalHeight || image.height);
            const canvas = doc.createElement('canvas');
            canvas.width = w; canvas.height = h;
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0, w, h);
            resolve({ pixels: context.getImageData(0, 0, w, h).data, w, h });
          } catch { resolve(null); }
        };
        image.onerror = () => resolve(null);
        image.src = uri;
      });
      return reader;
    }
    // Not the package root: it also loads the Canvas renderer, which asks for react-native-reanimated (see skiaModule).
    require('@shopify/react-native-skia/src/skia/NativeSetup');
    const { Skia } = require('@shopify/react-native-skia/src/skia/Skia');
    if (!Skia?.Surface?.Make || !Skia?.Image?.MakeImageFromEncoded) return null;
    reader = async uri => {
      const comma = uri.indexOf(',');
      const data = /^data:/i.test(uri) && comma > 0 ? Skia.Data.fromBase64(uri.slice(comma + 1)) : await Skia.Data.fromURI(uri);
      const image = data && Skia.Image.MakeImageFromEncoded(data);
      if (!image) return null;
      const { w, h } = gridSize(image.width(), image.height());
      const surface = Skia.Surface.Make(w, h);
      if (!surface) return null;
      surface.getCanvas().drawImageRect(image, Skia.XYWHRect(0, 0, image.width(), image.height()), Skia.XYWHRect(0, 0, w, h), Skia.Paint());
      surface.flush?.();
      const pixels = surface.makeImageSnapshot().readPixels();
      image.dispose?.(); data.dispose?.(); surface.dispose?.();
      // RGBA or BGRA by the platform: the alpha is the fourth byte either way.
      return pixels && pixels.length >= w * h * 4 && !(pixels instanceof Float32Array) ? { pixels, w, h } : null;
    };
  } catch {
    reader = null;
  }
  return reader;
}

function pump() {
  if (running) return;
  const uri = queue.shift();
  if (!uri) return;
  running = true;
  const done = (bounds: GarmentBounds | null) => {
    known.set(keyOf(uri), bounds);
    running = false;
    listeners.forEach(listener => listener());
    // The next one a frame later: the stage keeps its frames.
    setTimeout(pump, 16);
  };
  const read = loadReader();
  if (!read) { done(null); return; }
  read(uri).then(result => done(result ? boundsFromPixels(result.pixels, result.w, result.h) : null), () => done(null));
}

/**
 * The opaque box of each cut-out of these pieces, by item id: `undefined` while it is read, `null` when it can't be (the
 * figure then trims the server's margin). Photographs with their own ground are not read (they stand as prints).
 */
export function useGarmentBounds(items: WardrobeItem[] | undefined): Record<string, GarmentBounds | null | undefined> {
  const [version, setVersion] = useState(0);
  const key = (items || []).map(item => `${item.id}:${item.imageUri ? keyOf(item.imageUri) : ''}`).join('|');
  useEffect(() => {
    let alive = true;
    const wanted = (items || []).map(item => item.imageUri).filter((uri): uri is string => Boolean(uri && isCutout(uri)));
    const missing = wanted.filter(uri => !known.has(keyOf(uri)));
    if (!missing.length) return;
    const listener = () => { if (alive && wanted.every(uri => known.has(keyOf(uri)))) setVersion(n => n + 1); };
    listeners.add(listener);
    for (const uri of missing) if (!queue.some(other => keyOf(other) === keyOf(uri))) queue.push(uri);
    pump();
    return () => { alive = false; listeners.delete(listener); };
  }, [key]);
  return useMemo(() => Object.fromEntries((items || []).map(item => [item.id,
    item.imageUri && isCutout(item.imageUri) ? known.get(keyOf(item.imageUri)) : null])), [key, version]);
}
