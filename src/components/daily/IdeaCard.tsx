import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { useT } from '../../constants/i18n';
import { GeneratedLook } from '../../types/looks';
import { AppPressable } from '../AppPressable';
import { LookActionRow } from '../LookVote';
import { Board } from '../board/Board';
import { Button } from '../kit/Button';
import { usePalette } from '../kit/palette';
import { TYPE } from '../../constants/theme';
import { display, font } from '../kit/text';

/** The board's height on a phone of this width: nearly square, never taller than a usual phone's half. */
export const ideaBoardHeight = (width: number) => Math.round(Math.min(width * 0.94, 440));
/** Under the board: the gap, then the name on two lines and the line on one, or the name on one and the line on two, the buttons, the gap to the next card. */
const TEXT = 14 + 56 + 4 + 22;
const ACTIONS = 14 + 52;
const GAP = 40;
/** A card's whole height: fixed, so the feed lays out without measuring (FlatList getItemLayout). */
export const ideaCardHeight = (width: number) => ideaBoardHeight(width) + TEXT + ACTIONS + GAP;
/** The stylist still choosing, and the place after the last idea. */
export const SEARCH_ROW = 120;
export const END_ROW = 200;

type Props = {
  width: number;
  selection: WardrobeItem[];
  title: string;
  /** Why it works (the stylist's words, or the rules' first tip). */
  why: string;
  /** The occasion the ideas are for, or «Вокруг: …» when they are built around one piece. */
  occasion: string;
  number: number;
  count: number;
  named?: string | null;
  save: GeneratedLook;
  /** The card (its sheet): with a piece tapped on the board, ready to swap it. */
  onOpen: (item?: WardrobeItem) => void;
  onTryOn: () => void;
  onSaved: () => void;
  /** «Следующий»: the next idea comes up (it hides nothing). */
  onNext?: () => void;
};

/**
 * One idea of the home's feed, the whole width (B «Живая лента»): its board of equal tiles; its name with
 * «2 из 4» at the right, why it works in one calm line; «Примерить», the heart, «Следующий». The board's
 * pieces and the name open the card, where a piece can be swapped and the look put aside («Не предлагать»).
 */
export const IdeaCard = memo(function IdeaCard({ width, selection, title, why, occasion, number, count, named, save, onOpen, onTryOn, onSaved, onNext }: Props) {
  const t = useT();
  const c = usePalette();
  const board = ideaBoardHeight(width);
  const narrow = width < 360;
  // The occasion is chosen right above the feed: said here only when there is nothing better to say.
  const line = why || occasion;
  // A long name takes two lines and the line one (about half the size a letter at 22 pt); the block's height stays.
  const twoLines = title.length * 11.6 > width - 40 - (count > 1 ? 56 : 0);
  return (
    <View style={{ height: ideaCardHeight(width) }}>
      <View style={[styles.board, { height: board }]}>
        <Board items={selection} width={width - 40} height={board} named={named} onPiece={item => onOpen(item)} />
      </View>
      <AppPressable accessibilityRole="button" feedback={false} accessibilityLabel={`${title}. ${line}`} accessibilityHint={t('Почему сочетается')}
        onPress={() => onOpen()} style={styles.text}>
        <View style={styles.nameRow}>
          <Text style={[TYPE.title, display(title), styles.name, { color: c.ink }]} numberOfLines={twoLines ? 2 : 1}>{title}</Text>
          {count > 1 ? <Text style={[font('regular'), styles.count, { color: c.soft }]}>{t('{n} из {count}', { n: number, count })}</Text> : null}
        </View>
        <Text style={[font('regular'), styles.line, { color: c.soft }]} numberOfLines={twoLines ? 1 : 2}>{line}</Text>
      </AppPressable>
      <View style={styles.actions}>
        <LookActionRow look={save} onAdded={onSaved} skipLabel={onNext ? t(narrow ? 'Дальше' : 'Следующий') : undefined} skipHint={t('Показать следующий образ')} onSkip={onNext}>
          <Button label={t('Примерить')} onPress={onTryOn} compact={narrow} />
        </LookActionRow>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  board: { paddingHorizontal: 20 },
  text: { height: TEXT, paddingTop: 14, paddingHorizontal: 20 },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  name: { flex: 1, minWidth: 0 },
  count: { fontSize: 13, lineHeight: 18, marginTop: 6, flexShrink: 0 },
  line: { marginTop: 4, fontSize: 15, lineHeight: 21 },
  actions: { height: ACTIONS, paddingTop: 14, paddingHorizontal: 20 },
});
