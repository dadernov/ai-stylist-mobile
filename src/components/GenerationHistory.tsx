import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { ArrowLeftRight, Download, RefreshCw, Shirt } from 'lucide-react-native';
import { TRYON_SECTIONS } from '../domain/accessories';
import { WardrobeItem } from '../data/mock';
import { formatLookDate } from '../domain/lookDate';
import { lookFromJob } from '../domain/favorites';
import { plural } from '../domain/plural';
import { useSaveLook } from './SaveLook';
import { coverLines, PhotoViewer, useGallerySave } from './ResultKit';
import { useShareChoice } from './SharePoster';
import { TryOnJob } from '../services/tryOnJobs';
import { useTryOnJobs } from './TryOnJobsContext';
import { localeFor, useLanguage, useT } from '../constants/i18n';
import { StudioSheet } from './studio/StudioSheet';
import { SHEET_CLOSE_MS } from './studio/studio';
import { GarmentOptions } from '../domain/garmentOptions';
import { exitText as exitLabel, jobNumber, MoreAction, StageButton, StageEmpty, useConfirmTryOn } from './stage';
import { FrameDetails } from './contact/FrameDetails';
import { GridLook, LooksGrid } from './contact/LooksGrid';
import { LookView } from './contact/LookView';
import { ChoiceSheet, LooksHeader, Roll } from './contact/RollFilter';
import { RollMessage } from './contact/RollMessage';
import { lookDay, useShapes } from './contact/useShapes';

type Props = {
  items: WardrobeItem[];
  itemId?: string;
  onFilter: (id?: string) => void;
  /** A garment of a try-on opened in the wardrobe; without it the pieces are only shown. */
  onOpenItem?: (id: string) => void;
  /** «Примерить снова» and the empty list's button: the garments to try on again, with the choices the look had. Called once the view has gone. */
  onTryOn: (ids: string[], preset?: { options?: GarmentOptions; name?: string }) => void;
  /** The two parts of «Образы»: this one is «Примерки». */
  roll: Roll;
  onRoll: (roll: Roll) => void;
  /** A try-on to open at once (a garment card's «На тебе»), once the journal has it; `onOpened` clears it. */
  openId?: string;
  onOpened?: () => void;
};

/**
 * «Примерки»: every try-on of the durable journal, newest first, as the same plain grid as the favourites, filtered by a
 * garment behind the filter button. A try-on opens full screen with its exit number (stage/exits): «Примерить снова»,
 * share, keep it, and «Ещё» (download, before / after, its pieces and warnings, check again a result that waits).
 */
export function GenerationHistory({ items, itemId, onFilter, onOpenItem, onTryOn, roll, onRoll, openId, onOpened }: Props) {
  const { jobs, ready, error, store, login } = useTryOnJobs();
  const t = useT();
  const { lang } = useLanguage();
  const { width } = useWindowDimensions();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const [details, setDetails] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [before, setBefore] = useState(false);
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
  // A picture that can't be read any more leaves its try-on to the figure of its pieces.
  const shapes = useShapes(filtered.map(job => job.result?.imageUri));
  // The try-on opened full screen; the view keeps it while it slides out.
  const current = jobs.find(job => job.id === selectedId);
  const lastOpen = useRef<TryOnJob | undefined>(undefined);
  if (current) lastOpen.current = current;
  const selected = current || lastOpen.current;
  useEffect(() => { setBefore(false); }, [selectedId]);
  useEffect(() => {
    if (!openId || !ready) return;
    if (jobs.some(job => job.id === openId)) setSelectedId(openId);
    onOpened?.();
  }, [openId, ready]);

  const when = (job: TryOnJob) => job.createdAt > 0 ? formatLookDate(job.createdAt, localeFor(lang)) : t('Ранее');
  const status = (job: TryOnJob) => t(job.status === 'succeeded' ? 'Готово' : job.status === 'pending' ? 'Собираем образ…'
    : job.status === 'retry' ? 'Ожидает проверки' : 'Не получилось');
  // The pieces still in the wardrobe, and the try-on's name in words (a name made of its pieces reads as a phrase).
  const piecesOf = (job: TryOnJob) => job.itemIds.flatMap(id => byId.get(id) ?? []);
  const nameOf = (job: TryOnJob) => coverLines(job.name, piecesOf(job), t('и'), job.garments).title || job.name;
  const canRepeat = !!selected?.itemIds.length && selected.itemIds.every(id => {
    const item = byId.get(id);
    return item?.imageUri && TRYON_SECTIONS.includes(item.section);
  });
  const close = () => { setDetails(false); setSelectedId(null); };
  // The view slides away first: iOS drops the try-on window opened while it is still going.
  const again = (job: TryOnJob) => {
    close();
    const name = job.name === job.itemIds.map(id => byId.get(id)?.name).join(' + ') ? undefined : job.name;
    setTimeout(() => onTryOn(job.itemIds, { options: job.options, name }), SHEET_CLOSE_MS);
  };
  const openItem = onOpenItem ? (id: string) => { close(); setTimeout(() => onOpenItem(id), SHEET_CLOSE_MS); } : undefined;
  const check = (job: TryOnJob) => {
    const id = job.id;
    setCheckingId(id);
    void store.poll(job).finally(() => { if (mounted.current) setCheckingId(value => value === id ? null : value); });
  };

  // The opened try-on's own actions.
  const uri = selected?.result?.imageUri;
  const gallery = useGallerySave(uri);
  const keepable = useMemo(() => (selected?.result ? lookFromJob(selected) : null), [selected?.id, selected?.result?.imageUri]);
  const save = useSaveLook(keepable);
  const sharing = useShareChoice(login);
  // A new try-on is never one tap away: it asks first.
  const confirm = useConfirmTryOn();
  const pieces = selected ? selected.itemIds.map(id => {
    const item = byId.get(id);
    return { id, item, name: item?.name || selected.garments?.find(g => g.id === id)?.name || (selected.itemIds.length === 1 ? selected.name : t('Удалённая вещь')) };
  }) : [];

  const grid: GridLook[] = useMemo(() => filtered.map(job => {
    const photo = job.result?.imageUri;
    const readable = photo && shapes(photo) !== null ? photo : null;
    const failed = job.status === 'failed' || job.status === 'retry';
    return { key: job.id, uri: readable, items: piecesOf(job), name: nameOf(job), busy: job.status === 'pending', alert: failed,
      note: job.status === 'succeeded' ? (job.createdAt > 0 ? lookDay(job.createdAt, localeFor(lang)) : t('Ранее')) : status(job) };
  }), [filtered, shapes, byId, t, lang]);

  // A finished try-on has its exit number; a running one the number it will take; a failed one none.
  const exitNumber = selected ? jobNumber(jobs, selected.id) : 0;
  const readable = uri && shapes(uri) !== null ? uri : null;
  const pictureUri = before && selected?.sourceUri ? selected.sourceUri : readable;
  const warning = selected?.result?.warning;
  const more: MoreAction[] = selected ? [
    ...(selected.result ? [{ key: 'download', icon: Download, label: t(gallery.status === 'saved' ? 'Скачано' : 'Скачать'), disabled: gallery.status === 'saving', onPress: () => { void gallery.save(); } }] : []),
    { key: 'details', icon: Shirt, label: t('Вещи и советы'), onPress: () => setDetails(true) },
    ...(selected.result && selected.sourceUri ? [{ key: 'compare', icon: ArrowLeftRight, label: t(before ? 'Показать примерку' : 'Показать фото до'), onPress: () => setBefore(value => !value) }] : []),
    ...(selected.status === 'retry' ? [{ key: 'check', icon: RefreshCw, label: t('Проверить результат'), disabled: checkingId === selected.id, onPress: () => check(selected) }] : [])
  ] : [];
  const filterName = itemId ? `${t('Вещь в образе')}: ${labels[itemId] || ''}` : null;

  return <>
    <LooksHeader roll={roll} onRoll={onRoll} onFilter={jobs.length ? () => setFilterOpen(true) : undefined} active={filterName} onReset={() => onFilter(undefined)} />
    {error ? <View style={styles.alert}><RollMessage error={t(error)} /></View> : null}
    {filtered.length ? (
      <View style={styles.grid}><LooksGrid data={grid} width={width - 40} onOpen={setSelectedId}
        count={t(plural(grid.length, lang, { one: '{count} примерка', few: '{count} примерки', many: '{count} примерок' }), { count: grid.length })} /></View>
    ) : (
      <View style={styles.empty}>
        {ready ? <StageEmpty title={t(itemId ? 'С этой вещью пока нет примерок' : 'Пока нет примерок')}
          actionLabel={t(itemId && byId.has(itemId) ? 'Примерить вещь' : 'К примерке')} onAction={() => onTryOn(itemId && byId.has(itemId) ? [itemId] : [])} />
          : <StageEmpty title={t('Примерки ещё загружаются.')} />}
      </View>
    )}
    <ChoiceSheet visible={filterOpen} onClose={() => setFilterOpen(false)} title={t('Вещь в образе')} value={itemId || ''}
      options={Object.entries(labels)} onChange={id => onFilter(id || undefined)} />

    {/* The opened try-on, full screen; its sheets and viewers are drawn inside it. */}
    <LookView visible={Boolean(current)} onClose={close}
      picture={selected ? { key: `${selected.id}${before ? ':before' : ''}`, uri: pictureUri, aspect: pictureUri && !before ? shapes(pictureUri) : undefined, items: piecesOf(selected), label: nameOf(selected) } : null}
      number={exitNumber ? exitLabel(exitNumber, jobs) : null}
      name={selected ? nameOf(selected) : ''}
      line={selected ? (selected.status === 'succeeded' ? t('Примерка от {date}', { date: when(selected) }) : [status(selected), selected.error ? t(selected.error) : ''].filter(Boolean).join('. ')) : ''}
      lineAlert={selected ? selected.status === 'failed' || selected.status === 'retry' : false}
      primary={selected ? { label: t('Примерить снова'), disabled: !canRepeat, onPress: () => confirm.ask(pieces.map(piece => piece.name), () => again(selected)) } : null}
      share={selected?.result ? () => sharing.offer({ uri: selected.result!.imageUri, items: pieces.flatMap(piece => piece.item ? [piece.item] : []), title: selected.name }) : null}
      favourite={selected?.result ? { saved: save.saved, busy: save.busy, onPress: () => { void save.toggle(); } } : null}
      more={more}
      message={selected ? <RollMessage error={gallery.message || (save.failed ? t('Не удалось сохранить образ. Проверь интернет и место на устройстве.') : null)}
        note={gallery.note || (warning ? warning.split(' · ').map(part => t(part)).join(' · ') : null)} /> : null}
      onPicture={pictureUri ? () => setExpanded(pictureUri) : () => setDetails(true)}
      pictureHint={t(pictureUri ? 'Открыть во весь экран' : 'Вещи в образе')}>
      {/* The try-on's pieces (each opens in the wardrobe), when it was made, what went wrong, what it needs. */}
      <StudioSheet visible={details && Boolean(current)} title={selected ? nameOf(selected) : ''} onClose={() => setDetails(false)}>
        {selected ? <FrameDetails facts={[when(selected), status(selected)].join(', ')} pieces={pieces} onOpenItem={openItem}
          error={selected.error ? t(selected.error) : null} warnings={warning ? warning.split(' · ').map(part => t(part)) : []}>
          {selected.status === 'retry' ? <StageButton variant="secondary" label={t('Проверить результат')} busy={checkingId === selected.id} onPress={() => check(selected)} /> : null}
          {canRepeat ? <StageButton label={t('Примерить снова')} onPress={() => again(selected)} /> : null}
        </FrameDetails> : null}
      </StudioSheet>
      <PhotoViewer uri={expanded} onClose={() => setExpanded(null)} />
      {sharing.sheet}
      {confirm.sheet}
    </LookView>
  </>;
}

const styles = StyleSheet.create({
  alert: { marginTop: 10 },
  grid: { flex: 1, marginTop: 16 },
  empty: { flex: 1, justifyContent: 'center' }
});
