import { Dispatch, SetStateAction, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import type { WardrobeItem } from '../data/mock';
import { applyTidy, nextToTidy, tidyFailure, tidyKey } from '../domain/cutoutMeta';
import { isCutout } from '../components/studio/studio';
import { tidyGarment } from './ai';
import { hasAiConsent } from './aiConsent';
import { isPurged } from './accountStorage';
import { persistPhoto } from './photos';

/** The pause between two garments: the queue never competes with what the person is doing. */
const PAUSE_MS = 1500;

// For the whole session: what was tried (a failure is not asked again until the next launch) and whether the server
// said it has no /garment-tidy (or is down): then nothing more is asked this session.
const tried = new Set<string>();
let stopped = false;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
/** Resolves once the app is on screen again (at once if it is). */
const whenActive = () => new Promise<void>(resolve => {
  if (AppState.currentState === 'active' || AppState.currentState == null) { resolve(); return; }
  const subscription = AppState.addEventListener('change', state => { if (state === 'active') { subscription.remove(); resolve(); } });
});

/**
 * The wardrobe's cut-outs tidied again by the server (/garment-tidy: trimmed, stood straight, the edge cleaned), in the
 * background, one garment at a time with a pause between, only while the app is on screen and with the AI consent
 * given. Each tidied picture replaces the card picture (saved as the cut-outs are) with what was measured; the source
 * photo stays for the try-on. Resumable by nature: what is done is marked on the item (cutoutMeta.tidied), so the next
 * launch carries on where this one stopped. Silent: a failure skips the garment, a server without the endpoint stops it.
 */
export function useTidyQueue({ login, ready, items, setItems }: { login: string; ready: boolean; items: WardrobeItem[]; setItems: Dispatch<SetStateAction<WardrobeItem[]>> }) {
  const latest = useRef(items);
  latest.current = items;
  const running = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const pending = ready && !stopped && Boolean(nextToTidy(items, tried, isCutout));
  useEffect(() => {
    if (!pending || running.current || !login) return;
    running.current = true;
    void (async () => {
      try {
        if (!(await hasAiConsent(login))) return;
        while (alive.current && !stopped && !isPurged(login)) {
          await whenActive();
          const item = nextToTidy(latest.current, tried, isCutout);
          if (!item?.imageUri) return;
          tried.add(tidyKey(item));
          const sent = item.imageUri;
          try {
            const { image, cutoutMeta } = await tidyGarment(sent, item.category);
            if (!alive.current || isPurged(login)) return;
            const stored = (await persistPhoto(image, login)) || image;
            if (alive.current) setItems(current => applyTidy(current, item.id, sent, stored, cutoutMeta));
          } catch (error) {
            if (tidyFailure((error as { status?: number } | null)?.status) === 'stop') { stopped = true; return; }
          }
          await sleep(PAUSE_MS);
        }
      } finally {
        running.current = false;
      }
    })();
  }, [pending, login]);
}
