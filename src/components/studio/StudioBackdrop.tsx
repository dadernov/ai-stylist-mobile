import { ReactNode } from 'react';
import { PaperName } from '../../constants/theme';
import { RoomBackdrop } from '../room/RoomBackdrop';
import { GroundProvider } from './PaperBackdrop';

/**
 * The backdrop behind every screen: the room's wall in the current light (RoomBackdrop). Screens ask it for linen or
 * another floor with useRoomScene; a coloured paper is no longer shown.
 */
export function StudioBackdrop({ children }: { children: ReactNode }) {
  return (
    <RoomBackdrop>
      <GroundProvider paper={null}>{children}</GroundProvider>
    </RoomBackdrop>
  );
}

/** Legacy «Обложка» call: the room has no coloured paper behind a screen, so this does nothing. */
export function useStudioPaper(_paper: PaperName | null) {}

/** Legacy «Студия» call: does nothing. */
export function useStudioTint(_color: string | null, _focusY = 0.44) {}
