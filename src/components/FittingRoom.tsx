import { usePhotoPicker } from './usePhotoPicker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, Check, Download, Heart, Share2, X } from 'lucide-react-native';
import { WardrobeItem } from '../data/mock';
import { useTheme } from '../constants/ThemeContext';
import { localeFor, useLanguage, useT } from '../constants/i18n';
import { AppPressable } from './AppPressable';
import { RADIUS, TYPE } from '../constants/theme';
import { display, font } from './kit/text';
import { useReducedMotion, SHEET_CLOSE_MS } from './kit/motion';
import { PhotoShade } from './kit/PhotoShade';
import { StylistLine, useResultStylist } from './kit/StylistLine';
import { useConfirmTryOn } from './kit/ConfirmTryOn';
import { Flash } from './kit/Flash';
import { Button } from './kit/Button';
import { IconButton } from './kit/IconButton';
import { ScreenTitle } from './kit/ScreenTitle';
import { AppPalette, usePalette } from './kit/palette';
import { useTryOnJobs } from './TryOnJobsContext';
import { useGenerationDock } from './GenerationDock';
import { formatLookDate } from '../domain/lookDate';
import { tryOnLine } from './tryon/statusLine';
import { FailureScreen, useFailureReason } from './tryon/FailureScreen';
import { resendTryOn } from './tryon/resend';
import { OnSupport, useSupport } from './tryon/support';
import { usePlan } from './beta/PlanContext';
import { useMoreTryons, useMoreTryonsNote } from './beta/MoreTryons';
import { useHelpRoom, useHideHelp } from './beta/HelpPill';
import { usePhotoCheckState, usePhotoWords } from './PhotoAdvice';
import { Plan, planExhausted, planLeft } from '../domain/plan';
import { failureKind } from '../domain/tryOnFailure';
import { DevelopingImage } from './studio/DevelopingImage';
import { DressingStage } from './studio/DressingStage';
import { lineSeed } from './studio/generationLines';
import { useFrameAspect } from './studio/useImageAspect';
import { fitRect } from './studio/imageFit';
import { revealLedger } from './studio/generationReveal';
import { successHaptic } from '../services/haptics';
import { useShareChoice } from './SharePoster';
import { PhotoSource, PhotoSourcePicker } from './PhotoSourcePicker';
import { coverLines, PhotoCompare, PhotoViewer, useGallerySave } from './ResultKit';
import { TryOnJob } from '../services/tryOnJobs';
import { lookFromJob } from '../domain/favorites';
import { useSaveLook } from './SaveLook';
import { tryOnSection } from '../domain/accessories';
import { toggleChoice, UPPER } from './tryon/choice';
import { usePickForMe } from './tryon/usePickForMe';
import { ChosenRow } from './tryon/ChosenRow';
import { Gender } from '../types/profile';
import { COLLECTION_SECTIONS, collectionOrder } from './wardrobe/collection';
import { plural } from '../domain/plural';
import { newestHere, openingExit, piecesLine } from './tryon/tryonScreen';
import { StartSteps } from './start/StartSteps';
import { Chooser, PickItem } from './tryon/Chooser';
import { HistoryRow, HistorySheet } from './tryon/HistorySheet';
import { SupportLink } from './beta/SupportLink';

/** Short sentences on one line; what is not known is left out. */
const say = (...parts: Array<string | undefined>) => parts.filter(Boolean).map(part => part!.replace(/[.。]$/, '')).join('. ');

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
  gender?: Gender;
};

/** The app's content inset (App: content paddingHorizontal): the stage and the numbers run past it to the screen's edges. */
const EDGE = 16;
/** The app's content top padding under the safe area (App: content paddingTop): a full-bleed result reaches past it. */
const SCREEN_TOP = 12;
/** The links' row under a full-bleed result's buttons: the photo may run under the buttons, shaded, never under the links. */
const LINK_ROW = 44;
/** How far above its caption a full-bleed result's shade starts. */
const SHADE_RISE = 90;
const NATIVE = Platform.OS !== 'web';

/**
 * «Примерка», kept plain. Before a try-on it is the garment chooser: the title with «Сменить фото» and «История», the
 * whole wardrobe as squares to tap (no photo of the person here: it is in Профиль), and the bar over the tab bar:
 * «Сбросить» and «Примерить · 3 вещи». A try-on in the stage: while it runs the lights go down and the one
 * generation view plays in the photo's place; when it lands, a flash, and the result stands full-bleed: the photo edge to
 * edge from the top of the screen, its name and one line on a soft shade at its foot, «В избранное» and «Скачать», and
 * the links «Ещё вещь» · «Примерить снова». No frame and no number.
 */
export function FittingRoom({ items, modelUri, onProfile, onModelChange, onWardrobe, onOpenHistory, initialItemId, initialItemIds, visible = true, onSupport, gender }: Props) {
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

  // The try-on in the stage (an exit), or none: the stage. A newly started try-on takes the stage, so its generation shows.
  const { jobs, ready, error, store, login } = useTryOnJobs();
  const support = useSupport(onSupport);
  // What is left of the account's try-ons, asked again each time the room comes on screen.
  const planApi = usePlan();
  const plan = planApi.plan ?? undefined;
  useEffect(() => { if (visible) planApi.refresh(); }, [visible, planApi.refresh]);
  // The photo in use, checked: a photo the try-on cannot use turns the bar's button into «Заменить фото».
  const photo = usePhotoCheckState(modelUri).verdict;
  const newestJob = newestHere(jobs);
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
  // A finished try-on brought onto the stage has been looked at: it no longer waits in the strip.
  const show = (job: TryOnJob) => {
    setStageId(job.id);
    if (job.result) dock.viewed(job.id);
  };
  // The look on the stage: the strip and the «ready» banner leave it alone.
  const inlineId = visible && current ? current.id : null;
  useEffect(() => { dock.showingInline(inlineId); return () => dock.showingInline(null); }, [inlineId, dock.showingInline]);

  // Stable while the wardrobe is unchanged, so a row redraws only when its own state does. The rules: tryon/choice.
  const toggle = useCallback((item: WardrobeItem) => { setSelectedIds(previous => toggleChoice(previous, item, items)); }, [items]);

  // The wardrobe in the collection's order (its sections as the wardrobe shows them), each with what the try-on can do.
  const collection = useMemo(() => collectionOrder(items, COLLECTION_SECTIONS), [items]);
  const pickEntries = useMemo<PickItem[]>(() => collection.map(item => {
    // A dress of the old «Платья» section counts as the one-piece top it is (domain/accessories).
    const supported = tryOnSection(item);
    return { item, disabled: !(supported && item.imageUri), status: !supported ? t('Примерка недоступна') : !item.imageUri ? t('Нет фото') : undefined };
  }), [collection, t]);
  // «Примерить · 3 вещи»: the button that sends the chosen ones, in the plural the count takes.
  const tryOnLabel = t(plural(selection.length, lang, { one: 'Примерить {count} вещь', few: 'Примерить {count} вещи', many: 'Примерить {count} вещей' }), { count: selection.length });
  const layersHint = selection.filter(item => UPPER.includes(item.section)).length > 1;

  const picker = usePickForMe({ items, selectedIds, login, gender, jobs, onPick: setSelectedIds });

  // The last try-ons of the durable journal, for «История» (the sheet «Недавние примерки»).
  const exitRows = useMemo<HistoryRow[]>(() => jobs.slice(0, 12).map(job => {
    const pieces = job.itemIds.flatMap(id => items.filter(item => item.id === id));
    const state = job.status === 'pending' ? 'running' : job.result ? 'done' : 'failed';
    const said = job.status === 'pending' ? t('В работе') : job.status === 'retry' ? t('Примерка не завершена') : job.result ? '' : t('Не вышло');
    return { id: job.id, title: coverLines(job.name, pieces, t('и'), job.garments).title || job.name,
      note: [said, formatLookDate(job.result?.updatedAt ?? job.createdAt, localeFor(lang))].filter(Boolean).join(', '), state, pictureUri: job.result?.imageUri, current: job.id === current?.id };
  }), [jobs, items, lang, t, current?.id]);

  return (
    <View style={styles.room}>
      {current ? (
        <TryOnView key={current.id} job={current} jobs={jobs} items={items} modelUri={modelUri} visible={visible} onLooked={() => show(current)}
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
        <FittingStart items={items} modelUri={modelUri} entries={pickEntries} selection={selection} picker={picker} tryOnLabel={tryOnLabel} layersHint={layersHint} hasHistory={jobs.length > 0}
          plan={plan} photoBlocked={photo.tier === 'blocking' ? photo.issue || 'person' : undefined}
          error={error ? t(error) : ''} onToggle={toggle} onClear={() => setSelectedIds([])} onChangePhoto={askModel} onAddPhoto={askModel} onTryOn={tryOn}
          onWardrobe={onWardrobe} onHistory={() => setExitsOpen(true)} />
      )}

      <HistorySheet visible={exitsOpen} title={t('История примерок')} rows={exitRows} more={Math.max(0, jobs.length - exitRows.length)} onClose={() => setExitsOpen(false)}
        onPick={id => { setExitsOpen(false); const job = jobs.find(one => one.id === id); if (job) show(job); }}
        onAll={onOpenHistory ? () => { setExitsOpen(false); onOpenHistory(); } : undefined} />
      <PhotoSourcePicker visible={sourceOpen} onClose={() => setSourceOpen(false)} onSelect={source => { void pickModel(source); }} />
      {cropModal}
    </View>
  );
}

/**
 * «Примерка» before a try-on: the title and its two links, the whole wardrobe as squares to choose from (Chooser), and the
 * bar fixed over the tab bar: what is chosen, one plain line, «Сбросить» and the one button. No photo: the button adds it
 * (the grid can be used meanwhile); nothing chosen: the button puts a look together («Подобрать за меня»).
 */
function FittingStart({ items, modelUri, entries, selection, picker, tryOnLabel, layersHint, hasHistory, error, plan, photoBlocked, onToggle, onClear, onChangePhoto, onAddPhoto, onTryOn, onWardrobe, onHistory }: {
  items: WardrobeItem[]; modelUri?: string; entries: PickItem[]; selection: WardrobeItem[]; tryOnLabel: string;
  /** «Подобрать за меня»: what it can do for the choice as it stands (usePickForMe). */
  picker: ReturnType<typeof usePickForMe>;
  layersHint: boolean; hasHistory: boolean; error: string;
  /** The account's budget: «Осталось N» before spending, and the button dim once nothing is left. */
  plan?: Plan;
  /** The photo check's main problem when the photo cannot be tried on: the button becomes «Заменить фото». */
  photoBlocked?: string;
  onToggle: (item: WardrobeItem) => void; onClear: () => void; onChangePhoto: () => void; onAddPhoto: () => void; onTryOn: () => void;
  onWardrobe: () => void; onHistory: () => void;
}) {
  const t = useT();
  const c = usePalette();
  const { lang } = useLanguage();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const selectedIds = useMemo(() => selection.map(item => item.id), [selection]);
  const count = selection.length;
  const short = windowHeight < 700;
  // The app was asked and found nothing to put together: the plain button again, until the choice changes.
  const [nothingFor, setNothingFor] = useState<string | null>(null);
  const choiceKey = selectedIds.join(',');
  const offer = nothingFor === choiceKey ? null : picker.kind;
  const pickForMe = () => { if (!picker.pick()) setNothingFor(choiceKey); };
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
  const left = plan ? planLeft(plan, t, lang) : '';
  // The one button, and the one plain line over it.
  const action: { label: string; onPress: () => void; hint: string; disabled: boolean; busy?: boolean; icon?: typeof Check } = !modelUri ? { label: t('Добавить фото'), onPress: onAddPhoto, hint: t('Нужно фото в полный рост'), disabled: false }
    : photoBlocked ? { label: t('Сменить фото'), onPress: onChangePhoto, hint: say(t('Это фото не подходит'), words.reason(photoBlocked)), disabled: false }
    : !items.length ? { label: t('Добавить вещи'), onPress: onWardrobe, hint: t('Гардероб пока пуст'), disabled: false }
    : spent && more.status !== 'none' ? { label: asked ? (more.status === 'sent' ? t('Запрос отправлен') : t('Запрос сохранён')) : t('Запросить ещё примерки'),
      onPress: more.request, hint: asked ? moreNote : moreNote || t('На этот месяц примерки закончились'), disabled: asked, busy: more.status === 'sending', icon: asked ? Check : undefined }
    : spent ? { label: beta ? t('Лимит на месяц исчерпан') : t('Лимит на сегодня исчерпан'), onPress: onTryOn,
      hint: beta ? t('Напиши в поддержку, если нужно больше') : t('Новые примерки будут завтра'), disabled: true }
      : !count && offer ? { label: t('Подобрать за меня'), onPress: pickForMe, hint: say(t('Отметь вещи или возьми готовый образ на сегодня'), windowHeight < 700 ? '' : left), disabled: false }
      : !count ? { label: t('Примерить'), onPress: onTryOn, hint: say(t('Выбери верх, низ, обувь или сумку'), windowHeight < 700 ? '' : left), disabled: true }
        // On a short phone the grid keeps the room the time would take; what to do is always said.
        : { label: narrowBar ? t('Примерить {count}', { count }) : tryOnLabel, onPress: onTryOn, hint: say(layersHint ? t('Образ в несколько слоёв считается за две.') : short ? '' : t('≈ 1 минута'), layersHint && short ? '' : left), disabled: false };
  const chosenRow = count > 0 && !spent;
  // On a narrow phone two links go under the title, so neither is squeezed; one keeps to the title's line. The «Поддержка»
  // tag takes the row's right end: the links always go under the title then (as «Все вещи» in the wardrobe).
  const narrow = windowWidth < 360;
  const room = useHelpRoom();
  const linksBelow = room ? Boolean(modelUri) || hasHistory : narrow && Boolean(modelUri) && hasHistory;
  const links = (
    <View style={styles.links}>
      {modelUri ? <Button variant="link" label={t('Сменить фото')} onPress={onChangePhoto} /> : null}
      {hasHistory ? <Button variant="link" label={t('История')} accessibilityLabel={t('История примерок')} onPress={onHistory} /> : null}
    </View>
  );
  return (
    <View style={[styles.room, styles.gutter]}>
      {/* The one title of every tab : the links go under it when the row has no room. */}
      <ScreenTitle title={t('Примерка')} right={linksBelow ? undefined : links} style={{ paddingRight: room }} />
      {linksBelow ? <View style={styles.linksBelow}>{links}</View> : null}

      {/* Nothing to choose from yet: the same three steps as on «Образ дня», each doing its thing at once. */}
      {!items.length ? <ScrollView showsVerticalScrollIndicator={false} style={styles.startScroll} contentContainerStyle={styles.startBody}>
        <Text style={[font('regular'), styles.startText, { color: c.soft }]}>{t('Здесь ты увидишь вещи на себе. Для этого нужно немного:')}</Text>
        <StartSteps items={items} modelUri={modelUri} />
      </ScrollView> : <>
      <Chooser entries={entries} selectedIds={selectedIds} onToggle={onToggle} empty={t('Гардероб пока пуст')}
        emptyAction={{ label: t('Добавить вещь'), onPress: onWardrobe }} />

      {/* The bar over the tab bar: what to do, then «Сбросить» and the one button. */}
      <View style={[styles.bar, { borderTopColor: c.line }]}>
        {error ? <View style={styles.errorLine}><AlertCircle size={15} strokeWidth={1.75} color={c.accent} /><Text style={[font('regular'), styles.errorText, { color: c.ink }]} numberOfLines={2}>{error}</Text></View> : null}
        {error ? <SupportLink error={error} screen="tryon-tab" /> : null}
        {/* What is chosen, in one place whatever category is open above; the app completes it or offers another look. */}
        {chosenRow ? <ChosenRow items={selection} thumbs={!short} note={action.hint} onRemove={onToggle}
          action={offer ? { label: t(offer === 'another' ? 'Другой вариант' : 'Дополнить образ'), onPress: pickForMe } : undefined} /> : null}
        {action.hint && !(chosenRow && short) ? <Text style={[font('regular'), styles.hint, { color: c.soft }]} numberOfLines={2}>{action.hint}</Text> : null}
        <View style={styles.barRow}>
          {count && !(spent && more.status !== 'none') ? <Button variant="secondary" label={t('Сбросить')} onPress={onClear} compact={narrow} style={styles.clear} /> : null}
          <Button label={action.label} onPress={action.onPress} disabled={action.disabled} busy={action.busy} icon={action.icon} compact={narrow}
            // Asked for more: a state, not a dimmed button (as on the pass and the try-on's limit screen).
            variant={asked && action.icon ? 'secondary' : 'primary'} style={[styles.even, asked && action.icon ? styles.askedButton : null]}
            accessibilityHint={action.disabled ? action.hint : undefined} />
        </View>
      </View>
      </>}
    </View>
  );
}

/**
 * A try-on on the stage. Running (and while its reveal plays) the lights are down: the generation status and the one
 * generation picture, its name under it. Finished, a flash, and it stands full-bleed (no frame, no number): the photo
 * edge to edge, the caption on a soft shade at its foot, then what can be done with it.
 * Not finished, it gives the stage to its own screen (tryon/FailureScreen): no internet, the server, the limit, the photo.
 */
function TryOnView({ job, jobs, items, modelUri, visible, plan, onBack, onMore, onRedo, onLooked, onRetry, onReplacePhoto, onSupport }: {
  job: TryOnJob; jobs: TryOnJob[]; items: WardrobeItem[]; modelUri?: string; visible: boolean; plan?: Plan;
  onBack: () => void; onMore: () => void; onRedo: (job: TryOnJob) => void; onLooked: () => void;
  onRetry: (job: TryOnJob) => Promise<void>; onReplacePhoto: (job: TryOnJob) => void;
  onSupport?: (screen: string, error?: string) => void;
}) {
  const t = useT();
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const theme = usePalette();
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
  // A finished look fills the top right with its own controls (before/after, share, save): «Поддержка» steps aside.
  useHideHelp(visible && lit && Boolean(result));
  // The house lights: down while it runs and reveals; a finished look stands full-bleed on its own ground (no flash-grey frame).
  const c: AppPalette = theme;
  const frame = useFrameAspect(modelUri, result?.imageUri, busy);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const [rootHeight, setRootHeight] = useState(0);
  const photo = box && frame.aspect !== undefined ? fitRect(frame.aspect, box.width, box.height) : null;
  const photoTop = photo && box ? box.height - photo.height : 0;

  // Its exit number (stage/exits) is said, never drawn: the result is the photo, no frame and no number on it.
  const title = coverLines(current.name, pieces, t('и'), current.garments).title;
  const count = pieces.length || current.itemIds.length;
  const things = t(plural(count, lang, { one: '{count} вещь', few: '{count} вещи', many: '{count} вещей' }), { count });
  // One plain line under the name: what it is made of, and the day («Рубашка, джинсы · 22 декабря»).
  const day = result ? new Date(result.updatedAt).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'long' }) : '';
  const note = phase === 'result' ? [pieces.length ? piecesLine(pieces.map(item => t(item.category || item.name))) : things, day].filter(Boolean).join('. ') : '';
  const narrow = windowWidth < 360;
  const message = gallery.message || (favorite.failed ? t('Не удалось сохранить образ. Проверь интернет и место на устройстве.') : null);
  // «Примерить снова» is a new try-on: it asks first.
  const confirm = useConfirmTryOn();
  const redo = () => confirm.ask(pieces.map(item => item.name), () => onRedo(current));
  // A try-on that did not finish: its own screen (tryon/FailureScreen), nothing of the run left on it.
  const reasonOf = useFailureReason();
  const [retrying, setRetrying] = useState(false);
  const kind = phase === 'failed' ? failureKind({ status: current.status, error: current.error, plan }) : null;
  const failureReason = kind ? reasonOf(kind, current.error, current.sourceUri || modelUri, plan) : '';
  const retry = () => { if (retrying) return; setRetrying(true); void onRetry(current).finally(() => setRetrying(false)); };

  // --- A finished look, full-bleed: the photo edge to edge from the top of the screen, a soft shade at its foot with the
  // name, one line (and the stylist's line when «Советы стилиста» is on), then «В избранное» and «Скачать», and the two
  // links «Ещё вещь» · «Примерить снова». Over the photo's top: ✕ and share, at the sides; «До | После» stands over the name.
  const bleed = phase === 'result' && Boolean(result);
  const layerTop = insets.top + SCREEN_TOP;
  const layerHeight = rootHeight + layerTop;
  const [chrome, setChrome] = useState(0);
  const rect = bleed && rootHeight && frame.aspect !== undefined ? fitRect(frame.aspect, windowWidth, Math.max(220, layerHeight - LINK_ROW)) : null;
  // The head stands clear of the status bar when the photo leaves the room for it over the caption: a tall one keeps to the top.
  const drop = rect && chrome ? Math.max(0, Math.min(insets.top, layerHeight - chrome - rect.height)) : 0;
  const photoBottom = rect ? drop + rect.height : 0;
  // The shade rises from the photo's foot to well above the caption; a short photo still fades into the ground.
  const shadeTop = rect ? Math.max(0, Math.min(photoBottom - 140, layerHeight - chrome - SHADE_RISE)) : 0;
  // The stylist's line: only from what the app knows about this look (its pieces, the weather already on the phone).
  const stylistFacts = useResultStylist(pieces, bleed);
  // A look that has just played its reveal here comes up softly to its full size; one opened later simply stands.
  const bloom = useRef(new Animated.Value(1)).current;
  const bloomed = useRef(false);
  useEffect(() => {
    if (!bleed || bloomed.current) return;
    bloomed.current = true;
    if (reduced || revealPlayed !== current.id) { bloom.setValue(1); return; }
    bloom.setValue(0);
    Animated.timing(bloom, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [bleed]);

  return (
    <View style={styles.room} onLayout={event => { const next = Math.round(event.nativeEvent.layout.height); setRootHeight(value => (value === next ? value : next)); }}>
      {bleed && result ? (
        <Animated.View style={[styles.bleed, { top: -layerTop, left: -EDGE, right: -EDGE, backgroundColor: c.ground, opacity: bloom }]}>
          {rect ? (
            <View style={{ position: 'absolute', left: rect.x, top: drop, width: rect.width, height: rect.height }}>
              {beforeUri ? <Animated.Image source={{ uri: beforeUri }} resizeMode="contain" accessibilityLabel={t('Фото для примерки')}
                style={{ position: 'absolute', left: 0, top: 0, width: rect.width, height: rect.height, opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }} /> : null}
              <Animated.View pointerEvents={showResult ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade }]}>
                <AppPressable feedback={false} accessibilityRole="imagebutton" accessibilityLabel={t('Открыть во весь экран')} onPress={zoom} style={StyleSheet.absoluteFill}>
                  <Image source={{ uri: result.imageUri }} resizeMode="contain" style={{ width: rect.width, height: rect.height }} />
                </AppPressable>
              </Animated.View>
            </View>
          ) : null}
          {/* The status bar reads over a light photo; the caption stands on the shade at the photo's foot. */}
          {drop ? <PhotoShade edge="top" strength={1.67} style={{ top: drop, height: 40 }} /> : <PhotoShade edge="top" style={{ top: 0, height: layerTop + 64 }} />}
          {rect ? <PhotoShade edge="bottom" style={{ top: shadeTop, height: Math.max(60, photoBottom - shadeTop) }} /> : null}

          <View pointerEvents="box-none" style={[styles.bleedHead, { top: layerTop }]}>
            <IconButton onPhoto icon={X} label={t('К примерке')} onPress={onBack} />
            <IconButton onPhoto icon={Share2} label={t('Поделиться')} onPress={() => sharing.offer({ uri: result.imageUri, items: pieces, title: current.name })} />
          </View>

          <View style={styles.bleedFoot} onLayout={event => { const next = Math.round(event.nativeEvent.layout.height); setChrome(value => (value === next ? value : next)); }}>
            {/* Over the caption, never over the face. */}
            {beforeUri ? <View style={styles.bleedCompare}><PhotoCompare before={!after} onChange={before => compare(!before)} /></View> : null}
            <View style={styles.bleedCaption} accessible accessibilityLabel={say(title, note)}>
              <Text style={[TYPE.title, display(title), narrow && styles.titleNarrow, { color: c.ink }]} numberOfLines={2}>{title}</Text>
              {message || gallery.note ? (
                <Text accessibilityLiveRegion="polite" style={[font('regular'), styles.bleedLine, { color: message ? c.ink : c.soft }]} numberOfLines={2}>{message || gallery.note}</Text>
              ) : note ? <Text style={[font('regular'), styles.bleedLine, { color: c.soft }]} numberOfLines={1}>{note}</Text> : null}
            </View>
            {message ? <SupportLink error={message} screen="tryon-tab" style={styles.bleedStylist} /> : <StylistLine facts={stylistFacts} style={styles.bleedStylist} />}
            <View style={styles.pair}>
              <Button label={t(favorite.saved ? 'В избранном' : 'В избранное')} icon={narrow ? undefined : Heart} marked={favorite.saved} busy={favorite.busy}
                variant={favorite.saved ? 'secondary' : 'primary'} compact={windowWidth < 390} style={styles.even}
                accessibilityLabel={t(favorite.saved ? 'В избранном' : 'В избранное')} onPress={() => { void favorite.toggle(); }} />
              <Button variant="secondary" label={t(gallery.status === 'saved' ? 'Скачано' : 'Скачать')} icon={narrow ? undefined : gallery.status === 'saved' ? Check : Download}
                busy={gallery.status === 'saving'} compact={windowWidth < 390} style={styles.even}
                accessibilityLabel={t(gallery.status === 'saved' ? 'Скачано' : 'Скачать')} onPress={() => { void gallery.save(); }} />
            </View>
            <View style={styles.bleedLinks}>
              <Button variant="link" label={t('Ещё вещь')} onPress={onMore} />
              <Button variant="link" label={t('Примерить снова')} disabled={!pieces.length} onPress={redo} />
            </View>
          </View>
        </Animated.View>
      ) : <>

      <View style={styles.exitHead}>
        <IconButton icon={X} label={t('К примерке')} onPress={onBack} />
      </View>

      {kind ? <View style={styles.failure}>
        <FailureScreen kind={kind} jobKey={current.id} photoUri={current.sourceUri || modelUri} plan={plan} reason={failureReason} active={visible && !dock.windowUp}
          retrying={retrying} onRetry={kind === 'server' || kind === 'busy' || kind === 'offline' ? retry : undefined}
          onReplacePhoto={kind === 'photo' ? () => onReplacePhoto(current) : undefined}
          onSupport={onSupport ? () => onSupport('tryon-tab', current.error) : undefined} />
      </View> : <>

      <View style={styles.stage} onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        setBox(value => (value && value.width === width && value.height === height ? value : { width, height }));
      }}>
        {photo ? (
          <View style={{ position: 'absolute', left: photo.x, top: photoTop, width: photo.width, height: photo.height, overflow: 'hidden', borderRadius: RADIUS.card, borderCurve: 'continuous' }}>
            {/* Not under the scene: its edge would show round the corners. */}
            {modelUri && !(current && (busy || fieldOwed)) ? <Image source={{ uri: modelUri }} resizeMode="contain" accessibilityLabel={t('Фото для примерки')}
              style={{ position: 'absolute', left: 0, top: 0, width: photo.width, height: photo.height }} /> : null}
            {/* The one generation picture, while it runs and until its reveal has played; then the frame's own layers, identical under it. */}
            {current && (busy || fieldOwed) ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <DevelopingImage key={current.id} revealKey={current.id} photoUri={current.progress?.previewUrl || modelUri || null} resultUri={result?.imageUri || null} developing={busy} isDark={isDark} startedAt={current.createdAt} stage={current.progress?.stage}
                stageless active={visible && !dock.windowUp} flashCut
                // The result decoded: the flash goes off and the look comes up under it (DevelopingImage holds until then).
                onRevealStart={() => { revealing.current = current.id; setRevealingId(current.id); setFlashShot(shot => shot + 1); successHaptic(); }}
                onRevealEnd={() => {
                  revealing.current = undefined;
                  setRevealPlayed(current.id); setRevealingId(undefined);
                }}>
                {result ? <Image source={{ uri: result.imageUri }} resizeMode="contain" style={StyleSheet.absoluteFill} /> : null}
              </DevelopingImage>
            </View> : null}
          </View>
        ) : null}
        {/* The scene runs to the screen's edges over the photo's frame, until the look stands revealed in it. */}
        {current && (busy || fieldOwed) && box ? <DressingStage width={box.width} height={box.height} isDark={isDark} garments={pieces} label={tryOnLine(current.id, current.progress, t)}
          stage={current.progress?.stage} startedAt={current.createdAt} jobKey={current.id} finished={!busy} running={visible && !dock.windowUp} reduced={reduced} seed={lineSeed(current.id)} gutter={EDGE} /> : null}
      </View>

      {/* While it runs: only the look's name, quiet: the stylist's phrase over it is the one headline. */}
      <View style={styles.caption} accessible accessibilityLabel={title}>
        <Text style={[font('regular'), styles.bleedLine, { color: c.soft }]} numberOfLines={1}>{title}</Text>
      </View>

      {phase === 'busy' ? <Button variant="secondary" label={t('Открыть примерку')} onPress={() => dock.open(current.id)} style={styles.action} /> : null}
      </>}
      {error && !kind ? <Text style={[font('regular'), styles.message, { color: c.ink }]} numberOfLines={2}>{t(error)}</Text> : null}
      {error && !kind ? <SupportLink error={t(error)} screen="tryon-tab" /> : null}
      </>}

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
  startScroll: { flex: 1, marginHorizontal: -20 },
  startBody: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24 },
  startText: { fontSize: 15, lineHeight: 21, marginBottom: 14 },
  linksBelow: { marginTop: 2, marginBottom: 2 },
  // The stage runs edge to edge; it has a height because it is the one flexible child of a screen of fixed height.
  stage: { flex: 1, minHeight: 170, marginHorizontal: -EDGE, marginTop: 8 },
  // The bar over the tab bar: a hairline, one line, «Сбросить» and the one button.
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, paddingBottom: 4 },
  barRow: { flexDirection: 'row', gap: 10 },
  clear: { flex: 0.62 },
  hint: { fontSize: 13, lineHeight: 18, marginBottom: 10 },
  errorLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  errorText: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  exitHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  caption: { flexDirection: 'row', marginTop: 0 },
  titleNarrow: { fontSize: 20, lineHeight: 25 },
  action: { marginTop: 12 },
  pair: { flexDirection: 'row', gap: 10 },
  even: { flex: 1 },
  askedButton: { opacity: 1 },
  message: { fontSize: 13, lineHeight: 18, marginTop: 6 },
  // The full-bleed result: past the content's insets to the screen's edges and top, down to the tab bar.
  bleed: { position: 'absolute', bottom: 0, overflow: 'hidden' },
  bleedHead: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  bleedFoot: { position: 'absolute', left: 20, right: 20, bottom: 0 },
  bleedCompare: { alignSelf: 'flex-start', marginBottom: 12 },
  bleedCaption: { gap: 4, marginBottom: 14 },
  bleedLine: { fontSize: 15, lineHeight: 20 },
  bleedStylist: { marginTop: -6, marginBottom: 14 },
  bleedLinks: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28, minHeight: LINK_ROW },
  failure: { flex: 1, marginTop: 8 }
});
