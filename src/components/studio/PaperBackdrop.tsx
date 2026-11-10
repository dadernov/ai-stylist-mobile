import { createContext, ReactNode, useContext, useMemo } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { PAPERS, PaperName } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';
import { RoomBackdrop } from '../room/RoomBackdrop';
import { roomColors } from '../room/tokens';
import { onPaper } from './paper';

/**
 * «Обложка» shims. There are no coloured papers in the room: a «paper» is a neutral print (ivory or linen, PAPERS) and a
 * full-screen paper is the room's wall (RoomBackdrop). Kept so the screens not yet rebuilt compile and stay legible.
 */

/** What a component stands on: a print, or the room's ground (null). Sheets, dialogs and slips set it back to the ground. */
const GroundContext = createContext<PaperName | null>(null);

/** Marks what its children stand on: a sheet or slip passes null. */
export function GroundProvider({ paper, children }: { paper: PaperName | null; children: ReactNode }) {
  return <GroundContext.Provider value={paper}>{children}</GroundContext.Provider>;
}

/** The text colours for what a component stands on: espresso on a print, the theme's ink on the room's ground. */
export function useGround(): { paper: PaperName | null; ink: string; soft: string; isDark: boolean } {
  const paper = useContext(GroundContext);
  const { isDark } = useTheme();
  return useMemo(() => {
    if (paper) return { paper, ...onPaper(paper) };
    const c = roomColors(isDark);
    return { paper: null, ink: c.ink, soft: c.soft, isDark };
  }, [paper, isDark]);
}

/** A print's flat neutral ground (ivory or linen); null is the room's plain ground for the light that is on. */
export function PaperSurface({ paper, style }: { paper: PaperName | null; style?: StyleProp<ViewStyle> }) {
  const { isDark } = useTheme();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: paper ? PAPERS[paper].hex : roomColors(isDark).ground }, style]} />;
}

/** The old full-bleed paper: now the room's wall in the current light, its children on the room's ground. */
export function PaperBackdrop({ style, children }: { paper?: PaperName | null; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return (
    <RoomBackdrop style={style}>
      <GroundProvider paper={null}>{children}</GroundProvider>
    </RoomBackdrop>
  );
}

/** Kept for callers: there is no paper fade any more. */
export const PAPER_FADE_MS = 0;
