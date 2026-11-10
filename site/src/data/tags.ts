import type { PlanId } from './pricing';
import type { PaperName } from './papers';

/** Each plan's hang tag: its paper (cherry carries white text) and its resting tilt in degrees. */
export const TAG_STYLE: Record<PlanId, { paper: PaperName; tilt: number }> = {
  free: { paper: 'sky', tilt: -3 },
  start: { paper: 'peony', tilt: 2 },
  plus: { paper: 'cherry', tilt: -1.5 },
};
