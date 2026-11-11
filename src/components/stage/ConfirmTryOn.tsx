import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../../constants/i18n';
import { font, SHEET_CLOSE_MS } from '../studio/studio';
import { StageButton } from './StageButton';
import { StageSheet } from './StageSheet';
import { useStageColors } from './tokens';

type Ask = { names: string[]; run: () => void; first: boolean };

/**
 * A new try-on is never started by one small icon: «Примерить снова» from an icon asks first. `ask(names, run)` opens a
 * small stage sheet with what will be tried on again, «Примерить снова» and «Отмена» (`first`: a look never tried on,
 * «Примерить» instead); the try-on starts only from its
 * button, once the sheet has slid away (iOS drops a window opened while another goes). Draw `sheet` on the screen
 * (never inside another sheet).
 */
export function useConfirmTryOn() {
  const t = useT();
  const c = useStageColors();
  const [asked, setAsked] = useState<Ask | null>(null);
  const [open, setOpen] = useState(false);
  const ask = (names: string[], run: () => void, first = false) => { setAsked({ names, run, first }); setOpen(true); };
  const close = () => setOpen(false);
  const confirm = () => {
    const chosen = asked;
    setOpen(false);
    if (chosen) setTimeout(chosen.run, SHEET_CLOSE_MS);
  };
  const sheet = (
    <StageSheet visible={open} title={t(asked?.first ? 'Примерить этот образ?' : 'Примерить снова?')} onClose={close}>
      <View style={styles.list}>
        {(asked?.names || []).map((name, at) => (
          <View key={`${at}:${name}`} style={[styles.row, { borderBottomColor: c.line }]}>
            <Text style={[font('medium'), styles.name, { color: c.ink }]} numberOfLines={2}>{name}</Text>
          </View>
        ))}
      </View>
      <Text style={[font('regular'), styles.note, { color: c.soft }]}>{t('Новая примерка на твоём фото')}</Text>
      <StageButton label={t(asked?.first ? 'Примерить' : 'Примерить снова')} onPress={confirm} />
      <StageButton variant="secondary" label={t('Отмена')} onPress={close} />
    </StageSheet>
  );
  return { ask, sheet };
}

const styles = StyleSheet.create({
  list: { marginTop: -4 },
  row: { minHeight: 52, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  name: { fontSize: 16, lineHeight: 21, flexShrink: 1 },
  note: { fontSize: 15, lineHeight: 21 }
});
