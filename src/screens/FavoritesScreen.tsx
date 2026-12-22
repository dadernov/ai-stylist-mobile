import { ArrowLeftRight, Download, Pencil, Shirt, Trash2 } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTryOnJobs } from '../components/TryOnJobsContext';
import { formatLookDate } from '../domain/lookDate';
import { useAppDialog } from '../components/AppDialog';
import { useT, localeFor, useLanguage } from '../constants/i18n';
import { GeneratedLook } from '../types/looks';
import { WardrobeItem } from '../data/mock';
import { reanchorTryOnUri } from '../services/tryOnPhotos';
import { bareTwin, journalTryOn, piecesChanged } from '../domain/favorites';
import { lookTitleOf } from '../domain/lookName';
import { plural } from '../domain/plural';
import { LookEditor } from '../components/LookEditor';
import { StudioSheet } from '../components/studio/StudioSheet';
import { PhotoViewer, useGallerySave } from '../components/ResultKit';
import { useFavorites } from '../components/SaveLook';
import { useShareChoice } from '../components/SharePoster';
import { SHEET_CLOSE_MS } from '../components/studio/studio';
import { GenerationHistory } from '../components/GenerationHistory';
import { TryOnPreset, useGenerationDock } from '../components/GenerationDock';
import { canTryOn } from '../components/onboarding/firstLookLogic';
import { exitNumbers, exitText, MoreAction, StageEmpty, useConfirmTryOn, useStageScene } from '../components/stage';
import { FrameDetails } from '../components/contact/FrameDetails';
import { GridLook, LooksGrid } from '../components/contact/LooksGrid';
import { LookView } from '../components/contact/LookView';
import { ChoiceSheet, LooksHeader, Roll } from '../components/contact/RollFilter';
import { RollMessage } from '../components/contact/RollMessage';
import { lookDay, useShapes } from '../components/contact/useShapes';

/** The two parts of «Образы»: the saved looks, and every try-on of the journal. */
export type FavoritesPart = 'favorites' | 'history';

type FavoritesScreenProps = {
  beautyAdvice: boolean;
  looks: GeneratedLook[];
  items: WardrobeItem[];
  /** The photo try-ons are made from, for before/after. */
  modelUri?: string;
  onRemove: (id: string) => void;
  onEdit: (id: string, change: { title: string; itemIds: string[]; newId: string }) => void;
  /** To the fitting room, to pick garments: a look with none of its pieces left. */
  onGoToBuilder?: () => void;
  /** To the ideas: the empty favourites' button («Собрать образ»), as its words say. */
  onGoToIdeas?: () => void;
  /** The part the screen opens on; the favourites by default. */
  initialPart?: FavoritesPart;
  /** «Все примерки» shows only the try-ons with this garment. */
  historyItemId?: string;
  /** A new value opens `initialPart` with `historyItemId` again while the screen stays on (a link followed from elsewhere). */
  request?: number;
  /** A garment of a try-on opened in the wardrobe. */
  onOpenItem?: (id: string) => void;
  /** With `request`: this try-on of the journal opens at once in «Примерки» (a garment card's «На тебе»). */
  openJobId?: string;
};

type Filter = 'all' | 'tried';

/**
 * A look's name, the same as its try-on's in «Примерки» (domain/lookName lookTitleOf): a name of its pieces reads as a
 * phrase; a name of its own stays, its parts translated (an old idea's «Рубашка + Джинсы» are categories).
 */
const lookTitle = (look: GeneratedLook, pieces: WardrobeItem[], t: (key: string) => string) => {
  const named = lookTitleOf(look.title, pieces, t('и')).title;
  return named === look.title ? look.title.split(' + ').map(part => t(part)).join(' + ') : named;
};

/**
 * «Образы»: the title, the switch «Избранное | Примерки», and a plain grid of looks (a try-on's photograph, or the look's
 * pieces as a small board; the name under each). A look opens full screen (LookView): the photograph
 * large with its exit number, one primary action, share, the heart and «Ещё» with every other action. The try-ons are
 * GenerationHistory, the same grid and the same opened view.
 */
export function FavoritesScreen({ looks, items, modelUri: _modelUri, onRemove, onEdit, onGoToBuilder, onGoToIdeas, beautyAdvice, initialPart = 'favorites', historyItemId, request, onOpenItem, openJobId }: FavoritesScreenProps) {
  const Alert = useAppDialog();
  const t = useT();
  const { lang } = useLanguage();
  const { width } = useWindowDimensions();
  const dock = useGenerationDock();
  useStageScene({ light: 'none' });
  const [part, setPart] = useState<FavoritesPart>(initialPart);
  const [historyFilter, setHistoryFilter] = useState(historyItemId);
  const [openJob, setOpenJob] = useState(openJobId);
  // A link followed again while the screen is on: its part and its garment. The first value is the initial state itself.
  const lastRequest = useRef(request);
  useEffect(() => {
    if (request === lastRequest.current) return;
    lastRequest.current = request;
    setPart(initialPart);
    setHistoryFilter(historyItemId);
    setOpenJob(openJobId);
  }, [request, initialPart, historyItemId, openJobId]);
  const [filter, setFilter] = useState<Filter>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [before, setBefore] = useState(false);
  const itemsById = useMemo(() => Object.fromEntries(items.map(item => [item.id, item])), [items]);

  // The try-on journal: a look saved bare and tried on later shows that try-on (journalTryOn).
  const { jobs } = useTryOnJobs();
  const journal = useMemo(() => new Map(looks.map(look => {
    const own = reanchorTryOnUri(look.tryOnImageUri);
    // The clothes must all be in it; a bag or an accessory left out of the try-on does not make it another look.
    const found = own ? null : journalTryOn(look, jobs, id => Boolean(itemsById[id] && canTryOn(itemsById[id]) && !['Сумки', 'Аксессуары'].includes(itemsById[id].section)));
    return [look.id, found ? { uri: reanchorTryOnUri(found.imageUri) || found.imageUri, at: found.updatedAt } : null] as const;
  })), [looks, jobs, itemsById]);
  // A picture that can't be read any more (an old link long gone) leaves its look to its board, with no empty frame.
  const shapes = useShapes(looks.flatMap(look => [reanchorTryOnUri(look.tryOnImageUri), journal.get(look.id)?.uri]));
  /** The look's try-on as shown: its own, else the journal's; with the day it was made. */
  const pictureOf = (look: GeneratedLook) => {
    const own = reanchorTryOnUri(look.tryOnImageUri);
    if (own && shapes(own) !== null) return { uri: own, at: look.tryOnUpdatedAt };
    const linked = journal.get(look.id);
    return linked && shapes(linked.uri) !== null ? { uri: linked.uri, at: linked.at } : null;
  };
  const tryOnOf = (look: GeneratedLook) => pictureOf(look)?.uri;
  const shown = useMemo(() => (filter === 'tried' ? looks.filter(look => reanchorTryOnUri(look.tryOnImageUri) || journal.get(look.id)) : looks), [filter, looks, journal]);
  // The look opened full screen; the view keeps the look it showed while it slides out.
  const current = looks.find(look => look.id === openId) || null;
  const lastOpen = useRef<GeneratedLook | null>(null);
  if (current) lastOpen.current = current;
  const open = current || lastOpen.current;
  useEffect(() => { setBefore(false); }, [openId]);

  const handleRemove = useCallback(
    (id: string) => {
      // A try-on that joined a look saved bare takes only itself away.
      const joined = looks.some(look => look.id === id && look.joined);
      Alert.alert(t(joined ? 'Убрать примерку?' : 'Удалить образ?'), t(joined ? 'Образ останется в избранном без примерки.' : 'Вернуть его не получится.'), [
        { text: t('Отмена'), style: 'cancel' },
        { text: t('Удалить'), style: 'destructive', onPress: () => { setEditing(false); setDetails(false); if (!joined) setOpenId(null); onRemove(id); } }
      ]);
    },
    [looks, onRemove, t]
  );

  const close = () => { setEditing(false); setDetails(false); setOpenId(null); };
  // A try-on starts right here, in the generation window over this tab: the user stays on «Образы» and the corner keeps the job.
  // Nothing in this wardrobe to try on: off to the fitting room to pick.
  // `ids` are the look's own, gone pieces included: the dock then shows what is left instead of starting it (piecesMissing).
  const tryOn = (ids: string[], preset?: TryOnPreset) => {
    const present = ids.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[];
    if (present.length) dock.prepare(present, { ...preset, itemIds: ids }); else onGoToBuilder?.();
  };
  // The opened look slides away first, as iOS drops a window opened meanwhile.
  const tryOnLook = (look: GeneratedLook) => {
    const ids = look.itemIds;
    close();
    setTimeout(() => tryOn(ids), SHEET_CLOSE_MS);
  };
  const saveEdit = (look: GeneratedLook, title: string, itemIds: string[]) => {
    const changed = piecesChanged(look, itemIds);
    if (!itemIds.length) { Alert.alert(t('Нет вещей'), t('Выбери хотя бы одну вещь.')); return; }
    if (changed && bareTwin(looks, look.id, itemIds)) { Alert.alert(t('Такой образ уже в избранном'), t('Выбери другие вещи или оставь этот образ как есть.')); return; }
    const apply = () => {
      const newId = changed ? `edited-${Date.now()}` : look.id;
      onEdit(look.id, { title, itemIds: changed ? itemIds : look.itemIds, newId });
      setOpenId(newId);
      setEditing(false);
    };
    // The picture shows the old pieces: it stays in the history, and leaves this look only when asked.
    if (changed && look.tryOnImageUri) Alert.alert(t('Изменить состав?'), t('Примерка показывает прежние вещи: она уйдёт из образа, но останется в «Примерках».'), [
      { text: t('Отмена'), style: 'cancel' },
      { text: t('Изменить'), onPress: apply }
    ]);
    else apply();
  };

  // The opened look's photograph and its actions.
  const openItems = open ? (open.itemIds.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[]) : [];
  // «Примерить» only where the look still has a garment the try-on can put on.
  const openTryable = openItems.some(canTryOn);
  const openTryOn = open ? tryOnOf(open) : undefined;
  const { login } = useFavorites();
  const gallery = useGallerySave(openTryOn);
  const sharing = useShareChoice(login);
  // A new try-on is never one tap away: it asks first.
  const confirm = useConfirmTryOn();
  // «Before» is the photo this look was made from, as the journal remembers it; none on record means no comparison, not a wrong one.
  const exits = useMemo(() => exitNumbers(jobs), [jobs]);
  const openAt = open ? pictureOf(open)?.at : undefined;
  const madeBy = open && openTryOn ? jobs.find(job => job.result && (job.result.imageUri === open.tryOnImageUri || job.result.imageUri === openTryOn || job.result.imageUri === open.tryOnSourceUri)) : undefined;
  const beforeUri = madeBy?.sourceUri;
  const exit = madeBy ? exits.get(madeBy.id) : undefined;
  const meta = open
    ? [t(open.event), t(open.style).toLocaleLowerCase(), open.weather, openAt ? formatLookDate(openAt, localeFor(lang)) : ''].filter(Boolean)
    : [];
  const warnings = open?.tryOnWarning ? open.tryOnWarning.split(' · ').map(part => t(part)) : [];

  // The grid: each look's try-on, or its board with «Без примерки»; its name, one soft line.
  const grid: GridLook[] = useMemo(() => shown.map(look => {
    const picture = pictureOf(look);
    const pieces = look.itemIds.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[];
    return { key: look.id, uri: picture?.uri, items: pieces, name: lookTitle(look, pieces, t),
      note: picture ? (picture.at ? lookDay(picture.at, localeFor(lang)) : t('Примерка')) : t('Без примерки') };
  }), [shown, shapes, journal, itemsById, t, lang]);

  const pictureUri = before && beforeUri ? beforeUri : openTryOn;
  const more: MoreAction[] = open ? [
    ...(openTryOn ? [{ key: 'download', icon: Download, label: t(gallery.status === 'saved' ? 'Скачано' : 'Скачать'), disabled: gallery.status === 'saving', onPress: () => { void gallery.save(); } }] : []),
    { key: 'edit', icon: Pencil, label: t('Изменить'), onPress: () => setEditing(true) },
    { key: 'details', icon: Shirt, label: t('Вещи и советы'), onPress: () => setDetails(true) },
    ...(beforeUri && openTryOn ? [{ key: 'compare', icon: ArrowLeftRight, label: t(before ? 'Показать примерку' : 'Показать фото до'), onPress: () => setBefore(value => !value) }] : []),
    { key: 'remove', icon: Trash2, label: t(open.joined ? 'Убрать примерку' : 'Удалить'), danger: true, onPress: () => handleRemove(open.id) }
  ] : [];
  const width20 = width - 40;
  const empty = !looks.length || !shown.length;

  return (
    <View style={styles.container}>
      {part === 'history' ? (
        <GenerationHistory items={items} itemId={historyFilter} onFilter={setHistoryFilter} onOpenItem={onOpenItem} onTryOn={tryOn} roll={part} onRoll={setPart}
          openId={openJob} onOpened={() => setOpenJob(undefined)} />
      ) : <>
        <LooksHeader roll={part} onRoll={(value: Roll) => setPart(value)} onFilter={looks.length ? () => setFilterOpen(true) : undefined}
          active={filter === 'tried' ? t('Только с примеркой') : null} onReset={() => setFilter('all')} />
        {empty ? (
          <View style={styles.empty}>
            {!looks.length ? <StageEmpty title={t('Здесь будут образы, которые тебе понравились')} hint={t('Нажми на сердце у образа в «Идеях» или у готовой примерки.')}
              actionLabel={onGoToIdeas ? t('Собрать образ') : undefined} onAction={onGoToIdeas} />
              : <StageEmpty title={t('Пока ничего не примерено')} actionLabel={t('Показать все')} onAction={() => setFilter('all')} />}
          </View>
        ) : (
          <View style={styles.grid}><LooksGrid data={grid} width={width20} onOpen={setOpenId}
            count={t(plural(grid.length, lang, { one: '{count} образ', few: '{count} образа', many: '{count} образов' }), { count: grid.length })} /></View>
        )}
        <ChoiceSheet visible={filterOpen} onClose={() => setFilterOpen(false)} title={t('Фильтр')} value={filter}
          options={[['all', t('Все образы')], ['tried', t('Только с примеркой')]]} onChange={value => setFilter(value as Filter)} />
      </>}

      {/* The opened look, full screen; its sheets and viewers are drawn inside it. */}
      <LookView visible={Boolean(current)} onClose={close}
        picture={open ? { key: `${open.id}${before ? ':before' : ''}`, uri: pictureUri, aspect: before ? undefined : pictureUri ? shapes(pictureUri) : null, items: openItems, label: lookTitle(open, openItems, t) } : null}
        number={exit ? exitText(exit, jobs) : null}
        name={open ? lookTitle(open, openItems, t) : ''}
        line={open ? (openTryOn && openAt ? t('Примерка от {date}', { date: formatLookDate(openAt, localeFor(lang)) }) : openTryOn ? '' : `${t('Без примерки')} · ${t('Вещей: {count}', { count: openItems.length })}`) : ''}
        primary={open && openTryable ? { label: t(openTryOn ? 'Примерить снова' : 'Примерить'), onPress: () => confirm.ask(openItems.map(item => item.name), () => tryOnLook(open), !openTryOn) } : null}
        share={open && openTryOn ? () => sharing.offer({ uri: openTryOn, items: openItems, title: open.title }) : null}
        favourite={open ? { saved: true, onPress: () => handleRemove(open.id) } : null}
        more={more}
        message={<RollMessage error={gallery.message || null} note={gallery.note || null} />}
        onPicture={pictureUri ? () => setPreviewUri(pictureUri) : () => setDetails(true)}
        pictureHint={t(pictureUri ? 'Открыть во весь экран' : 'Вещи в образе')}>
        {/* The look's name and pieces, changed in its own sheet. */}
        <StudioSheet visible={editing && Boolean(current)} title={t('Редактировать образ')} onClose={() => setEditing(false)} height="88%">
          {open && editing ? (
            <LookEditor key={open.id} title={lookTitle(open, openItems, t)} itemIds={open.itemIds} items={items} onCancel={() => setEditing(false)}
              onSave={(title, itemIds) => saveEdit(open, title === lookTitle(open, openItems, t) ? open.title : title, itemIds)} />
          ) : null}
        </StudioSheet>
        {/* What the look holds: its facts, its pieces, the try-on's warnings, the makeup and hair advice. */}
        <StudioSheet visible={details && Boolean(current)} title={open ? lookTitle(open, openItems, t) : ''} onClose={() => setDetails(false)}>
          {open ? <FrameDetails facts={meta.join(', ')} pieces={open.itemIds.map(id => ({ id, item: itemsById[id], name: itemsById[id]?.name || t('Удалённая вещь') }))}
            onOpenItem={onOpenItem ? id => { setDetails(false); setOpenId(null); setTimeout(() => onOpenItem(id), SHEET_CLOSE_MS); } : undefined}
            warnings={warnings} beauty={beautyAdvice ? { makeup: open.makeup, hair: open.hair } : null} /> : null}
        </StudioSheet>
        <PhotoViewer uri={previewUri} onClose={() => setPreviewUri(null)} />
        {sharing.sheet}
        {confirm.sheet}
      </LookView>
    </View>
  );
}

const styles = StyleSheet.create({
  // 20 pt gutters: the shell gives 16, the screen 4 more.
  container: { flex: 1, marginHorizontal: 4 },
  grid: { flex: 1, marginTop: 16 },
  empty: { flex: 1, justifyContent: 'center' }
});
