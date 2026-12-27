import { StyleProp, ViewStyle } from 'react-native';
import { useT } from '../../constants/i18n';
import { supportDoor } from '../../domain/supportDoor';
import { Button } from '../kit/Button';

/**
 * «Написать в поддержку» under an error, the same link in every window: the support window opens over it with the error
 * attached (domain/supportDoor: app-wide windows are drawn outside the support provider). Nothing while signed out: the
 * sign-in screen has its own way to write (auth/ForgotPassword).
 */
export function SupportLink({ error, screen, tone, style }: { error: string; screen?: string; tone?: 'dark' | 'light'; style?: StyleProp<ViewStyle> }) {
  const t = useT();
  if (!error || !supportDoor.ready) return null;
  return <Button variant="link" tone={tone} label={t('Написать в поддержку')} onPress={() => supportDoor.open({ screen, error })}
    style={[{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }, style]} />;
}
