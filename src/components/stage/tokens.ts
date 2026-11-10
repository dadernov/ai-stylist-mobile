import { useMemo } from 'react';
import { STAGE } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';

export type StageColors = {
  /** true in the show (the dark theme), false in the studio (the light theme). */
  show: boolean;
  /** The ground: black in the show, the cyclorama in the studio. */
  ground: string;
  /** Sheets and slips: graphite in the show, white in the studio. */
  surface: string;
  /** A surface raised off the ground (a frame's back, a field). */
  raised: string;
  /** Text and the giant numbers. */
  ink: string;
  /** Secondary text (AA on the ground). */
  soft: string;
  /** Quiet marks: idle tabs, scale ticks, placeholders. */
  faint: string;
  /** Hairlines between rows. */
  line: string;
  /** The outline of a secondary button or an icon ring: stronger than a hairline. */
  edge: string;
  /** The tally red: light only (a dot, a mark, a 1 px frame, a 3 px stripe). */
  tally: string;
  /** The primary button: off-white with black text in the show, black with off-white text in the studio. */
  primaryFill: string;
  primaryInk: string;
  /** The dim behind a sheet. */
  dim: string;
  /** How much a neighbour at the edge of the light is dimmed (its opacity). */
  neighbour: number;
};

/** The stage's colours for one light: use these instead of literal hex in new code. */
export function stageColors(show: boolean): StageColors {
  return show ? {
    show, ground: STAGE.black, surface: STAGE.graphite, raised: STAGE.raised, ink: STAGE.text, soft: STAGE.textSoft,
    faint: STAGE.textFaint, line: 'rgba(242,240,235,0.14)', edge: 'rgba(242,240,235,0.32)', tally: STAGE.tally,
    primaryFill: STAGE.text, primaryInk: STAGE.black, dim: 'rgba(0,0,0,0.66)', neighbour: 0.3
  } : {
    show, ground: STAGE.cyclorama, surface: STAGE.white, raised: '#E8E7E3', ink: STAGE.ink, soft: STAGE.inkSoft,
    faint: STAGE.inkFaint, line: 'rgba(12,12,13,0.12)', edge: 'rgba(12,12,13,0.34)', tally: STAGE.tally,
    primaryFill: STAGE.ink, primaryInk: STAGE.cyclorama, dim: 'rgba(12,12,13,0.42)', neighbour: 0.45
  };
}

/** The stage's colours for the current theme (dark = the show). */
export function useStageColors(): StageColors {
  const { isDark } = useTheme();
  return useMemo(() => stageColors(isDark), [isDark]);
}
