import { StyleProp, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { PaperName } from '../../constants/theme';
import { StageButton } from '../stage/StageButton';
import { stageColors } from '../stage/tokens';
import { glassEdge, glassFill } from '../studio/studio';

export type PillVariant = 'primary' | 'secondary' | 'glass';

/**
 * The colours of a button on the stage. Primary: off-white with black text in the show, black with off-white text in the
 * studio. Secondary: a 1 px hairline outline (`solid` fills it with the sheet's surface so it reads over a photo).
 * Glass: a translucent surface, over photos only. `paper` is ignored: there are no coloured papers any more.
 */
export function pillColors(variant: PillVariant, isDark: boolean, _paper?: PaperName | null, solid = false): { fill: string; edge: string | null; ink: string } {
  const c = stageColors(isDark);
  if (variant === 'glass') return { fill: glassFill(isDark), edge: glassEdge(isDark), ink: c.ink };
  if (variant === 'primary') return { fill: c.primaryFill, edge: null, ink: c.primaryInk };
  return { fill: solid ? c.surface : 'transparent', edge: c.edge, ink: c.ink };
}

/** The outline width of a secondary button. */
export const PILL_EDGE = 1;

type PillButtonProps = {
  label: string;
  icon?: LucideIcon;
  /** primary (the one main action), secondary (outline), glass (only over photos: an outline here). */
  variant?: PillVariant;
  /** Legacy: the paper it stood on. Ignored. */
  paper?: PaperName | null;
  onPress?: () => void;
  disabled?: boolean;
  /** Work under way: a spinner in the icon's place, presses ignored, announced as busy. */
  busy?: boolean;
  size?: 'md' | 'sm';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/** The old button API, drawn as the stage's squared StageButton. New code uses StageButton. */
export function PillButton({ label, icon, variant = 'primary', onPress, disabled, busy, size = 'md', style, accessibilityLabel, accessibilityHint }: PillButtonProps) {
  return <StageButton label={label} icon={icon} variant={variant === 'primary' ? 'primary' : 'secondary'} onPress={onPress} disabled={disabled} busy={busy}
    size={size} style={style} accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint} />;
}
