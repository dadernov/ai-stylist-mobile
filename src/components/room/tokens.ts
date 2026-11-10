import { useMemo } from 'react';
import { ROOM } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';

export type RoomColors = {
  /** true in the evening (the dark theme). */
  evening: boolean;
  /** Text: espresso by day, ivory in the evening. */
  ink: string;
  /** Secondary text (AA on the room's ground). */
  soft: string;
  /** Placeholders, idle icons. */
  faint: string;
  /** The plain ground of the room: plaster by day, the wall in the evening. */
  ground: string;
  /** A surface that stands out from the ground: ivory by day, raised wall in the evening. */
  raised: string;
  /** Hairlines between rows, outline of secondary buttons. */
  line: string;
  /** The secondary button's outline: stronger than a hairline. */
  edge: string;
  brass: string;
  velvet: string;
  /** The primary button: velvet with ivory text by day, ivory with espresso text in the evening. */
  primaryFill: string;
  primaryInk: string;
  /** The dim behind a sheet. */
  dim: string;
};

/** The room's colours for the light that is on: use these instead of literal hex in new code. */
export function roomColors(evening: boolean): RoomColors {
  return evening ? {
    evening, ink: ROOM.ivory, soft: ROOM.ivorySoft, faint: 'rgba(243,236,224,0.42)', ground: ROOM.wall, raised: ROOM.raised,
    line: 'rgba(243,236,224,0.14)', edge: 'rgba(243,236,224,0.42)', brass: ROOM.brass, velvet: ROOM.velvet,
    primaryFill: ROOM.ivory, primaryInk: ROOM.espresso, dim: 'rgba(8,6,5,0.62)'
  } : {
    evening, ink: ROOM.espresso, soft: ROOM.espressoSoft, faint: 'rgba(30,25,21,0.40)', ground: ROOM.plaster, raised: ROOM.ivory,
    line: 'rgba(30,25,21,0.14)', edge: 'rgba(30,25,21,0.36)', brass: ROOM.brass, velvet: ROOM.velvet,
    primaryFill: ROOM.velvet, primaryInk: ROOM.ivory, dim: 'rgba(30,25,21,0.38)'
  };
}

/** The room's colours for the current theme. */
export function useRoomColors(): RoomColors {
  const { isDark } = useTheme();
  return useMemo(() => roomColors(isDark), [isDark]);
}
