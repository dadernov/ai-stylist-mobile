import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { PaperName } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';
import { PaperBackdrop } from './PaperBackdrop';
import { onPaper, paperOfHex } from './paper';

/**
 * The backdrop behind every screen: the plain page (white, black in the dark theme) until a screen puts something in
 * focus; then the paper of that piece fills the screen, a new paper fading in over the old one (PaperBackdrop).
 */
type Asked = { paper: PaperName | null; legacy: boolean };
type Setter = (owner: object, asked: Asked) => void;
const StudioContext = createContext<Setter>(() => {});

function useAsk(asked: Asked) {
  const set = useContext(StudioContext);
  const owner = useRef({}).current;
  useEffect(() => { set(owner, asked); }, [asked.paper, asked.legacy, set, owner]);
  useEffect(() => () => set(owner, { paper: null, legacy: false }), [set, owner]);
}

/**
 * A screen gives the backdrop the paper of what it has in focus (paperFor(item) / paperForLook(items)), or null for the
 * page. Its text over the paper takes the paper's ink: useGround() or onPaper(paper).
 */
export function useStudioPaper(paper: PaperName | null) {
  useAsk({ paper, legacy: false });
}

/**
 * The «Студия» call, kept for the screens not yet in «Обложка»: the colour is studioTint(item), a paper's hex. Their
 * text follows the theme, so only a paper that takes the theme's text colour is shown (a light paper in the light
 * theme, a dark one in the dark theme); any other leaves the page. focusY no longer matters.
 */
export function useStudioTint(color: string | null, _focusY = 0.44) {
  useAsk({ paper: paperOfHex(color), legacy: true });
}

export function StudioBackdrop({ children }: { children: ReactNode }) {
  const { isDark } = useTheme();
  const [asked, setAsked] = useState<Asked>({ paper: null, legacy: false });
  // The last screen to ask holds the backdrop; when it lets go, the page comes back.
  const holder = useRef<object | null>(null);
  const set = useRef<Setter>((owner, next) => {
    if (next.paper) { holder.current = owner; setAsked(next); return; }
    if (holder.current === owner) { holder.current = null; setAsked({ paper: null, legacy: false }); }
  }).current;
  const paper = asked.paper && asked.legacy && onPaper(asked.paper).isDark !== isDark ? null : asked.paper;
  return (
    <PaperBackdrop paper={paper}>
      <StudioContext.Provider value={set}>{children}</StudioContext.Provider>
    </PaperBackdrop>
  );
}
