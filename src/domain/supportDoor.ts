/**
 * The way to the support window for what stands above its provider (the system dialogs, AppDialog): the signed-in app
 * leaves its opener here and takes it back when it goes.
 */
export type SupportOpener = (context: { screen?: string; error?: string }) => void;
let opener: SupportOpener | null = null;
export const supportDoor = {
  open: (context: Parameters<SupportOpener>[0]) => opener?.(context),
  get ready() { return opener !== null; },
  set(next: SupportOpener) { opener = next; return () => { if (opener === next) opener = null; }; },
};
