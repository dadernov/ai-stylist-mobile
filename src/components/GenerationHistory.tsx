import { useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { Download, Heart, RefreshCw, RotateCcw, Share, Shirt } from 'lucide-react-native';
import { TRYON_SECTIONS } from '../domain/accessories';
import { WardrobeItem } from '../data/mock';
import { formatLookDate } from '../domain/lookDate';
import { lookFromJob } from '../domain/favorites';
import { useSaveLook } from './SaveLook';
import { PhotoViewer, useGallerySave } from './ResultKit';
import { useShareChoice } from './SharePoster';
import { TryOnJob } from '../services/tryOnJobs';
import { useTryOnJobs } from './TryOnJobsContext';
import { localeFor, useLanguage, useT } from '../constants/i18n';
import { StudioSheet } from './studio/StudioSheet';
import { SHEET_CLOSE_MS } from './studio/studio';
import { GarmentOptions } from '../domain/garmentOptions';
import { exitText as exitLabel, formatExit, jobNumber, noteJoin, StageButton, useConfirmTryOn } from './stage';
import { SquareButton } from './stage/SquareButton';
import { ContactSheet, Roll } from './contact/ContactSheet';
import { keptFrame } from './contact/contact';
import { RollFrame } from './contact/FilmRoll';
import { FrameDetails } from './contact/FrameDetails';
import { GarmentFilter } from './contact/RollFilter';
import { RollMessage } from './contact/RollMessage';
import { frameDate, useShapes } from './contact/useShapes';

type Props = {
  items: WardrobeItem[];
  itemId?: string;
  onFilter: (id?: string) => void;
  /** A garment of a try-on opened in the wardrobe; without it the pieces are only shown. */
  onOpenItem?: (id: string) => void;
  /** «Ещё раз» and the empty roll's button: the garments to try on again, with the choices the look had. Called once the detail has gone. */
  onTryOn: (ids: string[], preset?: { options?: GarmentOptions; name?: string }) => void;
  /** The two rolls of «Образы»: this one is «Все примерки». */
  roll: Roll;
  onRoll: (roll: Roll) => void;
};

/**
 * «Все примерки» as a roll of the contact sheet: every try-on of the durable journal, newest first, filtered by a garment;
 * each a frame numbered on the roll and an exit numbered in the journal. The chosen one is enlarged with its tools: try
 * on again, share, download, keep it; its pieces (each opening in the wardrobe), its warnings and errors in its sheet; one
 * waiting for its check can be checked again.
 */
export function GenerationHistory({ items, itemId, onFilter, onOpenItem, onTryOn, roll, onRoll }: Props) {
  const { jobs, ready, error, store, login } = useTryOnJobs();
  const t = useT();
  const { lang } = useLanguage();
  const narrow = useWindowDimensions().width < 360;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const [details, setDetails] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const byId = useMemo(() => new Map(items.map(item => [item.id, item])), [items]);
  const labels = useMemo(() => {
    const names: Record<string, string> = { '': t('Все вещи') };
    for (const job of jobs) for (const id of job.itemIds) {
      names[id] = byId.get(id)?.name || job.garments?.find(g => g.id === id)?.name || (job.itemIds.length === 1 ? job.name : t('Удалённая вещь'));
    }
    if (itemId && !names[itemId]) names[itemId] = byId.get(itemId)?.name || t('Удалённая вещь');
    return names;
  }, [jobs, byId, itemId, t]);
  const filtered = useMemo(() => jobs.filter(job => !itemId || job.itemIds.includes(itemId))
    .sort((a, b) => b.createdAt - a.createdAt), [jobs, itemId]);
  // A finished try-on is an exit, numbered by the whole journal (stage/exits); the roll numbers its frames as they are printed.
  const shapes = useShapes(filtered.map(job => job.result?.imageUri));
  const lastIndex = useRef(0);
  const keys = useMemo(() => filtered.map(job => job.id), [filtered]);
  const chosenId = keptFrame(keys, selectedId, lastIndex.current);
  const at = chosenId ? keys.indexOf(chosenId) : -1;
  if (at >= 0) lastIndex.current = at;
  const selected = at >= 0 ? filtered[at] : undefined;

  const when = (job: TryOnJob) => job.createdAt > 0 ? formatLookDate(job.createdAt, localeFor(lang)) : t('Ранее');
  const status = (job: TryOnJob) => t(job.status === 'succeeded' ? 'Готово' : job.status === 'pending' ? 'Собираем образ…'
    : job.status === 'retry' ? 'Ожидает проверки' : 'Не получилось');
  // The pieces still in the wardrobe.
  const piecesOf = (job: TryOnJob) => job.itemIds.flatMap(id => byId.get(id) ?? []);
  const canRepeat = !!selected?.itemIds.length && selected.itemIds.every(id => {
    const item = byId.get(id);
    return item?.imageUri && TRYON_SECTIONS.includes(item.section);
  });
  const close = () => { setDetails(false); };
  // The sheet slides away first: iOS drops the try-on window opened while it is still going.
  const again = (job: TryOnJob) => {
    close();
    const name = job.name === job.itemIds.map(id => byId.get(id)?.name).join(' + ') ? undefined : job.name;
    setTimeout(() => onTryOn(job.itemIds, { options: job.options, name }), SHEET_CLOSE_MS);
  };
  const openItem = onOpenItem ? (id: string) => { close(); setTimeout(() => onOpenItem(id), SHEET_CLOSE_MS); } : undefined;

  // The chosen try-on's own tools.
  const uri = selected?.result?.imageUri;
  const gallery = useGallerySave(uri);
  const keepable = useMemo(() => (selected?.result ? lookFromJob(selected) : null), [selected?.id, selected?.result?.imageUri]);
  const save = useSaveLook(keepable);
  const sharing = useShareChoice(login);
  // A new try-on from the small icon asks first (the details sheet's labelled button does not need to).
  const confirm = useConfirmTryOn();
  const pieces = selected ? selected.itemIds.map(id => {
    const item = byId.get(id);
    return { id, item, name: item?.name || selected.garments?.find(g => g.id === id)?.name || (selected.itemIds.length === 1 ? selected.name : t('Удалённая вещь')) };
  }) : [];

  const frames: RollFrame[] = useMemo(() => filtered.map((job, n) => {
    const photo = job.result?.imageUri;
    const readable = photo && shapes(photo) !== null ? photo : null;
    return { key: job.id, number: n + 1, uri: readable, aspect: readable ? shapes(readable) : null, items: piecesOf(job),
      mark: job.status === 'pending' ? 'pending' : job.status === 'failed' ? 'failed' : job.status === 'retry' ? 'retry' : undefined,
      label: t('Открыть генерацию: {name}', { name: job.name }) };
  }), [filtered, shapes, byId, t]);
  const frame = at >= 0 ? frames[at] : undefined;
  const size = narrow ? 40 : 44;
  const exitNumber = selected ? jobNumber(jobs, selected.id) : 0;
  // A failed try-on has no exit number: the note leaves it out.
  const exitWords = exitNumber ? t('Выход {n}', { n: exitLabel(exitNumber, jobs) }) : '';
  const chosen = selected && frame ? {
    picture: { key: selected.id, uri: frame.uri, aspect: frame.aspect, items: frame.items, label: selected.name },
    number: frame.number,
    live: selected.status === 'pending' || selected.status === 'succeeded',
    note: noteJoin(t('Кадр {n}', { n: formatExit(frame.number, frames.length) }), exitWords,
      selected.status === 'succeeded' ? (selected.createdAt > 0 ? frameDate(selected.createdAt) : t('Ранее')) : status(selected)),
    name: selected.name,
    onPicture: frame.uri ? () => setExpanded(frame.uri!) : () => setDetails(true),
    pictureHint: t(frame.uri ? 'Открыть во весь экран' : 'Вещи в образе')
  } : null;

  const tools = selected ? <>
    <SquareButton icon={RotateCcw} primary size={size} label={t('Примерить снова')} disabled={!canRepeat} onPress={() => confirm.ask(pieces.map(piece => piece.name), () => again(selected))} />
    {selected.result ? <SquareButton icon={Share} size={size} label={t('Поделиться')}
      onPress={() => sharing.offer({ uri: selected.result!.imageUri, items: pieces.flatMap(piece => piece.item ? [piece.item] : []), title: selected.name })} /> : null}
    {selected.result ? <SquareButton icon={Download} size={size} label={t(gallery.status === 'saved' ? 'Сохранено в галерею' : 'Сохранить в галерею')} busy={gallery.status === 'saving'}
      selected={gallery.status === 'saved'} onPress={() => { void gallery.save(); }} /> : null}
    {selected.result ? <SquareButton icon={Heart} size={size} label={t(save.saved ? 'В избранном' : 'Сохранить образ')} selected={save.saved} busy={save.busy}
      onPress={() => { void save.toggle(); }} /> : null}
    {selected.status === 'retry' ? <SquareButton icon={RefreshCw} size={size} label={t('Проверить результат')} busy={checkingId === selected.id}
      onPress={() => { const id = selected.id; setCheckingId(id); void store.poll(selected).finally(() => { if (mounted.current) setCheckingId(value => value === id ? null : value); }); }} /> : null}
    <SquareButton icon={Shirt} size={size} label={t('Вещи в образе')} onPress={() => setDetails(true)} />
  </> : null;
  const warning = selected?.result?.warning;
  const message = selected ? <RollMessage error={gallery.message || (save.failed ? t('Не удалось сохранить образ. Проверь интернет и место на устройстве.') : null) || (selected.error ? t(selected.error) : null)}
    note={gallery.note || (warning ? warning.split(' · ').map(part => t(part)).join(' · ') : null)} /> : null;

  return <>
    <ContactSheet roll={roll} onRoll={onRoll} frames={frames} selected={chosenId} onSelect={setSelectedId} chosen={chosen} tools={tools} message={message}
      filter={jobs.length ? <GarmentFilter labels={labels} value={itemId || ''} onChange={id => onFilter(id || undefined)} /> : null}
      alert={error ? t(error) : null}
      empty={ready ? { title: t(itemId ? 'С этой вещью пока нет примерок' : 'Пока нет примерок'), hint: itemId ? undefined : t('Примерь любой образ на себе, и он появится здесь.'),
        actionLabel: t(itemId && byId.has(itemId) ? 'Примерить вещь' : 'К примерке'), onAction: () => onTryOn(itemId && byId.has(itemId) ? [itemId] : []) }
        : { waiting: true, title: t('История ещё загружается.') }} />
    {/* The try-on's pieces (each opens in the wardrobe), when it was made, what went wrong, what it needs. */}
    <StudioSheet visible={details && Boolean(selected)} title={selected?.name} onClose={close}>
      {selected ? <FrameDetails facts={noteJoin(exitWords, when(selected), status(selected))} pieces={pieces} onOpenItem={openItem}
        error={selected.error ? t(selected.error) : null} warnings={warning ? warning.split(' · ').map(part => t(part)) : []}>
        {selected.status === 'retry' ? <StageButton variant="secondary" label={t('Проверить результат')} busy={checkingId === selected.id}
          onPress={() => { const id = selected.id; setCheckingId(id); void store.poll(selected).finally(() => { if (mounted.current) setCheckingId(value => value === id ? null : value); }); }} /> : null}
        {canRepeat ? <StageButton label={t('Примерить снова')} onPress={() => again(selected)} /> : null}
      </FrameDetails> : null}
    </StudioSheet>
    <PhotoViewer uri={expanded} onClose={() => setExpanded(null)} />
    {sharing.sheet}
    {confirm.sheet}
  </>;
}
