import { Download, Pencil, PersonStanding, RotateCcw, Share, Shirt, Trash2 } from 'lucide-react-native';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTryOnJobs } from '../components/TryOnJobsContext';
import { formatLookDate } from '../domain/lookDate';
import { useAppDialog } from '../components/AppDialog';
import { useT, localeFor, useLanguage } from '../constants/i18n';
import { GeneratedLook } from '../types/looks';
import { WardrobeItem } from '../data/mock';
import { AppPressable } from '../components/AppPressable';
import { reanchorTryOnUri } from '../services/tryOnPhotos';
import { bareTwin, piecesChanged } from '../domain/favorites';
import { LookEditor } from '../components/LookEditor';
import { StudioSheet } from '../components/studio/StudioSheet';
import { PhotoViewer, useGallerySave } from '../components/ResultKit';
import { useFavorites } from '../components/SaveLook';
import { useShareChoice } from '../components/SharePoster';
import { mono, SHEET_CLOSE_MS } from '../components/studio/studio';
import { GenerationHistory } from '../components/GenerationHistory';
import { TryOnPreset, useGenerationDock } from '../components/GenerationDock';
import { canTryOn } from '../components/onboarding/firstLookLogic';
import { exitNumbers, exitText, formatExit, noteJoin, useConfirmTryOn, useStageColors } from '../components/stage';
import { SquareButton } from '../components/stage/SquareButton';
import { ContactSheet, Roll } from '../components/contact/ContactSheet';
import { keptFrame } from '../components/contact/contact';
import { RollFrame } from '../components/contact/FilmRoll';
import { FrameDetails } from '../components/contact/FrameDetails';
import { RollWords } from '../components/contact/RollFilter';
import { RollMessage } from '../components/contact/RollMessage';
import { frameDate, useShapes } from '../components/contact/useShapes';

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
  /** To the fitting room, to pick garments: the empty roll's button. */
  onGoToBuilder?: () => void;
  /** The part the screen opens on; the favourites by default. */
  initialPart?: FavoritesPart;
  /** «Все примерки» shows only the try-ons with this garment. */
  historyItemId?: string;
  /** A new value opens `initialPart` with `historyItemId` again while the screen stays on (a link followed from elsewhere). */
  request?: number;
  /** A garment of a try-on opened in the wardrobe. */
  onOpenItem?: (id: string) => void;
};

type Filter = 'all' | 'tried';

const lookTitle = (look: GeneratedLook, t: (key: string) => string) => look.title.split(' + ').map(part => t(part)).join(' + ');

/**
 * «Образы» as a contact sheet with two rolls: «Избранное», the saved looks (a try-on's photograph, or the look's pieces
 * printed as a standing figure), and «Все примерки», every try-on of the journal (GenerationHistory). The chosen frame is
 * enlarged on the stage with its number and its tools: try on (again), share, download, before/after, rename and change
 * the pieces, delete, and its sheet of pieces and advice. The film scrolls under it.
 */
export function FavoritesScreen({ looks, items, modelUri: _modelUri, onRemove, onEdit, onGoToBuilder, beautyAdvice, initialPart = 'favorites', historyItemId, request, onOpenItem }: FavoritesScreenProps) {
  const Alert = useAppDialog();
  const t = useT();
  const c = useStageColors();
  const { lang } = useLanguage();
  const narrow = useWindowDimensions().width < 360;
  const dock = useGenerationDock();
  const [part, setPart] = useState<FavoritesPart>(initialPart);
  const [historyFilter, setHistoryFilter] = useState(historyItemId);
  // A link followed again while the screen is on: its part and its garment. The first value is the initial state itself.
  const lastRequest = useRef(request);
  useEffect(() => {
    if (request === lastRequest.current) return;
    lastRequest.current = request;
    setPart(initialPart);
    setHistoryFilter(historyItemId);
  }, [request, initialPart, historyItemId]);
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [before, setBefore] = useState(false);
  const itemsById = useMemo(() => Object.fromEntries(items.map(item => [item.id, item])), [items]);

  // A picture that can't be read any more (an old link long gone) leaves its look to the figure, with no empty frame.
  const shapes = useShapes(looks.map(look => reanchorTryOnUri(look.tryOnImageUri)));
  const tryOnOf = (look: GeneratedLook) => { const uri = reanchorTryOnUri(look.tryOnImageUri); return uri && shapes(uri) !== null ? uri : undefined; };
  const shown = useMemo(() => (filter === 'tried' ? looks.filter(look => reanchorTryOnUri(look.tryOnImageUri)) : looks), [filter, looks]);
  // The frame chosen on the roll; the sheets keep the look they showed while they slide out.
  const lastIndex = useRef(0);
  const keys = useMemo(() => shown.map(look => look.id), [shown]);
  const chosenId = keptFrame(keys, openId, lastIndex.current);
  const at = chosenId ? keys.indexOf(chosenId) : -1;
  if (at >= 0) lastIndex.current = at;
  const current = at >= 0 ? shown[at] : null;
  const lastOpen = useRef<GeneratedLook | null>(null);
  if (current) lastOpen.current = current;
  const open = current || lastOpen.current;
  useEffect(() => { setBefore(false); }, [chosenId]);

  const handleRemove = useCallback(
    (id: string) => {
      // A try-on that joined a look saved bare takes only itself away.
      const joined = looks.some(look => look.id === id && look.joined);
      Alert.alert(t(joined ? 'Убрать примерку?' : 'Удалить образ?'), t(joined ? 'Образ останется в избранном без примерки.' : 'Вернуть её не получится.'), [
        { text: t('Отмена'), style: 'cancel' },
        { text: t('Удалить'), style: 'destructive', onPress: () => { setEditing(false); setDetails(false); onRemove(id); } }
      ]);
    },
    [looks, onRemove, t]
  );

  const close = () => { setEditing(false); setDetails(false); };
  // A try-on starts right here, in the generation window over this tab: the user stays on «Образы» and the corner keeps the job.
  // Nothing in this wardrobe to try on: off to the fitting room to pick.
  // `ids` are the look's own, gone pieces included: the dock then shows what is left instead of starting it (piecesMissing).
  const tryOn = (ids: string[], preset?: TryOnPreset) => {
    const present = ids.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[];
    if (present.length) dock.prepare(present, { ...preset, itemIds: ids }); else onGoToBuilder?.();
  };
  // A sheet may be up: it slides away first, as iOS drops a window opened meanwhile.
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
    if (changed && look.tryOnImageUri) Alert.alert(t('Изменить состав?'), t('Примерка показывает прежние вещи: она уйдёт из образа, но останется в «Истории».'), [
      { text: t('Отмена'), style: 'cancel' },
      { text: t('Изменить'), onPress: apply }
    ]);
    else apply();
  };

  // The chosen look's photograph and its tools.
  const openItems = open ? (open.itemIds.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[]) : [];
  // «Примерить» only where the look still has a garment the try-on can put on.
  const openTryable = openItems.some(canTryOn);
  const openTryOn = open ? tryOnOf(open) : undefined;
  const { login } = useFavorites();
  const gallery = useGallerySave(openTryOn);
  const sharing = useShareChoice(login);
  // A new try-on from the small icon asks first.
  const confirm = useConfirmTryOn();
  // «Before» is the photo this look was made from, as the journal remembers it; none on record means no comparison, not a wrong one.
  const { jobs } = useTryOnJobs();
  const exits = useMemo(() => exitNumbers(jobs), [jobs]);
  const madeBy = open && openTryOn ? jobs.find(job => job.result && (job.result.imageUri === open.tryOnImageUri || job.result.imageUri === openTryOn || job.result.imageUri === open.tryOnSourceUri)) : undefined;
  const beforeUri = madeBy?.sourceUri;
  const meta = open
    ? [t(open.event), t(open.style).toLocaleLowerCase(), open.weather, open.tryOnUpdatedAt ? formatLookDate(open.tryOnUpdatedAt, localeFor(lang)) : ''].filter(Boolean)
    : [];

  const frames: RollFrame[] = useMemo(() => shown.map((look, n) => {
    const uri = tryOnOf(look);
    return { key: look.id, number: n + 1, uri, aspect: uri ? shapes(uri) : null, items: look.itemIds.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[], label: lookTitle(look, t) };
  }), [shown, shapes, itemsById, t]);
  const frame = at >= 0 ? frames[at] : undefined;
  const size = narrow ? 40 : 44;
  const exit = madeBy ? exits.get(madeBy.id) : undefined;
  const pictureUri = before && beforeUri ? beforeUri : frame?.uri;
  const chosen = current && frame ? {
    picture: { key: `${current.id}${before ? ':before' : ''}`, uri: pictureUri, aspect: before ? undefined : frame.aspect, items: frame.items, label: lookTitle(current, t) },
    number: frame.number,
    note: noteJoin(t('Кадр {n}', { n: formatExit(frame.number, frames.length) }), exit ? t('Выход {n}', { n: exitText(exit, jobs) }) : '',
      current.tryOnUpdatedAt && frame.uri ? frameDate(current.tryOnUpdatedAt) : t('Вещей: {count}', { count: frame.items.length })),
    name: lookTitle(current, t),
    onPicture: pictureUri ? () => setPreviewUri(pictureUri) : () => setDetails(true),
    pictureHint: t(pictureUri ? 'Открыть во весь экран' : 'Вещи в образе')
  } : null;

  const tools = current ? <>
    {openTryable ? <SquareButton icon={frame?.uri ? RotateCcw : PersonStanding} primary size={size} label={t(frame?.uri ? 'Примерить снова' : 'Примерить')} onPress={() => confirm.ask(openItems.map(item => item.name), () => tryOnLook(current), !frame?.uri)} /> : null}
    {openTryOn ? <SquareButton icon={Share} size={size} label={t('Поделиться')} onPress={() => sharing.offer({ uri: openTryOn, items: openItems, title: current.title })} /> : null}
    {openTryOn ? <SquareButton icon={Download} size={size} label={t(gallery.status === 'saved' ? 'Сохранено в галерею' : 'Сохранить в галерею')} busy={gallery.status === 'saving'}
      selected={gallery.status === 'saved'} onPress={() => { void gallery.save(); }} /> : null}
    <SquareButton icon={Pencil} size={size} label={t('Изменить')} onPress={() => setEditing(true)} />
    <SquareButton icon={Shirt} size={size} label={t('Вещи в образе')} onPress={() => setDetails(true)} />
    <SquareButton icon={Trash2} size={size} danger label={t('Удалить')} onPress={() => handleRemove(current.id)} />
  </> : null;
  // Before and after: the photo the try-on was made from, on the same stage.
  const compare = current && beforeUri && openTryOn ? <AppPressable haptics="selection" accessibilityRole="button" accessibilityState={{ selected: before }} hitSlop={10}
    accessibilityLabel={t(before ? 'Показать результат' : 'Показать исходное фото')} onPress={() => setBefore(value => !value)} style={[styles.compare, { borderColor: c.edge }]}>
    <Text style={[mono(500), styles.compareText, { color: c.ink }]}>{t(before ? 'После' : 'До')}</Text>
  </AppPressable> : null;
  const message = current ? <RollMessage error={gallery.message || null} note={gallery.note || null} /> : null;
  const warnings = open?.tryOnWarning ? open.tryOnWarning.split(' · ').map(part => t(part)) : [];

  return (
    <View style={styles.container}>
      {part === 'history' ? (
        <GenerationHistory items={items} itemId={historyFilter} onFilter={setHistoryFilter} onOpenItem={onOpenItem} onTryOn={tryOn} roll={part} onRoll={setPart} />
      ) : (
        <ContactSheet roll={part} onRoll={(value: Roll) => setPart(value)} frames={frames} selected={chosenId} onSelect={setOpenId} chosen={chosen} tools={tools} noteAside={compare} message={message}
          filter={looks.length ? <RollWords options={[['all', t('Все')], ['tried', t('С примеркой')]]} value={filter} onChange={value => setFilter(value as Filter)} /> : null}
          empty={!looks.length ? { title: t('Здесь будут образы, которые запали в душу'), hint: t('Нажми на сердце у образа в «Идеях» или у готовой примерки, и он останется здесь.'),
            actionLabel: onGoToBuilder ? t('Собрать образ') : undefined, onAction: onGoToBuilder }
            : { title: t('Пока ничего не примерено'), hint: t('Примерь любой образ на себе, и он появится здесь.') }} />
      )}

      {/* The look's name and pieces, changed in its own sheet. */}
      <StudioSheet visible={editing && Boolean(current)} title={t('Редактировать образ')} onClose={() => setEditing(false)} height="88%">
        {open && editing ? (
          <LookEditor key={open.id} title={lookTitle(open, t)} itemIds={open.itemIds} items={items} onCancel={() => setEditing(false)}
            onSave={(title, itemIds) => saveEdit(open, title === lookTitle(open, t) ? open.title : title, itemIds)} />
        ) : null}
      </StudioSheet>

      {/* What the look holds: its facts, its pieces, the try-on's warnings, the makeup and hair advice; to try it on. */}
      <StudioSheet visible={details && Boolean(current)} title={open ? lookTitle(open, t) : ''} onClose={() => setDetails(false)}>
        {open ? <FrameDetails facts={noteJoin(...meta)} pieces={open.itemIds.map(id => ({ id, item: itemsById[id], name: itemsById[id]?.name || t('Удалённая вещь') }))}
          onOpenItem={onOpenItem ? id => { setDetails(false); setTimeout(() => onOpenItem(id), SHEET_CLOSE_MS); } : undefined}
          warnings={warnings} beauty={beautyAdvice ? { makeup: open.makeup, hair: open.hair } : null} /> : null}
      </StudioSheet>

      {/* The try-on full screen, from the stage. */}
      <PhotoViewer uri={previewUri} onClose={() => setPreviewUri(null)} />
      {sharing.sheet}
      {confirm.sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  compare: { minHeight: 26, paddingHorizontal: 8, borderWidth: 1, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  compareText: { fontSize: 11, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase' }
});
