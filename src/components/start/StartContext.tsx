import { createContext, ReactNode, useContext, useMemo, useRef, useState } from 'react';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { isSample, missingSamples, SampleKey, starterKeys } from '../../domain/samples';
import { loadSamples } from '../../services/samples';
import { Gender } from '../../types/profile';

/** What any empty place in the app offers in place of a dead end: the photo, a garment of one's own, the ready-made ones. */
export type StartApi = {
  /** The wardrobe with «Добавить вещь» already open: one tap from anywhere to the camera or the gallery. */
  openAdd: () => void;
  setPhoto: (uri: string) => void;
  /** «Готовые вещи»: puts the set in the wardrobe (what of it is not there yet). */
  takeSamples: () => Promise<void>;
  removeSamples: () => void;
  taking: boolean;
  /** Ready-made garments not in the wardrobe yet, in the order they are offered. */
  left: SampleKey[];
  has: boolean;
};

const Context = createContext<StartApi | null>(null);
export const useStart = () => useContext(Context);

export function StartProvider({ items, gender, onAdd, onItems, onPhoto, onFailed, children }: {
  items: WardrobeItem[]; gender?: Gender; onAdd: () => void; onItems: (change: (current: WardrobeItem[]) => WardrobeItem[]) => void;
  onPhoto: (uri: string) => void; onFailed: () => void; children: ReactNode;
}) {
  const t = useT();
  const [taking, setTaking] = useState(false);
  const busy = useRef(false);
  const left = useMemo(() => missingSamples(items, starterKeys(gender)), [items, gender]);
  const has = useMemo(() => items.some(isSample), [items]);
  const act = useRef({ left, onAdd, onItems, onPhoto, onFailed, t });
  act.current = { left, onAdd, onItems, onPhoto, onFailed, t };
  const api = useMemo<StartApi>(() => ({
    taking, left, has,
    openAdd: () => act.current.onAdd(),
    setPhoto: uri => act.current.onPhoto(uri),
    takeSamples: async () => {
      if (busy.current || !act.current.left.length) return;
      busy.current = true; setTaking(true);
      try {
        const ready = await loadSamples(act.current.left, act.current.t);
        // After one's own garments: they are company for them, not a replacement.
        act.current.onItems(current => [...current, ...ready.filter(item => missingSamples(current, [item.id.split('-')[1] as SampleKey]).length)]);
      } catch { act.current.onFailed(); } finally { busy.current = false; setTaking(false); }
    },
    removeSamples: () => act.current.onItems(current => current.filter(item => !isSample(item))),
  }), [taking, left, has]);
  return <Context.Provider value={api}>{children}</Context.Provider>;
}
