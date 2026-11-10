import { ReactNode, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useT } from '../../constants/i18n';
import { AppPressable } from '../AppPressable';
import { ShowNote } from '../stage/ShowNote';
import { StageButton } from '../stage/StageButton';
import { useStageScene } from '../stage/StageBackdrop';
import { useStageColors } from '../stage/tokens';
import { fitLines, font, mono } from '../studio/studio';
import { filmGeometry, framesKey, stageHeight } from './contact';
import { useLanguage } from '../../constants/i18n';
import { FilmRoll, RollFrame, UnexposedStrip } from './FilmRoll';
import { FrameStage, StagePicture } from './FrameStage';

/** The two rolls of «Образы». */
export type Roll = 'favorites' | 'history';

/** What the chosen frame shows and says. */
export type ChosenFrame = {
  picture: StagePicture;
  number: number;
  /** The mono note under the picture: «Кадр 15 · Выход 05 · 3 ноября». */
  note: string;
  /** Light the note's tally dot (a try-on under way). */
  live?: boolean;
  name: string;
  onPicture?: () => void;
  pictureHint?: string;
};

type Props = {
  roll: Roll;
  onRoll: (roll: Roll) => void;
  frames: RollFrame[];
  selected: string | null;
  onSelect: (key: string) => void;
  chosen: ChosenFrame | null;
  /** The chosen frame's tools: a row of squared buttons. */
  tools?: ReactNode;
  /** Beside the frame's note, at the right: a quiet toggle (before / after). */
  noteAside?: ReactNode;
  /** Said under the tools: a save's note, an error in words with the red dot. */
  message?: ReactNode;
  /** The film's own filter, a quiet mono line over it. */
  filter?: ReactNode;
  /** An empty roll: an unexposed strip, one line, one action. */
  empty?: { title: string; hint?: string; actionLabel?: string; onAction?: () => void; waiting?: boolean } | null;
  /** Something said over the whole roll (the journal could not be read): words with the red dot. */
  alert?: string | null;
};

/**
 * «Образы» as a contact sheet: a mono note and the two rolls at the top; the chosen frame enlarged on the stage with its
 * number, its note, its name and its tools; under it the film, strips of frames scrolling as one list. The stage keeps
 * its height (the film scrolls under it); it is sized so the film always shows more than a strip.
 */
export function ContactSheet({ roll, onRoll, frames, selected, onSelect, chosen, tools, noteAside, message, filter, empty, alert }: Props) {
  const t = useT();
  const { lang } = useLanguage();
  const c = useStageColors();
  const { width } = useWindowDimensions();
  useStageScene({ light: 'none', floor: 0.72 });
  const [box, setBox] = useState({ width: 0, height: 0 });
  const narrow = width < 360;
  const film = filmGeometry(width);
  const chrome = 30 + 22 + (narrow ? 50 : 54) + 52 + (message ? 22 : 0) + (filter ? 34 : 6) + 20;
  const stage = box.height ? stageHeight(box.height, film.rowHeight, chrome) : 0;
  const count = frames.length;
  return (
    <View style={styles.screen} onLayout={event => { const { width: w, height: h } = event.nativeEvent.layout; setBox(current => current.width === w && current.height === h ? current : { width: w, height: h }); }}>
      {/* The note and the two rolls: two mono words, the one on with the red dot. */}
      <View style={styles.top}>
        <ShowNote tone="ink" style={styles.count}>{t(framesKey(count, lang), { count })}</ShowNote>
        <View accessibilityRole="tablist" style={styles.rolls}>
          {(['favorites', 'history'] as Roll[]).map(value => {
            const on = roll === value;
            return (
              <AppPressable key={value} haptics="selection" accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t(value === 'favorites' ? 'Избранное' : 'Все примерки')}
                hitSlop={{ top: 12, bottom: 12, left: 6, right: 6 }} onPress={() => onRoll(value)} style={styles.rollWord}>
                {on ? <View style={[styles.dot, { backgroundColor: c.tally, shadowColor: c.tally }]} /> : null}
                <Text style={[mono(500), styles.rollText, { color: on ? c.ink : c.soft }]} numberOfLines={1}>{t(value === 'favorites' ? 'Избранное' : 'Все примерки')}</Text>
              </AppPressable>
            );
          })}
        </View>
      </View>
      {alert ? <View style={styles.alert}><View style={[styles.alertDot, { backgroundColor: c.tally }]} /><Text accessibilityRole="alert" style={[font('regular'), styles.alertText, { color: c.ink }]}>{alert}</Text></View> : null}

      {!count || !chosen ? (
        // An empty roll: film not yet exposed, one line, one action.
        <View style={styles.empty}>
          {filter ? <View style={styles.filter}>{filter}</View> : null}
          <View style={styles.unexposed}><UnexposedStrip /></View>
          {empty ? <View style={styles.emptyText}>
            {empty.waiting ? <ShowNote tone="soft">{empty.title}</ShowNote>
              : <Text accessibilityRole="header" style={[font('semibold'), styles.emptyTitle, { color: c.ink }]}>{empty.title}</Text>}
            {empty.hint ? <Text style={[font('regular'), styles.emptyHint, { color: c.soft }]}>{empty.hint}</Text> : null}
            {empty.actionLabel && empty.onAction ? <StageButton label={empty.actionLabel} onPress={empty.onAction} style={styles.emptyAction} /> : null}
          </View> : null}
        </View>
      ) : <>
        {/* The chosen frame, enlarged. */}
        <View style={[styles.stage, { height: stage }]}>
          {stage && box.width ? <FrameStage picture={chosen.picture} number={chosen.number} total={count} width={box.width} height={stage}
            onPress={chosen.onPicture} accessibilityHint={chosen.pictureHint} /> : null}
        </View>
        <View style={styles.noteRow}>
          <ShowNote tally={chosen.live ?? true} tone="ink" style={styles.note} numberOfLines={1}>{chosen.note}</ShowNote>
          {noteAside}
        </View>
        <Text style={[font('semibold'), styles.name, narrow && styles.nameNarrow, { color: c.ink }]} {...fitLines(chosen.name, 2, 0.8)}>{chosen.name}</Text>
        {tools ? <View style={[styles.tools, narrow && styles.toolsNarrow]}>{tools}</View> : null}
        {message ? <View style={styles.message}>{message}</View> : null}
        {filter ? <View style={styles.filter}>{filter}</View> : <View style={{ height: 6 }} />}
        <FilmRoll frames={frames} selected={selected} onSelect={onSelect} stock="TRYLOOK 400" />
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, rowGap: 2, minHeight: 30 },
  count: { flexShrink: 1 },
  rolls: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  rollWord: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30 },
  dot: { width: 5, height: 5, borderRadius: 2.5, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  rollText: { fontSize: 10, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase' },
  alert: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 4 },
  alertDot: { width: 6, height: 6, borderRadius: 3, marginTop: 6 },
  alertText: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  stage: { marginTop: 8 },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 8, minHeight: 22 },
  note: { flexShrink: 1 },
  name: { fontSize: 20, lineHeight: 25, letterSpacing: -0.3, marginTop: 3 },
  nameNarrow: { fontSize: 18, lineHeight: 23 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  toolsNarrow: { gap: 6 },
  message: { marginTop: 6 },
  filter: { minHeight: 30, justifyContent: 'center', marginTop: 4 },
  empty: { flex: 1, justifyContent: 'center' },
  unexposed: { marginHorizontal: -16, alignItems: 'center' },
  emptyText: { marginTop: 22, gap: 8 },
  emptyTitle: { fontSize: 21, lineHeight: 26, letterSpacing: -0.2 },
  emptyHint: { fontSize: 15, lineHeight: 22 },
  emptyAction: { marginTop: 12 }
});
