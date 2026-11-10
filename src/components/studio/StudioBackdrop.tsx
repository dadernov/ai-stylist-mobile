import { ReactNode } from 'react';
import { PaperName } from '../../constants/theme';
import { StageBackdrop } from '../stage/StageBackdrop';
import { GroundProvider } from './PaperBackdrop';

/**
 * The backdrop behind every screen: the stage in the current light (StageBackdrop). Screens choose their light with
 * useStageScene; a coloured paper is no longer shown.
 */
export function StudioBackdrop({ children }: { children: ReactNode }) {
  return (
    <StageBackdrop>
      <GroundProvider paper={null}>{children}</GroundProvider>
    </StageBackdrop>
  );
}

/** Legacy «Обложка» call: the stage has no coloured paper behind a screen, so this does nothing. */
export function useStudioPaper(_paper: PaperName | null) {}

/** Legacy «Студия» call: does nothing. */
export function useStudioTint(_color: string | null, _focusY = 0.44) {}
