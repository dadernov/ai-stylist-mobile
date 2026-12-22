import { usePhotoPicker } from './usePhotoPicker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Download, Heart, Share2, X } from 'lucide-react-native';
import { SegmentSwitch } from './SettingsRows';
import { WardrobeItem } from '../data/mock';
import { STAGE } from '../constants/theme';
import { useTheme } from '../constants/ThemeContext';
import { localeFor, useLanguage, useT } from '../constants/i18n';
import { AppPressable } from './AppPressable';
import { font, useReducedMotion, SHEET_CLOSE_MS } from './studio/studio';
import { useTryOnJobs } from './TryOnJobsContext';
import { useGenerationDock } from './GenerationDock';
import { formatLookDate } from '../domain/lookDate';
import { tryOnLine } from './runway/statusLine';
import { FailureScreen, useFailureReason } from './runway/FailureScreen';
import { resendTryOn } from './runway/resend';
import { OnSupport, useSupport } from './runway/support';
import { usePlan } from './beta/PlanContext';
import { useMoreTryons, useMoreTryonsNote } from './beta/MoreTryons';
import { useHelpRoom, useHideHelp } from './beta/HelpPill';
import { usePhotoCheckState, usePhotoWords } from './PhotoAdvice';
import { Plan, planExhausted } from '../domain/plan';
import { failureKind } from '../domain/tryOnFailure';
import { DevelopingImage } from './studio/DevelopingImage';
import { GenerationStatus } from './studio/GenerationView';
import { useFrameAspect } from './studio/useImageAspect';
import { fitRect } from './studio/imageFit';
import { revealLedger } from './studio/generationReveal';
import { successHaptic } from '../services/haptics';
import { useShareChoice } from './SharePoster';
import { PhotoSource, PhotoSourcePicker } from './PhotoSourcePicker';
import { coverLines, PhotoViewer, useGallerySave } from './ResultKit';
import { TryOnJob } from '../services/tryOnJobs';
import { lookFromJob } from '../domain/favorites';
import { useSaveLook } from './SaveLook';
import { isLegwear } from '../domain/legwear';
import { accessorySlot, tryOnSection } from '../domain/accessories';
import { coverRect, STAGE_IMAGES } from './stage/images';
import { ExitNumber } from './stage/ExitNumber';
import { exitText, jobNumber } from './stage/exits';
import { useConfirmTryOn } from './stage/ConfirmTryOn';
import { Flash } from './stage/Flash';
import { noteJoin } from './stage/ShowNote';
import { useStageScene } from './stage/StageBackdrop';
import { StageButton, StageIconButton } from './stage/StageButton';
import { StageTitle } from './stage/StageTitle';
import { stageColors, StageColors, useStageColors } from './stage/tokens';
import { COLLECTION_SECTIONS, collectionOrder } from './wardrobe/collection';
import { plural } from '../domain/plural';
import { exitPlacement, noteLine, openingExit } from './runway/runway';
import { Chooser, PickItem } from './runway/Chooser';
import { ExitRow, ExitsSheet } from './runway/ExitsSheet';

type Props = {
  items: WardrobeItem[];
  modelUri?: string;
  onProfile: () => void;
  onModelChange?: (uri: string) => void;
  onWardrobe: () => void;
  /** «Все примерки» in «Недавние примерки»: every try-on, where the screen keeps them. Without it the link is not shown. */
  onOpenHistory?: () => void;
  /** Garments to start with, picked already. Nothing is sent until «Примерить» is tapped. */
  initialItemId?: string;
  initialItemIds?: string[];
  /** The tab holding this room is on screen: hidden, its generation sweep pauses and a finished look's reveal waits. */
  visible?: boolean;
  /**
   * «Написать в поддержку» in a try-on's error states: the support window (beta-app). Without it, the app's own
   * (beta/Support's useSupport) opens it.
   */
  onSupport?: OnSupport;
};

/** The app's content inset (App: content paddingHorizontal): the stage and the numbers run past it to the screen's edges. */
const EDGE = 16;
const onePiece = new Set(['Платье', 'Сарафан', 'Комбинезон']);

// How many garments of a section one look can layer, and how many the upper
// body takes in all: a T-shirt, a long-sleeve, a hoodie and a jacket.
const LAYERS: Record<string, number> = { 'Верх': 4, 'Верхняя одежда': 2 };
const UPPER = ['Верх', 'Верхняя одежда'];
const MAX_UPPER = 4;

/**
 * «Примерка», kept plain. Before a try-on it is the garment chooser: the title with «Сменить фото» and «История», the
 * whole wardrobe as squares to tap (no photo of the person here: it is in Профиль), and the bar over the tab bar:
 * «Очистить» and «Примерить · 3 вещи». A try-on in the stage: while it runs the lights go down and the one
 * generation view plays in the photo's place; when it lands, a flash, and the result stands on flash-grey with its exit
 * number huge at its lower corner, its name, one line, «Сохранить в образы» and two labelled buttons.
 */
export function FittingRoom({ items, modelUri, onProfile, onModelChange, onWardrobe, onOpenHistory, initialItemId, initialItemIds, visible = true, onSupport }: Props) {
  // Фото для примерки выбирается прямо здесь, без перехода в профиль: с камеры или из галереи.
  const { pickPhoto, cropModal } = usePhotoPicker();
  const [sourceOpen, setSourceOpen] = useState(false);
  const askModel = () => { if (onModelChange) setSourceOpen(true); else onProfile(); };
  const pickModel = async (source: PhotoSource) => {
    const uri = await pickPhoto(source);
    if (uri) onModelChange?.(uri);
  };
  const t = useT();
  const { lang } = useLanguage();
  const dock = useGenerationDock();
  const [selectedIds, setSelectedIds] = useState<string[]>(initialItemIds || (initialItemId ? [initialItemId] : []));
  const selection = useMemo(() => selectedIds.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[], [items, selectedIds]);
  const chosen = useRef(selection);
  chosen.current = selection;
  // «Примерить» (the bar, the picker's button): the one way a try-on is asked for from here. Garments brought here
  // (initialItemIds) are only picked: the dock may start a paid try-on at once, so it is asked only by a tap.
  const tryOn = useCallback(() => { if (chosen.current.length) dock.prepare(chosen.current); }, [dock.prepare]);
  const [exitsOpen, setExitsOpen] = useState(false);
  // A garment taken out of the try-on on its setup step (its «−») is taken out of the choice here too.
  useEffect(() => dock.onSetupRemove(id => setSelectedIds(previous => previous.filter(one => one !== id))), [dock.onSetupRemove]);

  // The try-on in the stage (an exit), or none: the runway. A newly started try-on takes the stage, so its generation shows.
  const { jobs, ready, error, store, login } = useTryOnJobs();
  const support = useSupport(onSupport);
  // What is left of the account's try-ons, asked again each time the room comes on screen.
  const planApi = usePlan();
  const plan = planApi.plan ?? undefined;
  useEffect(() => { if (visible) planApi.refresh(); }, [visible, planApi.refresh]);
  // The photo in use, checked: a photo the try-on cannot use turns the bar's button into «Заменить фото».
  const photo = usePhotoCheckState(modelUri).verdict;
  const newestJob = jobs[0];
  const opening = () => openingExit(jobs, Date.now(), id => revealLedger.owes(id, 'full'));
  const [stageId, setStageId] = useState<string | null>(() => (ready ? opening() : null));
  const seenNewest = useRef<string | undefined | null>(ready ? newestJob?.id : null);
  useEffect(() => {
    if (!ready) return;
    if (seenNewest.current === null) { seenNewest.current = newestJob?.id; setStageId(opening()); return; }
    if (newestJob?.id === seenNewest.current) return;
    seenNewest.current = newestJob?.id;
    if (newestJob?.status === 'pending') setStageId(newestJob.id);
  }, [ready, newestJob?.id]);
  const current: TryOnJob | undefined = stageId ? jobs.find(job => job.id === stageId) : undefined;
  // A finished try-on brought onto the runway has been looked at: it no longer waits in the small window.
  const show = (job: TryOnJob) => {
    setStageId(job.id);
    if (job.result) dock.viewed(job.id);
  };
  // The look on the runway: the corner window and the «ready» banner leave it alone.
  const inlineId = visible && current ? current.id : null;
  useEffect(() => { dock.showingInline(inlineId); return () => dock.showingInline(null); }, [inlineId, dock.showingInline]);

  // Stable while the wardrobe is unchanged, so a row redraws only when its own state does.
  const toggle = useCallback((item: WardrobeItem) => {
    setSelectedIds(previous => {
      if (previous.includes(item.id)) return previous.filter(id => id !== item.id);
      // Upper layers can be combined; the server puts them on in their natural order.
      // One more of a full section, or of a full upper body, replaces the oldest of it.
      const sectionOf = (id: string) => items.find(candidate => candidate.id === id)?.section || '';
      // Tights pair with a skirt or a dress instead of replacing them.
      // One of each accessory: a second hat replaces the first, a scarf goes with it.
      const groupOf = (candidate?: WardrobeItem) => candidate ? isLegwear(candidate) ? 'legwear' : accessorySlot(candidate) || candidate.section : '';
      const layers = LAYERS[item.section] || 1;
      const sameSection = previous.filter(id => groupOf(items.find(candidate => candidate.id === id)) === groupOf(item));
      const dropped = new Set(sameSection.slice(0, Math.max(0, sameSection.length - layers + 1)));
      if (UPPER.includes(item.section)) {
        const upper = previous.filter(id => UPPER.includes(sectionOf(id)) && !dropped.has(id));
        upper.slice(0, Math.max(0, upper.length - MAX_UPPER + 1)).forEach(id => dropped.add(id));
      }
      return [...previous.filter(id => {
        const current = items.find(candidate => candidate.id === id);
        if (!current || dropped.has(id)) return false;
        if (onePiece.has(item.category) && ['Верх', 'Низ'].includes(current.section) && !isLegwear(current) && current.id !== item.id) return false;
        if (onePiece.has(current.category) && ['Верх', 'Низ'].includes(item.section) && !isLegwear(item)) return false;
        return true;
      }), item.id];
    });
  }, [items]);

  // The wardrobe in the collection's order (its sections as the wardrobe shows them), each with what the try-on can do.
  const collection = useMemo(() => collectionOrder(items, COLLECTION_SECTIONS), [items]);
  const pickEntries = useMemo<PickItem[]>(() => collection.map(item => {
    // A dress of the old «Платья» section counts as the one-piece top it is (domain/accessories).
    const supported = tryOnSection(item);
    return { item, disabled: !(supported && item.imageUri), status: !supported ? t('Примерка недоступна') : !item.imageUri ? t('Нет фото') : undefined };
  }), [collection, t]);
  // «Примерить · 3 вещи»: the button that sends the chosen ones, in the plural the count takes.
  const tryOnLabel = t(plural(selection.length, lang, { one: 'Примерить · {count} вещь', few: 'Примерить · {count} вещи', many: 'Примерить · {count} вещей' }), { count: selection.length });
  const layersHint = selection.filter(item => UPPER.includes(item.section)).length > 1;

  // The last try-ons of the durable journal, for «История» (the sheet «Недавние примерки»).
  const exitRows = useMemo<ExitRow[]>(() => jobs.slice(0, 12).map(job => {
    const pieces = job.itemIds.flatMap(id => items.filter(item => item.id === id));
    const state = job.status === 'pending' ? 'running' : job.result ? 'done' : 'failed';
    const said = job.status === 'pending' ? t('В работе') : job.status === 'retry' ? t('Примерка не завершена') : job.result ? '' : t('Не вышло');
    return { id: job.id, title: coverLines(job.name, pieces, t('и'), job.garments).title || job.name,
      note: noteLine(said, formatLookDate(job.result?.updatedAt ?? job.createdAt, localeFor(lang))), state, pictureUri: job.result?.imageUri, current: job.id === current?.id };
  }), [jobs, items, lang, t, current?.id]);

  return (
    <View style={styles.room}>
      {current ? (
        <ExitStage key={current.id} job={current} jobs={jobs} items={items} modelUri={modelUri} visible={visible} onLooked={() => show(current)}
          onBack={() => setStageId(null)} plan={plan}
          onSupport={support ? (where, failure) => support({ screen: where, error: failure }) : undefined}
          // «Повторить» and the retry once the network is back: the same look sent again; a new try-on takes the stage.
          onRetry={job => resendTryOn({ store, job, items, modelUri, login, onJob: id => setStageId(id) }).then(sent => {
            if (!sent) { const present = job.itemIds.flatMap(id => items.filter(item => item.id === id)); if (present.length) setSelectedIds(present.map(item => item.id)); setStageId(null); }
          })}
          // The photo was refused: back at the chooser with the look's pieces chosen, the photo picker open.
          onReplacePhoto={job => {
            const present = job.itemIds.flatMap(id => items.filter(item => item.id === id));
            if (present.length) setSelectedIds(present.map(item => item.id));
            setStageId(null);
            askModel();
          }}
          // «Ещё вещь»: back at the chooser with this look's pieces chosen, to add one.
          onMore={() => {
            const present = current.itemIds.flatMap(id => items.filter(item => item.id === id));
            if (present.length) setSelectedIds(present.map(item => item.id));
            setStageId(null);
          }}
          // «Ещё раз»: the look's pieces go back into the picker and go to the dock with the choices it had: its setup step, or the try-on itself when there is nothing to choose.
          onRedo={job => {
            const present = job.itemIds.flatMap(id => items.filter(item => item.id === id));
            if (!present.length) return;
            setSelectedIds(present.map(item => item.id));
            const name = job.name === present.map(item => item.name).join(' + ') ? undefined : job.name;
            setTimeout(() => dock.prepare(present, { options: job.options, name, itemIds: job.itemIds }), SHEET_CLOSE_MS);
          }} />
      ) : (
        <Runway items={items} modelUri={modelUri} entries={pickEntries} selectedIds={selectedIds} tryOnLabel={tryOnLabel} layersHint={layersHint} hasHistory={jobs.length > 0}
          plan={plan} photoBlocked={photo.tier === 'blocking' ? photo.issue || 'person' : undefined}
          error={error ? t(error) : ''} onToggle={toggle} onClear={() => setSelectedIds([])} onChangePhoto={askModel} onAddPhoto={askModel} onTryOn={tryOn}
          onWardrobe={onWardrobe} onHistory={() => setExitsOpen(true)} />
      )}

      <ExitsSheet visible={exitsOpen} title={t('История примерок')} rows={exitRows} more={Math.max(0, jobs.length - exitRows.length)} onClose={() => setExitsOpen(false)}
        onPick={id => { setExitsOpen(false); const job = jobs.find(one => one.id === id); if (job) show(job); }}
        onAll={onOpenHistory ? () => { setExitsOpen(false); onOpenHistory(); } : undefined} />
      <PhotoSourcePicker visible={sourceOpen} onClose={() => setSourceOpen(false)} onSelect={source => { void pickModel(source); }} />
      {cropModal}
    </View>
  );
}

/**
 * «Примерка» before a try-on: the title and its two links, the whole wardrobe as squares to choose from (Chooser), and the
 * bar fixed over the tab bar: one plain line, «Очистить» and the one button. No photo: the button adds it (the grid can be
 * used meanwhile); nothing chosen: «Примерить» waits, dim, with the line saying what to choose.
 */
function Runway({ items, modelUri, entries, selectedIds, tryOnLabel, layersHint, hasHistory, error, plan, photoBlocked, onToggle, onClear, onChangePhoto, onAddPhoto, onTryOn, onWardrobe, onHistory }: {
  items: WardrobeItem[]; modelUri?: string; entries: PickItem[]; selectedIds: string[]; tryOnLabel: string; layersHint: boolean; hasHistory: boolean; error: string;
  /** The account's budget: «Осталось N» before spending, and the button dim once nothing is left. */
  plan?: Plan;
  /** The photo check's main problem when the photo cannot be tried on: the button becomes «Заменить фото». */
  photoBlocked?: string;
  onToggle: (item: WardrobeItem) => void; onClear: () => void; onChangePhoto: () => void; onAddPhoto: () => void; onTryOn: () => void;
  onWardrobe: () => void; onHistory: () => void;
}) {
  const t = useT();
  const c = useStageColors();
  const dock = useGenerationDock();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // The house lights stay low over the grid, and go down while the try-on window is up.
  useStageScene({ light: dock.windowUp ? 'none' : 'spot', floor: 0.32 });

  const count = selectedIds.length;
  // A narrow phone: the button says the count alone («Примерить · 5»), so it stays one line.
  const narrowBar = windowWidth < 360;
  const words = usePhotoWords();
  const spent = planExhausted(plan);
  const beta = plan?.kind === 'beta';
  // The beta's limit: the button asks for more try-ons (once a plan period), never stands dead.
  const more = useMoreTryons(spent ? plan : null, 'fitting');
  const moreNote = useMoreTryonsNote(more);
  const asked = more.status === 'sent' || more.status === 'queued';
  // «Осталось 23 из 25» before anything is spent: on the line over the button, with the time a try-on takes.
  const left = plan ? t('Осталось {left} из {total}', { left: plan.remaining, total: plan.credits }) : '';
  // The one button, and the one plain line over it.
  const action: { label: string; onPress: () => void; hint: string; disabled: boolean; busy?: boolean; icon?: typeof Check } = !modelUri ? { label: t('Добавить фото'), onPress: onAddPhoto, hint: t('Нужно фото в полный рост'), disabled: false }
    : photoBlocked ? { label: t('Сменить фото'), onPress: onChangePhoto, hint: noteJoin(t('Это фото не подходит'), words.reason(photoBlocked)), disabled: false }
    : !items.length ? { label: t('Добавить вещи'), onPress: onWardrobe, hint: t('Гардероб пока пуст'), disabled: false }
    : spent && more.status !== 'none' ? { label: asked ? (more.status === 'sent' ? t('Запрос отправлен') : t('Запрос сохранён')) : t('Запросить ещё примерки'),
      onPress: more.request, hint: asked ? moreNote : moreNote || t('На этот месяц примерки закончились'), disabled: asked, busy: more.status === 'sending', icon: asked ? Check : undefined }
    : spent ? { label: beta ? t('Лимит на месяц исчерпан') : t('Лимит на сегодня исчерпан'), onPress: onTryOn,
      hint: beta ? t('Напиши в поддержку, если нужно больше') : t('Новые примерки будут завтра'), disabled: true }
      : !count ? { label: t('Примерить'), onPress: onTryOn, hint: noteJoin(t('Выбери верх, низ, обувь или сумку'), windowHeight < 700 ? '' : left), disabled: true }
        // On a short phone the grid keeps the room the time would take; what to do is always said.
        : { label: narrowBar ? t('Примерить · {count}', { count }) : tryOnLabel, onPress: onTryOn, hint: noteJoin(layersHint ? t('До четырёх слоёв верха, в естественном порядке') : windowHeight < 700 ? '' : t('≈ 1 минута'), left), disabled: false };
  // On a narrow phone two links go under the title, so neither is squeezed; one keeps to the title's line. The «Помощь»
  // tag takes the row's right end: the links always go under the title then (as «Все вещи» in the wardrobe).
  const narrow = windowWidth < 360;
  const room = useHelpRoom();
  const linksBelow = room ? Boolean(modelUri) || hasHistory : narrow && Boolean(modelUri) && hasHistory;
  const links = (
    <View style={styles.links}>
      {modelUri ? <StageButton variant="link" label={t('Сменить фото')} onPress={onChangePhoto} /> : null}
      {hasHistory ? <StageButton variant="link" label={t('История')} accessibilityLabel={t('История примерок')} onPress={onHistory} /> : null}
    </View>
  );
  return (
    <View style={[styles.room, styles.gutter]}>
      {/* A moderate one-line title (26 pt): the two links beside it keep their room on a 390 pt phone. */}
      <StageTitle title={t('Примерка')} size={26} right={linksBelow ? undefined : links} style={{ paddingRight: room }} />
      {linksBelow ? <View style={styles.linksBelow}>{links}</View> : null}

      <Chooser entries={entries} selectedIds={selectedIds} onToggle={onToggle} empty={t('Гардероб пока пуст')}
        emptyAction={{ label: t('Добавить вещь'), onPress: onWardrobe }} />

      {/* The bar over the tab bar: what to do, then «Очистить» and the one button. */}
      <View style={[styles.bar, { borderTopColor: c.line }]}>
        {error ? <View style={styles.errorLine}><View style={[styles.dot, { backgroundColor: c.tally }]} /><Text style={[font('regular'), styles.errorText, { color: c.ink }]} numberOfLines={2}>{error}</Text></View> : null}
        {action.hint ? <Text style={[font('regular'), styles.hint, { color: c.soft }]} numberOfLines={2}>{action.hint}</Text> : null}
        <View style={styles.barRow}>
          {items.length && !(spent && more.status !== 'none') ? <StageButton variant="secondary" label={t('Очистить')} disabled={!count} onPress={onClear} compact={narrow} style={styles.clear} /> : null}
          <StageButton label={action.label} onPress={action.onPress} disabled={action.disabled} busy={action.busy} icon={action.icon} compact={narrow}
            // Asked for more: a state, not a dimmed button (as on the pass and the try-on's limit screen).
            variant={asked && action.icon ? 'secondary' : 'primary'} style={[styles.even, asked && action.icon ? styles.askedButton : null]}
            accessibilityHint={action.disabled ? action.hint : undefined} />
        </View>
      </View>
    </View>
  );
}

/**
 * A try-on on the runway, an exit. Running (and while its reveal plays) the lights are down: the generation status and
 * the one generation picture, its number in outline under it. Finished, a flash, and it stands on flash-grey: the result
 * large, its exit number huge rising over the photo's lower edge beside the caption, then what can be done with it.
 * Not finished, it gives the stage to its own screen (runway/FailureScreen): no internet, the server, the limit, the photo.
 */
function ExitStage({ job, jobs, items, modelUri, visible, plan, onBack, onMore, onRedo, onLooked, onRetry, onReplacePhoto, onSupport }: {
  job: TryOnJob; jobs: TryOnJob[]; items: WardrobeItem[]; modelUri?: string; visible: boolean; plan?: Plan;
  onBack: () => void; onMore: () => void; onRedo: (job: TryOnJob) => void; onLooked: () => void;
  onRetry: (job: TryOnJob) => Promise<void>; onReplacePhoto: (job: TryOnJob) => void;
  onSupport?: (screen: string, error?: string) => void;
}) {
  const t = useT();
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const theme = useStageColors();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { error, login } = useTryOnJobs();
  const dock = useGenerationDock();
  const current = job;
  const result = current.result;
  const busy = current.status === 'pending';
  const [after, setAfter] = useState(true);
  // «Before» is the very photo this look was made from; a look without it on record has no comparison rather than a wrong one.
  const beforeUri = result ? current.sourceUri : undefined;
  const showResult = Boolean(result && (after || !beforeUri));
  // 1 shows the try-on, 0 the person's own photo. A result that arrives stands at once (it comes up under the flash, never
  // through a cross-fade from the person's photo); only «До | После» moves between them.
  const fade = useRef(new Animated.Value(result ? 1 : 0)).current;
  useEffect(() => { setAfter(true); fade.stopAnimation(); fade.setValue(result ? 1 : 0); }, [result?.imageUri]);
  const compare = (next: boolean) => {
    setAfter(next);
    Animated.timing(fade, { toValue: next ? 1 : 0, duration: reduced ? 0 : 420, easing: Easing.bezier(0.2, 0.7, 0.2, 1), useNativeDriver: true }).start();
  };
  const [viewer, setViewer] = useState(false);
  // The picture itself only zooms: its actions stand under it.
  const zoom = () => { onLooked(); if (result) setViewer(true); };
  const gallery = useGallerySave(result?.imageUri);
  const favorite = useSaveLook(result ? lookFromJob(current) : null);
  const sharing = useShareChoice(login);
  const pieces = current.itemIds.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[];
  // A look that finished owes its reveal here until it has played, seen live or on coming back.
  const [revealPlayed, setRevealPlayed] = useState<string>();
  // The ledger settles as the reveal starts: from then on this keeps the placeholder in the frame until it has played.
  const [revealingId, setRevealingId] = useState<string>();
  const revealing = useRef<string | undefined>(undefined);
  const fieldOwed = Boolean(current && result && (revealingId === current.id || (revealPlayed !== current.id && revealLedger.owes(current.id, 'full'))));
  // The flash: once, when a reveal seen here has played.
  const [flashShot, setFlashShot] = useState(0);
  const phase: 'busy' | 'result' | 'failed' = busy || fieldOwed ? 'busy' : result ? 'result' : 'failed';
  const lit = phase === 'result';
  // A finished look fills the top right with its own controls (before/after, share, save): «Помощь» steps aside.
  useHideHelp(visible && lit && Boolean(result));
  // The house lights: down while it runs and reveals; then the flash leaves flash-grey (the show's whole backdrop; in the
  // studio a grey seamless over this screen, so the studio's tab bar keeps its light).
  useStageScene({ light: lit && theme.show && !dock.windowUp ? 'flash' : 'none' });
  const c: StageColors = lit ? stageColors(true) : theme;
  const frame = useFrameAspect(modelUri, result?.imageUri, busy);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const [rootHeight, setRootHeight] = useState(0);
  const photo = box && frame.aspect !== undefined ? fitRect(frame.aspect, box.width, box.height) : null;
  const photoTop = photo && box ? box.height - photo.height : 0;

  // Its exit number (stage/exits): a finished one's own, a running one the number it will take; a failed one has none.
  const exitNumber = jobNumber(jobs, current.id);
  const numberText = exitText(exitNumber, jobs);
  const numbered = exitNumber > 0;
  const maxDigits = Math.min(96, Math.round(windowWidth * 0.24));
  // The giant number is the result's signature: only on a finished look, over the photo's lower corner.
  const showNumber = numbered && lit;
  const place = exitPlacement(numberText, windowWidth, maxDigits, 0.3);
  // Without the number the caption stands at the content's edge.
  const captionLeft = showNumber ? place.captionLeft - EDGE : 0;
  const title = coverLines(current.name, pieces, t('и'), current.garments).title;
  const count = pieces.length || current.itemIds.length;
  const things = t(plural(count, lang, { one: '{count} вещь', few: '{count} вещи', many: '{count} вещей' }), { count });
  // One plain line under the name: how many pieces, and the day.
  const day = result ? new Date(result.updatedAt).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'long' }) : '';
  const note = phase === 'result' ? noteLine(things, day) : '';
  const narrow = windowWidth < 360;
  const message = gallery.message || (favorite.failed ? t('Не удалось сохранить образ. Проверь интернет и место на устройстве.') : null);
  const exitWords = numbered ? t('Образ {n}', { n: numberText }) : '';
  // «Примерить снова» is a new try-on: it asks first.
  const confirm = useConfirmTryOn();
  const redo = () => confirm.ask(pieces.map(item => item.name), () => onRedo(current));
  // A try-on that did not finish: its own screen (runway/FailureScreen), nothing of the run left on it.
  const reasonOf = useFailureReason();
  const [retrying, setRetrying] = useState(false);
  const kind = phase === 'failed' ? failureKind({ status: current.status, error: current.error, plan }) : null;
  const failureReason = kind ? reasonOf(kind, current.error, current.sourceUri || modelUri, plan) : '';
  const retry = () => { if (retrying) return; setRetrying(true); void onRetry(current).finally(() => setRetrying(false)); };

  return (
    <View style={styles.room} onLayout={event => { const next = Math.round(event.nativeEvent.layout.height); setRootHeight(value => (value === next ? value : next)); }}>
      {lit && !theme.show && rootHeight ? (
        <View pointerEvents="none" style={[styles.panel, { backgroundColor: STAGE.flashGrey }]}>
          <Image source={STAGE_IMAGES.flashGrey.source} resizeMode="stretch" fadeDuration={0}
            style={{ position: 'absolute', ...coverRect(STAGE_IMAGES.flashGrey, windowWidth, rootHeight + 12) }} />
        </View>
      ) : null}

      <View style={styles.exitHead}>
        <StageIconButton icon={X} label={t('К примерке')} onPress={onBack} light={lit ? 'show' : undefined} />
        {lit && result ? (
          <View style={styles.headRight}>
            {beforeUri ? <SegmentSwitch light="show" accessibilityLabel={t('До и после')} value={after ? 'after' : 'before'}
              onChange={value => compare(value === 'after')} options={[{ value: 'before', label: t('До') }, { value: 'after', label: t('После') }]} /> : null}
            <StageIconButton icon={Share2} light="show" label={t('Поделиться')} onPress={() => sharing.offer({ uri: result.imageUri, items: pieces, title: current.name })} />
            {gallery.status === 'saving' ? <View style={styles.iconSlot}><ActivityIndicator size="small" color={c.ink} /></View>
              : <StageIconButton icon={gallery.status === 'saved' ? Check : Download} light="show" onPress={() => { void gallery.save(); }}
                label={t(gallery.status === 'saved' ? 'Скачано' : 'Скачать')} />}
          </View>
        ) : null}
      </View>

      {/* The one generation status, over the picture while it runs and while its reveal plays, so the frame stays still. */}
      {phase === 'busy' ? <GenerationStatus label={tryOnLine(current.id, current.progress, t)} stage={current.progress?.stage} startedAt={current.createdAt} active={visible && !dock.windowUp} /> : null}

      {kind ? <View style={styles.failure}>
        <FailureScreen kind={kind} jobKey={current.id} photoUri={current.sourceUri || modelUri} plan={plan} reason={failureReason} active={visible && !dock.windowUp}
          retrying={retrying} onRetry={kind === 'server' || kind === 'busy' || kind === 'offline' ? retry : undefined}
          onReplacePhoto={kind === 'photo' ? () => onReplacePhoto(current) : undefined}
          onSupport={onSupport ? () => onSupport('tryon-runway', current.error) : undefined} />
      </View> : <>

      <View style={styles.stage} onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        setBox(value => (value && value.width === width && value.height === height ? value : { width, height }));
      }}>
        {photo ? (
          <View style={{ position: 'absolute', left: photo.x, top: photoTop, width: photo.width, height: photo.height, overflow: 'hidden' }}>
            {modelUri || beforeUri ? <Animated.Image source={{ uri: beforeUri || modelUri }} resizeMode="contain" accessibilityLabel={t('Фото для примерки')}
              style={{ position: 'absolute', left: 0, top: 0, width: photo.width, height: photo.height, opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                transform: [{ scale: reduced ? 1 : fade.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }] }} /> : null}
            {result ? <Animated.View pointerEvents={showResult ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade,
              transform: [{ scale: reduced ? 1 : fade.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1] }) }] }]}>
              <AppPressable feedback={false} accessibilityRole="imagebutton" accessibilityLabel={t('Открыть во весь экран')} onPress={zoom} style={StyleSheet.absoluteFill}>
                <Image source={{ uri: result.imageUri }} resizeMode="contain" style={{ width: photo.width, height: photo.height }} />
              </AppPressable>
            </Animated.View> : null}
            {/* The one generation picture, while it runs and until its reveal has played; then the frame's own layers, identical under it. */}
            {current && (busy || fieldOwed) ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <DevelopingImage key={current.id} revealKey={current.id} photoUri={current.progress?.previewUrl || modelUri || null} resultUri={result?.imageUri || null} developing={busy} isDark={isDark} startedAt={current.createdAt} stage={current.progress?.stage}
                garments={pieces.map(item => item.imageUri)} active={visible && !dock.windowUp} flashCut
                // The result decoded: the flash goes off and the look comes up under it (DevelopingImage holds until then).
                onRevealStart={() => { revealing.current = current.id; setRevealingId(current.id); setFlashShot(shot => shot + 1); successHaptic(); }}
                onRevealEnd={() => {
                  revealing.current = undefined;
                  setRevealPlayed(current.id); setRevealingId(undefined);
                }}>
                {result ? <Image source={{ uri: result.imageUri }} resizeMode="contain" style={StyleSheet.absoluteFill} /> : null}
              </DevelopingImage>
            </View> : null}
            {/* The shade the number's top stands on where it rises over the photo's lower-left corner. */}
            {showNumber && place.rise > 0 ? <Image pointerEvents="none" source={STAGE_IMAGES.shadeCornerBottomLeftDark.source} resizeMode="stretch" fadeDuration={0}
              style={[styles.layer, { left: -photo.x, top: photo.height - Math.round(place.rise * 3.4), width: Math.round(place.width * 1.55), height: Math.round(place.rise * 3.4) }]} /> : null}
          </View>
        ) : null}
      </View>

      {/* The caption: on a finished look the exit number huge at the left, rising over the photo's edge, the look's name and
          one plain line beside it; while it runs, only the name. */}
      <View style={[styles.caption, { minHeight: showNumber ? place.below + 6 : 0 }]} accessible accessibilityLabel={noteJoin(exitWords, title, note)}>
        {showNumber ? <ExitNumber value={numberText} height={maxDigits} maxWidth={windowWidth * 0.38} roll={false}
          color={c.ink} style={{ position: 'absolute', left: place.left - EDGE, top: place.top }} /> : null}
        <View style={[styles.captionText, { marginLeft: captionLeft }]}>
          <Text style={[font('semibold'), styles.title, narrow && styles.titleNarrow, { color: c.ink }]} numberOfLines={2}>{title}</Text>
          {note ? <Text style={[font('regular'), styles.note, { color: c.soft }]} numberOfLines={1}>{note}</Text> : null}
        </View>
      </View>

      {phase === 'busy' ? <StageButton variant="secondary" label={t('Открыть примерку')} onPress={() => dock.open(current.id)} style={styles.action} />
        : phase === 'result' && result ? (
          <View style={styles.resultActions}>
            <StageButton light="show" label={t(favorite.saved ? 'В избранном' : 'В избранное')} icon={Heart} busy={favorite.busy}
              variant={favorite.saved ? 'secondary' : 'primary'}
              accessibilityLabel={t(favorite.saved ? 'В избранном' : 'В избранное')} onPress={() => { void favorite.toggle(); }} />
            <View style={styles.pair}>
              <StageButton light="show" variant="secondary" label={t('Ещё вещь')} compact={narrow} style={styles.even} onPress={onMore} />
              <StageButton light="show" variant="secondary" label={t('Примерить снова')} disabled={!pieces.length} onPress={redo} compact={narrow} style={styles.even} />
            </View>
          </View>
        ) : null}
      </>}
      {lit && (message || gallery.note) ? (
        <Text accessibilityLiveRegion="polite" style={[font('regular'), styles.message, { color: message ? c.ink : c.soft }]} numberOfLines={2}>{message || gallery.note}</Text>
      ) : null}
      {error && !kind ? <Text style={[font('regular'), styles.message, { color: c.ink }]} numberOfLines={2}>{t(error)}</Text> : null}

      <PhotoViewer uri={viewer && result ? result.imageUri : null} onClose={() => setViewer(false)} />
      {sharing.sheet}
      {confirm.sheet}
      {/* The flash covers the whole screen, the status bar and the tab bar's ground too. */}
      <Flash fire={flashShot} style={{ top: -(insets.top + 12), bottom: -140, left: -EDGE, right: -EDGE }} />
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1 },
  // 20 pt gutters, as in Гардероб: the App's 16 and 4 more here.
  gutter: { paddingHorizontal: 4 },
  links: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  linksBelow: { marginTop: 2, marginBottom: 2 },
  // The stage runs edge to edge; it has a height because it is the one flexible child of a screen of fixed height.
  stage: { flex: 1, minHeight: 170, marginHorizontal: -EDGE, marginTop: 8 },
  layer: { position: 'absolute', left: 0, top: 0 },
  // The bar over the tab bar: a hairline, one line, «Очистить» and the one button.
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, paddingBottom: 4 },
  barRow: { flexDirection: 'row', gap: 10 },
  clear: { flex: 0.62 },
  hint: { fontSize: 14, lineHeight: 19, marginBottom: 10 },
  errorLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  errorText: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  panel: { position: 'absolute', top: -12, left: -EDGE, right: -EDGE, bottom: 0, overflow: 'hidden' },
  exitHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconSlot: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  caption: { flexDirection: 'row', marginTop: 0 },
  captionText: { flex: 1, minWidth: 0, gap: 4, paddingTop: 8 },
  title: { fontSize: 20, lineHeight: 25, letterSpacing: -0.3, flexShrink: 1 },
  titleNarrow: { fontSize: 18, lineHeight: 23 },
  note: { fontSize: 14, lineHeight: 19 },
  action: { marginTop: 12 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  resultActions: { gap: 8, marginTop: 12 },
  pair: { flexDirection: 'row', gap: 8 },
  even: { flex: 1 },
  askedButton: { opacity: 1 },
  message: { fontSize: 12, lineHeight: 16, marginTop: 6 },
  failure: { flex: 1, marginTop: 8 },
});
