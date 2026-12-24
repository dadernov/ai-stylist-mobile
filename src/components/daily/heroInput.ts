import { WardrobeItem } from '../../data/mock';
import { GeneratedLook } from '../../types/looks';

/**
 * What the ideas know of the look of the day, handed to the home's hero (DailyHero), which draws it and owns its try-on.
 *
 * `state`: 'empty' (no clothes yet), 'cantDress' (no top and bottom, nor a dress), 'waiting' (the day's choice or the
 * weather still being read), 'ready' (the look: `selection`, `title`, `line`, `save`), 'miss' (nothing fits well enough
 * today: `fix`, and `fixAdds` when it is a piece to add), 'exhausted' (every look of the day put aside: `onRestore`).
 */
export type DailyHeroInput = {
  state: 'empty' | 'cantDress' | 'waiting' | 'ready' | 'miss' | 'exhausted';
  selection: WardrobeItem[] | null;
  title: string;
  /** One plain line: why the look works (the stylist's or the rules' first tip), or that the weather is not known. */
  line: string;
  /** The look as it is saved to «Образы» (the heart). */
  save: GeneratedLook | null;
  /** «+2°, пасмурно» (empty while unknown), and the ways to the weather sheet or to turn the weather on. */
  weatherLine: string;
  weatherLoading: boolean;
  onWeather: () => void;
  onEnableWeather: () => void;
  /** The room the «Поддержка» tag takes at the right of the title row. */
  helpRoom: number;
  /** The height the home has on screen (above the tab bar), and the safe area over it. */
  viewport: number;
  topInset: number;
  fix: string;
  fixAdds: boolean;
  /** The look's card (its sheet: the pieces, the advice, «Не предлагать»). */
  onOpen: () => void;
  /** «Примерить»: the try-on, in place (GenerationDock prepare with `inline`). */
  onTryOn: () => void;
  /** The heart kept the look: a like for the ideas. */
  onSaved: () => void;
  onRestore: () => void;
  onWardrobe: () => void;
  onTuning: () => void;
};
