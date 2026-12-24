import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** Animated runs transform and opacity on the native side; the web has no native driver. */
export const NATIVE = Platform.OS !== 'web';

/** How long a closing sheet stays on screen: iOS drops a window opened before it has gone. */
export const SHEET_CLOSE_MS = 450;

// One shared reduce-motion subscription for the whole app (AppPressable alone mounts hundreds of callers).
let reducedMotion = false;
const motionListeners = new Set<() => void>();
let motionSubscribed = false;
const setReducedMotion = (value: boolean) => {
  if (value === reducedMotion) return;
  reducedMotion = value;
  motionListeners.forEach(listener => listener());
};
function subscribeReducedMotion(listener: () => void) {
  motionListeners.add(listener);
  if (!motionSubscribed) {
    motionSubscribed = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then(setReducedMotion).catch(() => {});
    AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReducedMotion);
  }
  return () => { motionListeners.delete(listener); };
}
const getReducedMotion = () => reducedMotion;

/** Whether the person asked the system to cut motion down: floating and automatic effects stay still then. */
export function useReducedMotion() {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotion, getReducedMotion);
}
