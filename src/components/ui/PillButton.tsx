import { StyleProp, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { PaperName } from '../../constants/theme';
import { RoomButton } from '../room/RoomButton';
import { roomColors } from '../room/tokens';
import { glassEdge, glassFill } from '../studio/studio';

export type PillVariant = 'primary' | 'secondary' | 'glass';

/**
 * The colours of a button in the room. Primary: velvet with ivory text by day, ivory with espresso text in the evening.
 * Secondary: a 1 px outline in the ink, transparent (`solid` fills it with the raised surface so it reads over a photo).
 * Glass: a translucent plaster, over photos only. `paper` is ignored: there are no coloured papers any more.
 */
export function pillColors(variant: PillVariant, isDark: boolean, _paper?: PaperName | null, solid = false): { fill: string; edge: string | null; ink: string } {
  const c = roomColors(isDark);
  if (variant === 'glass') return { fill: glassFill(isDark), edge: glassEdge(isDark), ink: c.ink };
  if (variant === 'primary') return { fill: c.primaryFill, edge: null, ink: c.primaryInk };
  return { fill: solid ? c.raised : 'transparent', edge: c.edge, ink: c.ink };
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

/** The old button API, drawn as the room's squared RoomButton. New code uses RoomButton. */
export function PillButton({ label, icon, variant = 'primary', onPress, disabled, busy, size = 'md', style, accessibilityLabel, accessibilityHint }: PillButtonProps) {
  return <RoomButton label={label} icon={icon} variant={variant === 'primary' ? 'primary' : 'secondary'} onPress={onPress} disabled={disabled} busy={busy}
    size={size} style={style} accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint} />;
}
