import { useState } from 'react';
import { Switch } from 'react-native';
import { Gender, genderOptions } from '../types/profile';
import { useTheme } from '../constants/ThemeContext';
import { useT } from '../constants/i18n';
import { INK, INK_ON_DARK } from './studio/studio';
import { ChoiceSheet, SettingsRow } from './SettingsRows';

/** The settings switch: black track when on; on dark ground the track turns light so it stays visible. */
export function SettingSwitch({ value, onValueChange, accessibilityLabel }: { value: boolean; onValueChange: (on: boolean) => void; accessibilityLabel: string }) {
  const { isDark } = useTheme();
  return <Switch accessibilityLabel={accessibilityLabel} value={value} onValueChange={onValueChange}
    trackColor={{ false: isDark ? '#3A3D42' : '#D7D9DC', true: isDark ? INK_ON_DARK : INK }}
    thumbColor={value && isDark ? INK : '#FFFFFF'} {...{ activeThumbColor: value && isDark ? INK : '#FFFFFF' }} />;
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
