import { OnSupport, SupportContext, useSupport as useAppSupport } from '../beta/Support';

export type { OnSupport, SupportContext };

/**
 * «Написать в поддержку» on the try-on's error screens: `onSupport({ screen, error })` opens the beta's support window
 * prefilled with where the person was and the error they saw. A screen's own `onSupport` prop wins; otherwise the app's
 * (beta/Support's provider around the signed-in app).
 */
export function useSupport(own?: OnSupport): OnSupport {
  const fromApp = useAppSupport();
  return own || fromApp;
}
