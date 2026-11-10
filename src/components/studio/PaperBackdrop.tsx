import { createContext, ReactNode, useContext, useMemo } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { PAPERS, PaperName } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';
import { StageBackdrop } from '../stage/StageBackdrop';
import { stageColors } from '../stage/tokens';
import { onPaper } from './paper';

/**
 * «Обложка» shims. There are no coloured papers on the stage: a «paper» is a neutral studio print (PAPERS) and a
 * full-screen paper is the stage itself (StageBackdrop). Kept so the screens not yet rebuilt compile and stay legible.
 */

/** What a component stands on: a print, or the stage's ground (null). Sheets, dialogs and slips set it back to the ground. */
const GroundContext = createContext<PaperName | null>(null);

/** Marks what its children stand on: a sheet or slip passes null. */
export function GroundProvider({ paper, children }: { paper: PaperName | null; children: ReactNode }) {
  return <GroundContext.Provider value={paper}>{children}</GroundContext.Provider>;
}

/** The text colours for what a component stands on: ink on a print, the theme's text on the stage. */
export function useGround(): { paper: PaperName | null; ink: string; soft: string; isDark: boolean } {
  const paper = useContext(GroundContext);
  const { isDark } = useTheme();
  return useMemo(() => {
    if (paper) return { paper, ...onPaper(paper) };
    const c = stageColors(isDark);
    return { paper: null, ink: c.ink, soft: c.soft, isDark };
  }, [paper, isDark]);
}

/** A print's flat neutral ground; null is the stage's ground for the current light. */
export function PaperSurface({ paper, style }: { paper: PaperName | null; style?: StyleProp<ViewStyle> }) {
  const { isDark } = useTheme();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: paper ? PAPERS[paper].hex : stageColors(isDark).ground }, style]} />;
}

/** The old full-bleed paper: now the stage in the current light, its children on the stage's ground. */
export function PaperBackdrop({ style, children }: { paper?: PaperName | null; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return (
    <StageBackdrop style={style}>
      <GroundProvider paper={null}>{children}</GroundProvider>
    </StageBackdrop>
  );
}

/** Kept for callers: there is no paper fade any more. */
export const PAPER_FADE_MS = 0;
