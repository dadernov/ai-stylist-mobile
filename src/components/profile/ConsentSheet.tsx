import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../constants/i18n';
import { privacyUrl } from '../../constants/ai';
import { saveAiConsent } from '../../services/aiConsent';
import { consentPoints, useAiConsent } from '../AiConsentContext';
import { useAppDialog } from '../AppDialog';
import { AppPressable } from '../AppPressable';
import { StageButton } from '../stage/StageButton';
import { useStageColors } from '../stage/tokens';
import { StudioSheet } from '../studio/StudioSheet';
import { font } from '../studio/studio';

/**
 * Profile's «Согласие на обработку фото ИИ»: the conditions themselves, in four short parts with a title each, whether
 * the consent is given now, and the one action that changes it («Отозвать согласие» after a question, or «Даю согласие»).
 */
export function ConsentSheet({ visible, login, onClose }: { visible: boolean; login: string; onClose: () => void }) {
  const t = useT();
  const c = useStageColors();
  const consent = useAiConsent();
  const dialog = useAppDialog();
  const [given, setGiven] = useState<boolean | null>(null);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    void consent.allowed().then(value => { if (alive) setGiven(value); });
    return () => { alive = false; };
  }, [visible, consent]);

  const revoke = () => dialog.alert(t('Отозвать согласие?'), t('ИИ-анализ вещей и примерка будут снова спрашивать разрешение перед отправкой фото.'), [
    { text: t('Отмена'), style: 'cancel' },
    { text: t('Отозвать'), style: 'destructive', onPress: () => { void consent.revoke().then(() => setGiven(false)); } },
  ]);
  const grant = () => { void saveAiConsent(login, true).then(() => setGiven(true)).catch(() => {}); };

  return (
    <StudioSheet visible={visible} title={t('Согласие на обработку фото ИИ')} onClose={onClose}>
      {given === null ? null : (
        <View style={styles.state}>
          <View style={[styles.dot, given ? { backgroundColor: c.ink } : { borderWidth: 1, borderColor: c.soft }]} />
          <Text style={[font('medium'), styles.stateText, { color: c.ink }]}>{t(given ? 'Согласие дано' : 'Согласие не дано')}</Text>
        </View>
      )}
      {consentPoints(t).map(point => (
        <View key={point.title} style={styles.point}>
          <Text style={[font('semibold'), styles.pointTitle, { color: c.ink }]}>{point.title}</Text>
          <Text style={[font('regular'), styles.pointText, { color: c.soft }]}>{point.text}</Text>
        </View>
      ))}
      <AppPressable accessibilityRole="link" onPress={() => { void Linking.openURL(privacyUrl()).catch(() => {}); }}>
        <Text style={[font('medium'), styles.link, { color: c.ink }]}>{t('Политика конфиденциальности')}</Text>
      </AppPressable>
      {given === null ? null : given
        ? <StageButton variant="secondary" danger label={t('Отозвать согласие')} onPress={revoke} />
        : <StageButton label={t('Даю согласие')} onPress={grant} />}
    </StudioSheet>
  );
}

const styles = StyleSheet.create({
  state: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stateText: { fontSize: 15, lineHeight: 20 },
  point: { gap: 4 },
  pointTitle: { fontSize: 15, lineHeight: 20 },
  pointText: { fontSize: 14, lineHeight: 21 },
  link: { fontSize: 14, lineHeight: 20, paddingVertical: 6, textDecorationLine: 'underline' },
});
