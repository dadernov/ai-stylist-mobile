import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ChevronUp, X } from 'lucide-react-native';
import { WardrobeItem } from '../data/mock';
import { useT } from '../constants/i18n';
import { useTheme } from '../constants/ThemeContext';
import { RADIUS, shadow } from '../constants/theme';
import { TryOnJob, tryOnContext } from '../services/tryOnJobs';
import { TuckMode } from '../services/ai';
import { GarmentOptions, piecesMissing, wearChoices } from '../domain/garmentOptions';
import { isRemoteUri, reanchorTryOnUri } from '../services/tryOnPhotos';
import { useShareChoice } from './SharePoster';
import { askReadyNotificationPermission, notifyLookReady } from '../services/readyNotification';
import { useTryOnJobs } from './TryOnJobsContext';
import { useAiConsent } from './AiConsentContext';
import { hasAiConsent } from '../services/aiConsent';
import { AppPressable } from './AppPressable';
import { GenerationStage, StagePage } from './GenerationStage';
import { FavoritesProvider, useFavorites } from './SaveLook';
import { lookFromJob } from '../domain/favorites';
import { accessorySlot, tryOnPiece, tryOnSection } from '../domain/accessories';
import { ReadyBanner } from './ReadyBanner';
import { coverLines } from './ResultKit';
import { useOverlay, useOverlayPlace } from './OverlayHost';
import { DevelopingImage } from './studio/DevelopingImage';
import { revealLedger } from './studio/generationReveal';
import { progressLedger, progressTarget, progressText } from './studio/generationProgress';
import { usePalette } from './kit/palette';
import { IconButton } from './kit/IconButton';
import { font } from './kit/text';
import { useReducedMotion, SHEET_CLOSE_MS } from './kit/motion';
import { tryOnLine } from './tryon/statusLine';
import { usePhotoCheckState } from './PhotoAdvice';
import { useFailureReason } from './tryon/FailureScreen';
import { PhotoSource, PhotoSourcePicker } from './PhotoSourcePicker';
import { usePhotoPicker } from './usePhotoPicker';
import { usePlan } from './beta/PlanContext';
import { resendTryOn } from './tryon/resend';
import { OnSupport, useSupport } from './tryon/support';
import { canStartOn, startsByItself } from '../domain/photoFitness';
import { planExhausted } from '../domain/plan';
import { failureKind } from '../domain/tryOnFailure';

/** A look about to be tried on: the window asks how to wear each garment, when there is something to choose. */
/** `missing`: asked for as a saved look some of whose pieces are gone; said on the step, and never started on the tap. */
type TryOnSetup = { items: WardrobeItem[]; context: string | null; fresh: boolean; options: GarmentOptions; name: string; missing?: boolean } & LookPlace;
/**
 * Where a try-on is shown once it starts. `inline`: on the screen that asked (the home's look of the day): the window does
 * not open over it, the try-on joins the dock (the screen keeps the strip off it with showingInline). `auto`: asked
 * for without a tap (the look of the day, beta): nothing is asked on the way (no consent window, no setup step, the wear
 * choices as they are by default) and if anything would need asking, nothing is sent. `onJob`: the try-on's id once it exists.
 */
type LookPlace = { inline?: boolean; auto?: boolean; onJob?: (id: string) => void };
/**
 * What a caller knows of the look beyond its garments. `itemIds`: the look's ids as saved (a favourite, a try-on of the
 * journal), passed by every caller that tries a saved look again, so the dock itself sees what is gone from the wardrobe.
 */
export type TryOnPreset = { options?: GarmentOptions; name?: string; itemIds?: string[]; missing?: boolean } & LookPlace;
type DockApi = {
  open: (jobId: string) => void;
  /**
   * Called from a «Примерить» the user tapped, never on its own: the try-on of these garments already running, else the
   * setup step when they can be worn more than one way (or something stands in the way), else the try-on itself, started by that tap.
   */
  prepare: (items: WardrobeItem[], preset?: TryOnPreset) => void;
  /** A finished look was looked at elsewhere (the recent try-ons): it leaves the strip. */
  viewed: (jobId: string) => void;
  /** The big window is up: what is under it is out of sight, its sweep pauses and its reveal waits. */
  windowUp: boolean;
  /** The look shown in full on the screen itself: the strip and the «ready» banner leave it alone. */
  showingInline: (id: string | null) => void;
  /** A garment taken out of the look on its setup step (its «−»): told to whoever holds a choice of garments. Returns the unsubscribe. */
  onSetupRemove: (listener: (itemId: string) => void) => () => void;
  /** The strip of a running try-on stands over the tab bar: the screens leave it useRunningRoom(). */
  stripUp: boolean;
};
const DockContext = createContext<DockApi>({ open: () => {}, prepare: () => {}, viewed: () => {}, windowUp: false, showingInline: () => {}, onSetupRemove: () => () => {}, stripUp: false });

/** Opens a try-on in the big generation window, or a new one at its setup step; closing leaves a running try-on in the dock. */
export const useGenerationDock = () => useContext(DockContext);

// A garment the try-on can put on: with a photo, of a section it dresses, an accessory only where it has a place.
const fits = (item: WardrobeItem) => Boolean(item.imageUri) && tryOnSection(item) && (item.section !== 'Аксессуары' || Boolean(accessorySlot(item)));
const resultOf = (job?: TryOnJob) => job?.status === 'succeeded' && job.result ? reanchorTryOnUri(job.result.imageUri) || job.result.imageUri : null;
const garmentsName = (items: { name: string }[]) => items.map(item => item.name).join(' + ');
const titleOf = (job: TryOnJob) => job.name || garmentsName(job.garments || []);
/** The look's name in words, as every screen says it: «Блуза и юбка», never «Блуза + Юбка». */
const lookTitle = (job: TryOnJob, items: WardrobeItem[], and: string) =>
  coverLines(job.name, items.filter(item => job.itemIds.includes(item.id)), and, job.garments).title || titleOf(job);

/**
 * Try-ons live above every screen: "Try on" opens the big window, the cross
 * folds it into a strip over the tab bar while the look keeps generating,
 * and several looks can run at once and be leafed through in the big window,
 * the first look first. The moment a look
 * is ready a green banner says so, wherever the user is.
 */
export function GenerationDockProvider({ items, modelUri, bottom, initialDocked, onModelChange, onSupport, children }: {
  items: WardrobeItem[]; modelUri?: string; bottom: number;
  /** The try-on of the first minute the user went on waiting for in the app. If it finished meanwhile it still shows here, ready to open. */
  initialDocked?: string;
  /** «Заменить фото» in the try-on window: the new person's photo, kept as the profile's (App). Without it the window cannot offer it. */
  onModelChange?: (uri: string) => void;
  /** «Написать в поддержку» in the window's error states; without it the app's own (beta/Support's useSupport). */
  onSupport?: OnSupport;
  children: ReactNode;
}) {
  const t = useT();
  const { jobs, store, login, ready: jobsReady, readOnly, error: journalError } = useTryOnJobs();
  const aiConsent = useAiConsent();
  const support = useSupport(onSupport);
  const failureReason = useFailureReason();
  // The photo check of the photo in use and the account's budget: a try-on never starts on a photo the try-on cannot use,
  // nor past the limit; a clean photo with nothing to choose starts on the tap, anything else opens the step to say why.
  const photo = usePhotoCheckState(modelUri).verdict;
  const photoRef = useRef(photo);
  photoRef.current = photo;
  // Try-ons in the dock, the first started first; a finished one stays until it is seen.
  const [docked, setDocked] = useState<string[]>(() => initialDocked ? [initialDocked] : []);
  // The big window: leafing through the docked try-ons, on `initialPage` when it opens.
  const [windowOpen, setWindowOpen] = useState(false);
  const [initialPage, setInitialPage] = useState(0);
  const [visibleId, setVisibleId] = useState<string | null>(null);
  const [scrollTo, setScrollTo] = useState<{ page: number; at: number } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // The look being prepared in the window, before its try-on exists.
  const [setup, setSetup] = useState<TryOnSetup | null>(null);
  const [starting, setStarting] = useState(false);
  // One window for setup and try-ons: the key changes only when a new window opens.
  const [windowKey, setWindowKey] = useState(0);
  const planApi = usePlan();
  const plan = planApi.plan ?? undefined;
  const refreshPlan = planApi.refresh;
  // Each new window asks the server again what is left.
  useEffect(() => { if (windowKey) refreshPlan(); }, [windowKey, refreshPlan]);
  const planRef = useRef(plan);
  planRef.current = plan;
  const [ready, setReady] = useState<{ id: string; title: string; uri: string | null; at: number } | null>(null);
  // When this app session first saw each try-on running, for the progress bar and the timer.
  const startedAt = useRef<Record<string, number>>({});
  for (const job of jobs) {
    // Seen running in this session: its reveal is owed, wherever the user is when it finishes.
    if (job.status === 'pending') { startedAt.current[job.id] ??= Date.now(); revealLedger.track(job.id); }
    else delete startedAt.current[job.id];
  }
  // Finished looks the user has looked at in the window: they leave the dock when it closes.
  const seen = useRef(new Set<string>());

  const dock = useCallback((id: string) => setDocked(previous => previous.includes(id) ? previous : [...previous, id]), []);
  const openWindow = useCallback((page: number | string) => {
    setSetup(null);
    setActionError(null);
    setInitialPage(typeof page === 'number' ? page : -1);
    setVisibleId(typeof page === 'string' ? page : null);
    setWindowOpen(true);
  }, []);
  // The same try-on when its id came only after the app had opened.
  useEffect(() => { if (initialDocked) dock(initialDocked); }, [initialDocked, dock]);
  const open = useCallback((id: string) => {
    setWindowKey(key => key + 1);
    dock(id);
    openWindow(id);
  }, [dock, openWindow]);
  // A try-on that just started joins the dock at the end; the window shows the first look, the new one a swipe away.
  const started = useCallback((id: string) => {
    dock(id);
    openWindow(0);
  }, [dock, openWindow]);
  // A tap still on its way (the consent, the look's fingerprint): a second one is dropped rather than sending the look twice.
  // Once the job exists, the journal answers a repeat with the running try-on.
  const asking = useRef(false);
  // The latest `begin`, for the stable `prepare`: it reads the photo and the journal of this render.
  const beginRef = useRef<(look: TryOnSetup) => Promise<void>>(async () => {});
  const prepare = useCallback((chosen: WardrobeItem[], preset?: TryOnPreset) => {
    if (asking.current) return;
    asking.current = true;
    // A dress from the old «Платья» section goes on as the one-piece top it is (domain/accessories tryOnPiece).
    const garments = chosen.map(tryOnPiece);
    void (async () => {
      try {
        // Asked before the window, not from its button: iOS would not show a window opened beside it, and the button would wait for ever.
        const asked = !(await hasAiConsent(login));
        // Started by itself: the consent is never asked for on the way.
        if (preset?.auto && asked) return;
        if (!(await aiConsent.ensure())) return;
        // The closing consent window is out of the way first: iOS takes down one modal at a time.
        if (asked) await new Promise(resolve => setTimeout(resolve, 400));
        const context = await tryOnContext(modelUri || '', garments).catch(() => null);
        const known = store.getSnapshot().jobs.filter(job => job.context === context);
        const running = known.find(job => job.status === 'pending');
        if (running) {
          if (preset?.inline) { dock(running.id); preset.onJob?.(running.id); } else open(running.id);
          return;
        }
        setWindowKey(key => key + 1);
        setWindowOpen(false);
        setActionError(null);
        // Tried on before: the server is asked for a new variant, not the layers it kept.
        // Pieces gone since the look was saved: the step shows what is left, without the old name, and waits for its button.
        const missing = Boolean(preset?.missing) || piecesMissing(preset?.itemIds, garments);
        await beginRef.current({ items: garments, context, fresh: known.some(job => job.status === 'succeeded'), options: preset?.options || {},
          name: missing ? '' : preset?.name || '', missing, inline: preset?.inline, auto: preset?.auto, onJob: preset?.onJob });
      } finally {
        asking.current = false;
      }
    })();
  }, [modelUri, store, open, dock, aiConsent.ensure, login]);
  // A try-on that finished while the app slept is fetched as it wakes.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') for (const job of store.getSnapshot().jobs) if (job.status === 'retry') void store.poll(job);
    });
    return () => subscription.remove();
  }, [store]);
  const viewed = useCallback((id: string) => { revealLedger.forget(id); setDocked(previous => previous.filter(current => current !== id)); }, []);
  const windowUp = windowOpen || Boolean(setup);
  const [inlineId, setInlineId] = useState<string | null>(null);
  const inlineRef = useRef<string | null>(null);
  const showingInline = useCallback((id: string | null) => { inlineRef.current = id; setInlineId(id); }, []);
  const removeListeners = useRef(new Set<(itemId: string) => void>());
  const onSetupRemove = useCallback((listener: (itemId: string) => void) => {
    removeListeners.current.add(listener);
    return () => { removeListeners.current.delete(listener); };
  }, []);
  const byId = new Map(jobs.map(job => [job.id, job]));
  const dockJobs = docked.map(id => byId.get(id)).filter(Boolean) as TryOnJob[];
  const stripUp = dockJobs.some(job => job.id !== inlineId);
  const api = useMemo(() => ({ open, prepare, viewed, windowUp, showingInline, onSetupRemove, stripUp }), [open, prepare, viewed, windowUp, showingInline, onSetupRemove, stripUp]);
  // A page asked for by its look (the strip, "Open the generation") becomes a number once the look is docked.
  const firstPage = initialPage >= 0 ? initialPage : Math.max(0, dockJobs.findIndex(job => job.id === visibleId));
  // The page on screen: named by a swipe or a look, else the first the window opened on.
  const shownId = visibleId || dockJobs[firstPage]?.id || null;
  const visibleJob = shownId ? byId.get(shownId) : undefined;
  useEffect(() => {
    if (windowOpen && visibleJob && visibleJob.status !== 'pending') seen.current.add(visibleJob.id);
  }, [windowOpen, visibleJob?.id, visibleJob?.status]);

  // "The look is ready" the moment a running try-on's picture is in.
  const lastStatus = useRef(new Map<string, TryOnJob['status']>());
  useEffect(() => {
    for (const job of jobs) {
      const before = lastStatus.current.get(job.id);
      lastStatus.current.set(job.id, job.status);
      // A try-on started, finished or was refused: the server's count of what is left has moved.
      if (before && before !== job.status) refreshPlan();
      const uri = resultOf(job);
      if (before !== 'pending' || job.status !== 'succeeded' || !uri) continue;
      void notifyLookReady(t('Образ готов'), t('Загляни посмотреть, как получилось.'));
      // It is revealing right there on the screen: nothing lands on top of that moment.
      if (inlineRef.current === job.id) continue;
      const show = () => setReady({ id: job.id, title: lookTitle(job, items, t('и')), uri, at: Date.now() });
      if (isRemoteUri(uri)) void Image.prefetch(uri).catch(() => false).then(show); else show();
    }
  }, [jobs]);

  const close = () => {
    setSetup(null);
    setWindowOpen(false);
    // Finished looks the user has seen leave the dock; running ones and those not seen yet stay there.
    const done = new Set([...seen.current].filter(id => byId.get(id)?.status !== 'pending'));
    seen.current.clear();
    setDocked(previous => previous.filter(id => !done.has(id)));
  };
  const dismiss = (id: string) => setDocked(previous => previous.filter(current => current !== id));
  const focus = (id: string) => {
    const page = dockJobs.findIndex(job => job.id === id);
    if (windowOpen && page >= 0) setScrollTo({ page, at: Date.now() });
    // Over the setup step the finished look opens in its place (the setup's choices are not lost: «Ещё вариант» brings
    // them back); only while a try-on is being started from it does the tap wait for that one.
    else if (!starting) open(id);
  };

  // What stands in the way of a look, said on its setup step: the button there stays dim until it is solved.
  const warningsOf = (look: TryOnSetup) => [
    // No photo: the step's own button adds it (GenerationStage's gate), nothing to say here.
    look.missing ? t('Некоторых вещей из этого образа уже нет в гардеробе.') : null,
    !look.items.some(fits) ? t('Выбери вещь с фото для примерки.') : null,
    look.items.some(item => !item.imageUri) ? t('Вещи без фото не участвуют в примерке.') : null,
    look.items.some(item => item.imageUri && !fits(item)) ? t('Эту вещь пока нельзя примерить.') : null
  ].filter(Boolean) as string[];
  const canSend = (look: TryOnSetup) => Boolean(modelUri && look.context && jobsReady && !readOnly && look.items.some(fits)
    && canStartOn(photoRef.current) && !planExhausted(planRef.current));

  // Sends the look; the window turns into its try-on the moment the job exists. Settles then, or with false when it could
  // not be sent (the error is set): the rest of the upload goes on in the journal, which keeps its own errors.
  const send = (look: TryOnSetup) => new Promise<boolean>(resolve => {
    if (!modelUri || !look.context) { resolve(false); return; }
    void askReadyNotificationPermission(t('Готовые образы'));
    setActionError(null);
    const base = look.items.find(item => item.section === 'Верх' && item.imageUri);
    const tuckMode: TuckMode = (base && look.options[base.id]?.tuck) || 'auto';
    store.start({ modelUri, items: look.items, context: look.context, tuckMode, quality: 'quality', fresh: look.fresh,
      options: look.options, name: look.name.trim() || undefined, home: look.inline, onJob: id => {
        look.onJob?.(id);
        // Shown in place by the screen that asked: the step closes, the window stays shut, the dock keeps it.
        if (look.inline) { dock(id); setSetup(null); } else started(id);
        resolve(true);
      } })
      .then(() => resolve(true), (error: any) => {
        setActionError(error?.message ? t(String(error.message)) : t('Примерка не получилась. Попробуй ещё раз.'));
        resolve(false);
      });
  });
  // Nothing to choose and nothing in the way: the tap that asked for the try-on starts it, and the window opens on it.
  // Otherwise the setup step opens, also to say what went wrong.
  const begin = async (look: TryOnSetup) => {
    // By itself: sent only when nothing would need asking (a warning about the photo is no stop, as on the first run).
    if (look.auto) {
      if (!warningsOf(look).length && canSend(look) && startsByItself(photoRef.current, { warningsToo: true })) await send(look);
      return;
    }
    if (!wearChoices(look.items).length && !warningsOf(look).length && canSend(look) && startsByItself(photoRef.current) && await send(look)) return;
    setSetup(look);
  };
  beginRef.current = begin;

  // "Another variant": the same look again, with the choices of this one, in the same window.
  const again = async (job: TryOnJob) => {
    if (asking.current) return;
    const garments = job.itemIds.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[];
    if (!modelUri || !garments.length || garments.length !== job.itemIds.length) {
      setActionError(t('Некоторых вещей из этого образа уже нет в гардеробе.')); return;
    }
    asking.current = true;
    try {
      const context = await tryOnContext(modelUri, garments);
      // Consent withdrawn meanwhile is asked for again from the step's button, which steps aside for it.
      const consented = await hasAiConsent(login);
      // The look leaves the dock and its new try-on joins it in one go: the window never stands empty in between.
      if (job.status !== 'pending') dismiss(job.id);
      setActionError(null);
      // A finished look asks for a new variant; a failed one is simply sent again.
      const look = { items: garments, context, fresh: job.status === 'succeeded', options: job.options || {}, name: job.name === garmentsName(garments) ? '' : job.name };
      if (consented) await begin(look); else setSetup(look);
    } finally {
      asking.current = false;
    }
  };

  const generate = async () => {
    if (!setup || !setup.context || !modelUri || starting || !canSend(setup)) return;
    // Withdrawn since the step opened: the consent window can't show beside this one, so it steps aside and comes back after the answer.
    if (!(await hasAiConsent(login))) {
      const { items: garments, options, name, missing, inline, onJob } = setup;
      setSetup(null);
      setTimeout(() => prepare(garments, { options, name, missing, inline, onJob }), SHEET_CLOSE_MS);
      return;
    }
    setStarting(true);
    try {
      // The window stays and turns into the try-ons the moment the job exists.
      await send(setup);
    } finally {
      setStarting(false);
    }
  };

  // A garment taken out on the setup step («−»): the step goes on with the rest, its fingerprint worked out again before
  // its button can send it (the button stays dim meanwhile); the last one taken out closes the step. Nothing is sent here.
  const removeFromSetup = (id: string) => {
    const look = setup;
    if (!look || starting) return;
    const rest = look.items.filter(item => item.id !== id);
    removeListeners.current.forEach(listener => listener(id));
    if (!rest.length) { close(); return; }
    const { [id]: _gone, ...options } = look.options;
    setSetup({ ...look, items: rest, options, context: null, fresh: false, name: '' });
    const same = (current: TryOnSetup) => current.items.length === rest.length && current.items.every((item, at) => item.id === rest[at].id);
    void tryOnContext(modelUri || '', rest).catch(() => null).then(context => {
      const fresh = Boolean(context) && store.getSnapshot().jobs.some(job => job.context === context && job.status === 'succeeded');
      setSetup(current => (current && same(current) ? { ...current, context, fresh } : current));
    });
  };

  // «Заменить фото»: the window steps aside, the photo picker opens, and with the new photo the same look comes back to its
  // step, checked again. Cancelled, nothing comes back.
  const { pickPhoto, cropModal } = usePhotoPicker();
  const [sourceOpen, setSourceOpen] = useState(false);
  const afterPhoto = useRef<{ items: WardrobeItem[]; preset: TryOnPreset } | null>(null);
  const replacePhoto = (garments: WardrobeItem[], preset: TryOnPreset = {}) => {
    afterPhoto.current = { items: garments, preset };
    close();
    setTimeout(() => setSourceOpen(true), SHEET_CLOSE_MS);
  };
  const picking = useRef(false);
  const pickModel = async (source: PhotoSource) => {
    picking.current = true;
    try {
      const uri = await pickPhoto(source);
      if (uri && onModelChange) onModelChange(uri); else afterPhoto.current = null;
    } finally { picking.current = false; }
  };
  // The source sheet closed without a choice (its choice arrives after it closes, on iOS once it has faded): nothing comes back.
  const closeSource = () => {
    setSourceOpen(false);
    setTimeout(() => { if (!picking.current) afterPhoto.current = null; }, 1500);
  };
  useEffect(() => {
    const next = afterPhoto.current;
    if (!next || !modelUri) return;
    afterPhoto.current = null;
    setTimeout(() => prepare(next.items, next.preset), SHEET_CLOSE_MS);
  }, [modelUri]);

  // «Повторить» and the automatic retry once the network is back: the same look sent again as it was, in the same window.
  const [retrying, setRetrying] = useState<string[]>([]);
  const retry = async (job: TryOnJob) => {
    if (retrying.includes(job.id)) return;
    setRetrying(previous => [...previous, job.id]);
    setActionError(null);
    try {
      const sent = await resendTryOn({ store, job, items, modelUri, login, onJob: id => {
        if (id === job.id) return;
        setDocked(previous => [...previous.filter(one => one !== job.id && one !== id), id]);
        setVisibleId(id);
      } });
      // Garments gone or the consent withdrawn: the step says what is in the way.
      if (!sent) void again(job);
    } finally {
      setRetrying(previous => previous.filter(id => id !== job.id));
    }
  };

  const sharing = useShareChoice(login);
  // The root outlet draws the window above the favourites' provider: they are handed on to it.
  const favorites = useFavorites();
  // The share sheet lives in the window: a request left behind would pop up when the window next opens.
  const showsPages = windowOpen && !setup;
  useEffect(() => { if (!showsPages) sharing.clear(); }, [showsPages]);
  const pageOf = (job: TryOnJob): StagePage => {
    const failed = job.status === 'failed' || job.status === 'retry';
    return {
      key: job.id,
      title: titleOf(job),
      busy: job.status === 'pending',
      busyLabel: tryOnLine(job.id, job.progress, t),
      stage: job.progress?.stage,
      items: job.itemIds.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[],
      sourceUri: job.sourceUri || null,
      startedAt: job.createdAt,
      photoUri: job.progress?.previewUrl || modelUri || null,
      resultUri: resultOf(job),
      error: (job.id === shownId && actionError) || (failed ? t(job.error || 'Примерка не получилась. Попробуй ещё раз.') : null),
      warning: job.result?.warning ? job.result.warning.split(' · ').map(part => t(part)).join(' ') : null,
      favorite: job.result && job.status !== 'pending' ? lookFromJob(job) : null,
      onCheck: job.status === 'retry' ? () => { void store.poll(job); } : undefined,
      onShare: () => { const uri = resultOf(job); if (uri) sharing.offer({ uri, title: titleOf(job), items: job.itemIds.flatMap(id => items.filter(item => item.id === id)) }); },
      onRegenerate: () => { void again(job); },
      failure: failed ? failureOf(job) : undefined,
    };
  };
  // A try-on that did not finish, as its own screen: what happened (domain/tryOnFailure) and the one thing to do.
  const failureOf = (job: TryOnJob) => {
    const kind = failureKind({ status: job.status, error: job.error, plan });
    const garments = job.itemIds.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[];
    const reason = failureReason(kind, job.error, job.sourceUri || modelUri, plan);
    return {
      kind, reason, plan, photoUri: job.sourceUri || modelUri || null, retrying: retrying.includes(job.id),
      onRetry: kind === 'server' || kind === 'busy' || kind === 'offline' ? () => { void retry(job); } : undefined,
      onReplacePhoto: kind === 'photo' && onModelChange && garments.length ? () => replacePhoto(garments, { options: job.options, itemIds: job.itemIds }) : undefined,
      onSupport: support ? () => support({ screen: 'tryon-window', error: job.error }) : undefined,
    };
  };
  const banner = ready ? (
    <ReadyBanner key={ready.at} title={ready.title} imageUri={ready.uri} onPress={() => focus(ready.id)} onHide={() => setReady(null)} />
  ) : null;
  // The window opens over the sheet the try-on was started from (OverlayHost):
  // drawn at the app root it would never show on iOS while that sheet is up.
  const setupName = setup ? garmentsName(setup.items) : '';
  const stage = setup ? (
    <FavoritesProvider value={favorites}><GenerationStage
      key={windowKey}
      pages={[]}
      onClose={close}
      banner={banner}
      setup={{ title: setupName, photoUri: modelUri, items: setup.items, options: setup.options, starting, error: actionError || (journalError ? t(journalError) : null),
        // What stands in the way is said here: the button below stays dim until it is solved.
        warnings: warningsOf(setup),
        canGenerate: canSend(setup),
        photo, plan,
        onReplacePhoto: onModelChange ? () => replacePhoto(setup.items, { options: setup.options, name: setup.name || undefined, missing: setup.missing }) : undefined,
        onSupport: support ? () => support({ screen: 'tryon-sheet', error: 'limit' }) : undefined,
        onOptions: options => setSetup(current => current && { ...current, options }), onGenerate: () => { void generate(); },
        onRemove: removeFromSetup }}
    /></FavoritesProvider>
  ) : windowOpen && dockJobs.length ? (
    <FavoritesProvider value={favorites}><GenerationStage
      key={windowKey}
      pages={dockJobs.map(pageOf)}
      initialPage={firstPage}
      scrollTo={scrollTo}
      onPageChange={page => { setVisibleId(dockJobs[page]?.id || null); setActionError(null); }}
      onClose={close}
      // Inside the window's modal, as the banner: iOS shows a sheet only from the screen on top.
      banner={<>{banner}{sharing.sheet}</>}
    /></FavoritesProvider>
  ) : null;
  const inline = useOverlay('generation-stage', stage);
  // The folded window: a strip over the tab bar, on every screen but the one that shows the try-on itself.
  const miniJobs = dockJobs.filter(job => job.id !== inlineId);
  const mini = miniJobs.length > 0 && !stage ? (
    <RunningStrip jobs={miniJobs} items={items} bottom={bottom} modelUri={modelUri} startedAt={startedAt.current} onOpen={id => open(id)} onDismiss={dismiss} />
  ) : null;
  const miniInline = useOverlay('generation-mini', mini);
  // Over the screens the banner comes through the overlay host too; over the window, inside it.
  const toast = stage ? null : banner;
  const toastInline = useOverlay('generation-ready', toast);
  return (
    <DockContext.Provider value={api}>
      {children}
      {miniInline ? mini : null}
      {inline ? stage : null}
      {toastInline ? toast : null}
      <PhotoSourcePicker visible={sourceOpen} onClose={closeSource} onSelect={source => { void pickModel(source); }} />
      {cropModal}
    </DockContext.Provider>
  );
}

/** The room the strip takes over the tab bar, its gap included: the app keeps it clear while the strip is up (App.tsx). */
const STRIP_ROOM = 72;
/** On a short phone the strip is one line: the screens' own buttons need the height more. */
const STRIP_ROOM_SHORT = 48;
const SHORT_WINDOW = 700;

/** The room the screens leave over the tab bar for the strip: none while there is none. */
export function useRunningRoom() {
  const { stripUp } = useGenerationDock();
  const { height } = useWindowDimensions();
  return !stripUp ? 0 : height < SHORT_WINDOW ? STRIP_ROOM_SHORT : STRIP_ROOM;
}

/**
 * The try-on running while the person is elsewhere: a strip over the tab bar, the whole width, never over a screen's own
 * buttons (the app gives it its own room). The person's photo (the look once it is in), what is happening in the same words
 * as everywhere, how far it is; a tap opens the window. Several at once: the one still running leads, the count beside it.
 * Over a sheet it is not drawn: a sheet's buttons stand where it would, and «Образ готов» comes up over the sheet anyway.
 */
function RunningStrip({ jobs, items, bottom, modelUri, startedAt, onOpen, onDismiss }: {
  jobs: TryOnJob[]; items: WardrobeItem[]; bottom: number; modelUri?: string; startedAt: Record<string, number>;
  onOpen: (id: string) => void; onDismiss: (id: string) => void;
}) {
  const t = useT();
  const { isDark } = useTheme();
  const c = usePalette();
  const reduced = useReducedMotion();
  const covered = useOverlayPlace() !== 'root';
  const short = useWindowDimensions().height < SHORT_WINDOW;
  const appear = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) appear.setValue(1);
    else Animated.spring(appear, { toValue: 1, damping: 18, stiffness: 190, mass: 0.8, useNativeDriver: true }).start();
  }, [appear, reduced]);
  const job = jobs.find(one => one.status === 'pending') || jobs[jobs.length - 1];
  const pending = job.status === 'pending';
  const result = resultOf(job);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pending]);
  if (covered) return null;
  const elapsed = Math.max(0, (now - (startedAt[job.id] || job.createdAt)) / 1000);
  // The same number as on the big window's picture: one ledger for the try-on, it never goes back.
  const percent = pending ? progressText(progressLedger.advance(job.id, progressTarget(elapsed, job.progress?.stage), now), false) : 100;
  const name = lookTitle(job, items, t('и'));
  const others = jobs.length - 1;
  const line = pending ? `${tryOnLine(job.id, job.progress, t)}, ${percent} %` : result ? t('Нажми, чтобы посмотреть') : t('Нажми, чтобы узнать почему');
  const head = pending ? name : result ? t('Образ готов') : t('Не получилось примерить');
  return (
    <Animated.View style={[styles.strip, { bottom, height: (short ? STRIP_ROOM_SHORT : STRIP_ROOM) - 8, backgroundColor: isDark ? c.raised : c.surface, opacity: appear,
      transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }, shadow(isDark, 'lift')]}>
      {/* Clipped by a box of its own: on iOS the strip's shadow would be cut with it. */}
      <View style={styles.stripBox}>
      <AppPressable accessibilityRole="button" accessibilityLabel={`${t('Развернуть примерку: {name}', { name })}. ${line}`} onPress={() => onOpen(job.id)} style={styles.stripPress}>
        <View style={[styles.thumb, short && styles.thumbShort, { backgroundColor: c.fill }]}>
          <DevelopingImage key={job.id} surface="mini" revealKey={job.id} photoUri={job.progress?.previewUrl || job.sourceUri || modelUri || null} resultUri={result} developing={pending} isDark={isDark} active>
            {result ? <Image source={{ uri: result }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
          </DevelopingImage>
        </View>
        <View style={styles.stripWords}>
          {short && pending ? null : <Text style={[font('semibold'), styles.stripName, { color: c.ink }]} numberOfLines={1}>{head}</Text>}
          {short && !pending ? null : <Text style={[font('regular'), styles.stripLine, { color: c.soft }]} numberOfLines={1}>{others ? `${line}. ${t('И ещё {count}', { count: others })}` : line}</Text>}
        </View>
        {pending ? <ChevronUp size={20} strokeWidth={1.75} color={c.soft} /> : null}
      </AppPressable>
      {!pending ? <IconButton icon={X} size={36} label={t('Убрать из списка')} onPress={() => onDismiss(job.id)} style={styles.stripClose} /> : null}
      {pending ? <View pointerEvents="none" style={[styles.track, { backgroundColor: c.line }]}>
        <View style={[styles.trackFill, { width: `${percent}%`, backgroundColor: c.accent }]} />
      </View> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  strip: { position: 'absolute', left: 12, right: 12, maxWidth: 560, borderRadius: RADIUS.control, borderCurve: 'continuous' },
  stripBox: { flex: 1, borderRadius: RADIUS.control, borderCurve: 'continuous', overflow: 'hidden', flexDirection: 'row', alignItems: 'center' },
  stripPress: { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 8, paddingRight: 14 },
  thumb: { width: 38, height: 48, borderRadius: RADIUS.mark, borderCurve: 'continuous', overflow: 'hidden' },
  thumbShort: { width: 26, height: 32 },
  stripWords: { flex: 1, minWidth: 0 },
  stripName: { fontSize: 15, lineHeight: 20 },
  stripLine: { fontSize: 13, lineHeight: 18, marginTop: 1 },
  stripClose: { marginRight: 10 },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3 },
  trackFill: { height: 3 },
});
