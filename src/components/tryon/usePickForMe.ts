import { useEffect, useRef, useState } from 'react';
import { WardrobeItem } from '../../data/mock';
import { decodeDailyLook, scopeOf } from '../../domain/dailyLook';
import { choiceIncomplete, picksFor } from '../../domain/pickForMe';
import { accountKey } from '../../services/accountStorage';
import { loadValidated } from '../../services/storage';
import { storedWeather, Weather } from '../../services/weather';
import { TryOnJob } from '../../services/tryOnJobs';
import { Gender } from '../../types/profile';

/**
 * «Подобрать за меня»: the garments of a look for today, by the occasion and style of «Образ дня» and the weather already
 * on the phone (nothing is asked for here, and nothing is sent). A choice begun is completed; the next tap on the look it
 * made offers another. `next` is null when there is nothing to offer.
 */
export function usePickForMe({ items, selectedIds, login, gender, jobs, onPick }: {
  items: WardrobeItem[]; selectedIds: string[]; login: string; gender?: Gender; jobs: TryOnJob[]; onPick: (ids: string[]) => void;
}) {
  const known = useRef<{ weather: Weather | null; style: string; event: string }>({ weather: null, ...scopeOf(null) });
  useEffect(() => {
    let active = true;
    void storedWeather().then(weather => { if (active) known.current = { ...known.current, weather }; }).catch(() => {});
    void loadValidated(accountKey(login, 'dailyLook'), decodeDailyLook).then(({ value }) => { if (active) known.current = { ...known.current, ...scopeOf(value) }; }).catch(() => {});
    return () => { active = false; };
  }, [login]);
  // The looks offered last and the one of them in the choice now.
  const [offer, setOffer] = useState<{ looks: string[][]; at: number } | null>(null);
  const same = (ids: string[]) => ids.length === selectedIds.length && ids.every(id => selectedIds.includes(id));
  const standing = offer && same(offer.looks[offer.at]) ? offer : null;
  const pick = () => {
    if (standing) {
      const at = (standing.at + 1) % standing.looks.length;
      setOffer({ looks: standing.looks, at });
      onPick(standing.looks[at]);
      return true;
    }
    const { weather, style, event } = known.current;
    const looks = picksFor(items, selectedIds, { style, event, gender, temperature: weather ? Math.round(weather.temperature) : null,
      precipitation: weather?.precipitation, wind: weather?.wind }, jobs.filter(job => job.result).map(job => job.itemIds));
    if (!looks.length) return false;
    setOffer({ looks, at: 0 });
    onPick(looks[0]);
    return true;
  };
  const kind: 'whole' | 'rest' | 'another' | null = standing ? (standing.looks.length > 1 ? 'another' : null)
    : !choiceIncomplete(items, selectedIds) ? null : selectedIds.length ? 'rest' : 'whole';
  return { kind, pick };
}
