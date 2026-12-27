import { createContext, ReactNode, useContext, useEffect, useId, useState, useSyncExternalStore } from 'react';

/**
 * Windows the whole app opens — the AI consent, the generation window — must
 * appear over whatever is on screen. iOS presents a modal only from the screen
 * on top: opened from the app root while a sheet is up, it silently never shows
 * (react-native presents from the nearest view controller, and the root one is
 * busy with the sheet). So every sheet that can lead to such a window holds an
 * <OverlayOutlet/>, and these windows are drawn in the topmost one, or at the
 * root when no sheet is open.
 *
 * An app-wide window is itself such a screen: «Написать в поддержку» on a failed
 * try-on, opened beside the try-on window, was never seen. So these windows hold
 * an outlet too, and what opens later is drawn inside the one opened before it.
 */
class OverlayStore {
  private overlays = new Map<string, ReactNode>();
  // `owner`: the app-wide window the outlet is in; null for a sheet or a window of a screen.
  private outlets: { id: string; owner: string | null }[] = [];
  private listeners = new Set<() => void>();
  private version = 0;
  private emit() { this.version += 1; this.listeners.forEach(listener => listener()); }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getVersion = () => this.version;
  set(key: string, node: ReactNode) {
    if (node == null || node === false) {
      if (!this.overlays.has(key)) return;
      this.overlays.delete(key);
    } else this.overlays.set(key, node);
    this.emit();
  }
  register(id: string, owner: string | null) {
    this.outlets.push({ id, owner });
    this.emit();
    return () => { this.outlets = this.outlets.filter(outlet => outlet.id !== id); this.emit(); };
  }
  /** Where a window is drawn: over the last app-wide window opened before it, else over the topmost sheet, else at the root (null). */
  place(key: string) {
    const opened = [...this.overlays.keys()];
    const under = this.outlets.filter(outlet => outlet.owner !== null && opened.includes(outlet.owner) && opened.indexOf(outlet.owner) < opened.indexOf(key));
    const top = under.length ? under : this.outlets.filter(outlet => outlet.owner === null);
    return top[top.length - 1]?.id ?? null;
  }
  nodes() { return [...this.overlays.entries()]; }
}

const StoreContext = createContext<OverlayStore | null>(null);
// Where a window is drawn: over the screens at the app root, or over a sheet.
const PlaceContext = createContext<'root' | 'sheet'>('root');
// Set by an outlet around each window it draws: that window's key. A sheet inside the window must not take the window's own
// place (the outlet drawing it would then draw nothing and unmount it with the sheet, over and over), so its outlet takes
// only what was opened after that window.
const InsideOverlayContext = createContext<string | null>(null);

/** 'sheet' when drawn inside a sheet's outlet: a floating window then sits at the sheet's own bottom. */
export const useOverlayPlace = () => useContext(PlaceContext);

export function OverlayProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => new OverlayStore());
  return <StoreContext.Provider value={store}>{children}<Outlet store={store} id={null} /></StoreContext.Provider>;
}

/**
 * Shows `node` in the topmost outlet; null or false hides it. Without a
 * provider (tests, a screen on its own) it returns true: draw it in place.
 */
export function useOverlay(key: string, node: ReactNode) {
  const store = useContext(StoreContext);
  useEffect(() => { store?.set(key, node); });
  useEffect(() => () => { store?.set(key, null); }, [store, key]);
  return !store;
}

/** Put inside the modal of every sheet and app-wide window: windows opened while it is on top appear in it. */
export function OverlayOutlet() {
  const store = useContext(StoreContext);
  const owner = useContext(InsideOverlayContext);
  const id = useId();
  useEffect(() => store?.register(id, owner), [store, id, owner]);
  return store ? <Outlet store={store} id={id} /> : null;
}

function Outlet({ store, id }: { store: OverlayStore; id: string | null }) {
  useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  const nodes = store.nodes().filter(([key]) => store.place(key) === id);
  if (!nodes.length) return null;
  return <PlaceContext.Provider value={id === null ? 'root' : 'sheet'}>
    {nodes.map(([key, node]) => <InsideOverlayContext.Provider key={key} value={key}>{node}</InsideOverlayContext.Provider>)}
  </PlaceContext.Provider>;
}
