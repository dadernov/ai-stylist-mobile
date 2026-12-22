import { ComponentProps, useCallback } from 'react';
import { WardrobeItem } from '../data/mock';
import { DailyHero } from '../components/daily/DailyHero';
import { DailyHeroInput } from '../components/daily/heroInput';
import { RecommendationsScreen } from './RecommendationsScreen';

type Props = Omit<ComponentProps<typeof RecommendationsScreen>, 'renderHero' | 'login'> & {
  login: string;
  /** The person's photo the try-on dresses (the hero's try-on runs on it). */
  modelUri?: string;
  items: WardrobeItem[];
};

/**
 * The home tab «Образ дня», the first tab and the one the app opens on: the look of the day on top (DailyHero: the
 * person in it when a try-on of it exists, else its board with «Примерить» that turns into the photo in place; the beta
 * puts it on by itself), and under it the day's ideas as a feed, one look a card (RecommendationsScreen: the occasions,
 * the weather sheet, swaps, «Следующий», «Не предлагать», hidden and restored looks, the hearts, «С чем носить»).
 */
export function DailyLookScreen({ login, modelUri, items, ...rest }: Props) {
  const renderHero = useCallback((input: DailyHeroInput) => <DailyHero input={input} login={login} items={items} modelUri={modelUri} />, [login, items, modelUri]);
  return <RecommendationsScreen {...rest} items={items} login={login} renderHero={renderHero} />;
}
