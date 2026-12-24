import { useState } from 'react';
import { Switch } from 'react-native';
import { Gender, genderOptions } from '../types/profile';
import { useT } from '../constants/i18n';
import { paletteFor, usePalette } from './kit/palette';
import { ChoiceSheet, SettingsRow } from './SettingsRows';

/** The settings switch: the ink's track when on, a quiet one when off. */
export function SettingSwitch({ value, onValueChange, accessibilityLabel, disabled }: { value: boolean; onValueChange: (on: boolean) => void; accessibilityLabel: string; disabled?: boolean }) {
  const c = usePalette();
  const thumb = value ? c.onPrimary : paletteFor(false).surface;
  return <Switch accessibilityLabel={accessibilityLabel} value={value} disabled={disabled} onValueChange={onValueChange}
    trackColor={{ false: c.high, true: c.primary }} ios_backgroundColor={c.high} thumbColor={thumb} {...{ activeThumbColor: thumb }} />;
}

/**
 * Gender and beauty advice as rows of a settings panel (Profile). Nothing asks them before the app any more: the gender
 * is the first question while the first try-on runs (onboarding/firstLookLogic), the advice stays off until switched on.
 */
export function StylePreferencesFields({ gender, beautyAdvice, onGenderChange, onBeautyChange }: {
  gender?: Gender;
  beautyAdvice: boolean;
  onGenderChange: (gender: Gender) => void;
  onBeautyChange: (enabled: boolean) => void;
}) {
  const t = useT();
  const [genderOpen, setGenderOpen] = useState(false);
  const options = genderOptions.map(option => ({ value: option.value, label: t(option.label) }));
  return <>
    <SettingsRow title={t('Пол')} value={options.find(option => option.value === gender)?.label ?? t('Выбрать')} onPress={() => setGenderOpen(true)} />
    <SettingsRow title={t('Советы по макияжу и укладке')} right={
      <SettingSwitch accessibilityLabel={t('Советы по макияжу и укладке')} value={beautyAdvice} onValueChange={onBeautyChange} />
    } />
    <ChoiceSheet visible={genderOpen} title={t('Пол')} options={options} value={gender}
      onChoose={value => { onGenderChange(value); setGenderOpen(false); }} onClose={() => setGenderOpen(false)} />
  </>;
}
