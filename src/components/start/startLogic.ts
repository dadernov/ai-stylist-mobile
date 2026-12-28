import { WardrobeItem } from '../../data/mock';
import { asWorn, isBottom, isOnePiece } from '../../domain/outfits';

// The three things the app needs before it can dress a person: their photo, a top and a bottom (a dress is both).
// No React Native here (tests/samples.cjs runs it in node).

export type StartStep = 'photo' | 'top' | 'bottom';
export type StartState = { step: StartStep; done: boolean; item?: WardrobeItem };

export function startSteps(owned: WardrobeItem[], hasPhoto: boolean): StartState[] {
  const items = asWorn(owned);
  const dress = items.find(isOnePiece);
  const top = items.find(item => item.section === 'Верх' && !isOnePiece(item)) || dress;
  const bottom = items.find(isBottom);
  return [
    { step: 'photo', done: hasPhoto },
    { step: 'top', done: Boolean(top), item: top },
    // A dress alone is a whole look: nothing more is asked for.
    { step: 'bottom', done: Boolean(bottom || (dress && top === dress)), item: bottom },
  ];
}

export const nextStart = (steps: StartState[]) => steps.find(one => !one.done)?.step;
