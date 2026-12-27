import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useT } from '../constants/i18n';
import { TYPE } from '../constants/theme';
import { formatMorningTime } from '../domain/morningLook';
import { useAppDialog } from './AppDialog';
import { SettingsRow } from './SettingsRows';
import { Choice } from './kit/Choice';
import { Sheet } from './kit/Sheet';
import { usePalette } from './kit/palette';
import { SettingSwitch } from './StylePreferencesFields';
import { Button } from './kit/Button';
import { MorningControl } from './useMorningLook';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const MINUTES = [0, 15, 30, 45];

/** Settings rows: the switch, and once it is on, the time. The phone's question comes only when the switch is turned on. */
export function MorningLookSettings({ morning }: { morning: MorningControl }) {
  const t = useT();
  const Alert = useAppDialog();
  const c = usePalette();
  const { settings, permissionLost } = morning;
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState({ hour: settings.hour, minute: settings.minute });
  const [asking, setAsking] = useState(false);
  const toggle = async (next: boolean) => {
    if (!next) { morning.turnOff(); return; }
    setAsking(true);
    const answer = await morning.turnOn();
    setAsking(false);
    if (answer === 'denied') Alert.alert(t('Уведомления выключены'), t('Разреши уведомления в настройках телефона, и образ дня будет приходить утром.'), [
      { text: t('Отмена'), style: 'cancel' }, { text: t('Открыть настройки'), onPress: () => { void Linking.openSettings().catch(() => {}); } }]);
    else if (answer === 'unavailable') Alert.failed(t('Уведомления недоступны'), t('На этом устройстве не получается включить уведомления.'));
  };
  const on = settings.enabled;
  return <>
    <SettingsRow title={t('Образ дня утром')}
      hint={permissionLost && on ? t('Уведомления выключены в настройках телефона, поэтому пока ничего не придёт.') : t('Напоминание с идеей, что надеть. Погоду оно не знает: её покажем в приложении.')}
      right={<SettingSwitch accessibilityLabel={t('Образ дня утром')} value={on} disabled={asking} onValueChange={next => { void toggle(next); }} />} />
    {on ? <SettingsRow title={t('Время')} value={formatMorningTime(settings)} onPress={() => { setDraft({ hour: settings.hour, minute: settings.minute }); setPicking(true); }} /> : null}
    <Sheet visible={picking} title={t('Время')} onClose={() => setPicking(false)}>
      <Text style={[TYPE.captionMedium, styles.label, { color: c.soft }]}>{t('Часы')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} contentOffset={{ x: Math.max(0, settings.hour - 2) * 58, y: 0 }}>
        {HOURS.map(hour => <Choice key={hour} label={String(hour)} active={draft.hour === hour} onPress={() => setDraft(previous => ({ ...previous, hour }))} />)}
      </ScrollView>
      <Text style={[TYPE.captionMedium, styles.label, { color: c.soft }]}>{t('Минуты')}</Text>
      <View style={styles.row}>
        {[...new Set([...MINUTES, draft.minute])].sort((a, b) => a - b).map(minute => <Choice key={minute} label={String(minute).padStart(2, '0')} active={draft.minute === minute} onPress={() => setDraft(previous => ({ ...previous, minute }))} />)}
      </View>
      <Button label={`${t('Готово')}: ${formatMorningTime(draft)}`} style={styles.done} onPress={() => { morning.setTime(draft.hour, draft.minute); setPicking(false); }} />
    </Sheet>
  </>;
}

const styles = StyleSheet.create({
  label: { marginTop: 10, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8 },
  done: { marginTop: 16 }
});
