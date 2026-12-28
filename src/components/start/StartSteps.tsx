import { useState } from 'react';
import { Image, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Check, ChevronRight } from 'lucide-react-native';
import { WardrobeItem } from '../../data/mock';
import { RADIUS, TYPE } from '../../constants/theme';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { PhotoSource, PhotoSourcePicker } from '../PhotoSourcePicker';
import { usePhotoPicker } from '../usePhotoPicker';
import { Button } from '../kit/Button';
import { usePalette } from '../kit/palette';
import { font } from '../kit/text';
import { Tile } from '../kit/Tile';
import { ReadyMade } from './ReadyMade';
import { useStart } from './StartContext';
import { nextStart, startSteps, StartStep } from './startLogic';

const WORDS: Record<StartStep, { title: string; hint: string; action: string }> = {
  photo: { title: 'Твоё фото', hint: 'В полный рост, с лицом', action: 'Добавить фото' },
  top: { title: 'Верх или платье', hint: 'Футболка, рубашка, свитер', action: 'Добавить верх' },
  bottom: { title: 'Низ', hint: 'Джинсы, брюки или юбка', action: 'Добавить низ' },
};

/**
 * What is still missing before the first look, as three steps that tick themselves off: every row does its own thing at
 * once (the photo's camera or gallery, the wardrobe's «Добавить вещь»), and the one button does the next. Under them the
 * ready-made garments, for whoever has nothing at hand. The same on «Образ дня» and «Примерка» while they are empty.
 */
export function StartSteps({ items, modelUri, side = 20, style }: { items: WardrobeItem[]; modelUri?: string; side?: number; style?: StyleProp<ViewStyle> }) {
  const t = useT();
  const c = usePalette();
  const start = useStart();
  const { pickPhoto, cropModal } = usePhotoPicker();
  const [sourceOpen, setSourceOpen] = useState(false);
  const steps = startSteps(items, Boolean(modelUri));
  const next = nextStart(steps);
  const go = (step: StartStep) => { if (step === 'photo') setSourceOpen(true); else start?.openAdd(); };
  const pick = async (source: PhotoSource) => { const uri = await pickPhoto(source); if (uri) start?.setPhoto(uri); };
  return (
    <View style={style}>
      <View style={[styles.card, { backgroundColor: c.surface }]}>
        {steps.map(({ step, done, item }, at) => {
          const words = WORDS[step];
          const picture = step === 'photo' ? (done ? modelUri : undefined) : item?.imageUri;
          return (
            <AppPressable key={step} haptics="selection" accessibilityRole="button" accessibilityLabel={`${t(words.title)}. ${done ? t('Готово') : t(words.hint)}`} onPress={() => go(step)}
              style={[styles.row, at ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line } : null]}>
              <Tile style={styles.mark}>
                {picture ? <Image source={{ uri: picture }} resizeMode="contain" fadeDuration={0} style={step === 'photo' ? styles.photo : styles.garment} />
                  : done ? <Check size={20} strokeWidth={2.2} color={c.ink} /> : <Text style={[font('semibold'), styles.number, { color: c.ink }]}>{at + 1}</Text>}
              </Tile>
              <View style={styles.words}>
                <Text style={[font('semibold'), styles.title, { color: c.ink }]} numberOfLines={1}>{t(words.title)}</Text>
                <Text style={[font('regular'), styles.hint, { color: c.soft }]} numberOfLines={1}>{done ? item?.name || t('Готово') : t(words.hint)}</Text>
              </View>
              {done ? <Check size={20} strokeWidth={2.2} color={c.ink} /> : <ChevronRight size={18} strokeWidth={1.75} color={c.faint} />}
            </AppPressable>
          );
        })}
      </View>
      <Button label={t(next ? WORDS[next].action : 'Добавить вещь')} onPress={() => go(next || 'top')} style={styles.button} />
      <ReadyMade side={side} style={styles.ready} />
      <PhotoSourcePicker visible={sourceOpen} onClose={() => setSourceOpen(false)} onSelect={source => { void pick(source); }} />
      {cropModal}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.card, borderCurve: 'continuous', paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingVertical: 10 },
  mark: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 44, height: 48 },
  garment: { width: 36, height: 40 },
  number: { fontSize: 17, lineHeight: 22 },
  words: { flex: 1, minWidth: 0 },
  title: { ...TYPE.control },
  hint: { fontSize: 14, lineHeight: 19, marginTop: 1 },
  button: { marginTop: 14 },
  ready: { marginTop: 28 },
});
