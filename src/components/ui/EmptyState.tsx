import { LucideIcon } from 'lucide-react-native';
import { PaperName } from '../../constants/theme';
import { RoomEmpty } from '../room/RoomEmpty';

type EmptyStateProps = {
  /** A quiet line icon of what will live here. */
  icon?: LucideIcon;
  title: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Legacy: the paper of the old little cover. Ignored. */
  paper?: PaperName;
};

/** An empty place, drawn as the room's RoomEmpty with its line icon. Strings arrive through t(). */
export function EmptyState({ icon, title, hint, actionLabel, onAction }: EmptyStateProps) {
  return <RoomEmpty object={icon ? 'icon' : 'none'} icon={icon} title={title} hint={hint} actionLabel={actionLabel} onAction={onAction} />;
}
