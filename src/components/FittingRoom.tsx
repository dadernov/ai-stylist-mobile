import type { ViewInstance } from 'react-native';
import { usePhotoPicker } from './usePhotoPicker';
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Download, RefreshCw, Share2, X } from 'lucide-react-native';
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
import { tryOnStatusLabel } from './tryOnStatus';
import { DevelopingImage } from './studio/DevelopingImage';
import { GenerationStatus } from './studio/GenerationView';
import { useFrameAspect, useImageAspect } from './studio/useImageAspect';
import { fitRect, heldAspect, MeasuredAspect } from './studio/imageFit';
import { revealLedger } from './studio/generationReveal';
import { successHaptic } from '../services/haptics';
import { useShareChoice } from './SharePoster';
import { PhotoSource, PhotoSourcePicker } from './PhotoSourcePicker';
import { coverLines, PhotoViewer, useGallerySave } from './ResultKit';
import { TryOnJob } from '../services/tryOnJobs';
import { lookFromJob } from '../domain/favorites';
import { useSaveLook } from './SaveLook';
import { isLegwear } from '../domain/legwear';
import { accessorySlot, TRYON_SECTIONS } from '../domain/accessories';
import { usePhotoAdvice } from './PhotoAdvice';
import { coverRect, STAGE_IMAGES } from './stage/images';
import { ExitNumber } from './stage/ExitNumber';
import { exitText, jobNumber } from './stage/exits';
import { useConfirmTryOn } from './stage/ConfirmTryOn';
import { SquareButton } from './stage/SquareButton';
import { Flash } from './stage/Flash';
import { noteJoin } from './stage/ShowNote';
import { useStageScene } from './stage/StageBackdrop';
import { StageButton, StageIconButton } from './stage/StageButton';
import { StageTitle } from './stage/StageTitle';
import { StageSheet } from './stage/StageSheet';
import { stageColors, StageColors, useStageColors } from './stage/tokens';
import { COLLECTION_SECTIONS, collectionOrder } from './wardrobe/collection';
import { plural } from '../domain/plural';
import { exitPlacement, noteLine, openingExit } from './runway/runway';
import { GarmentRow } from './runway/GarmentRow';
import { PickerSheet, PickItem } from './runway/PickerSheet';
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
};

/** The app's content inset (App: content paddingHorizontal): the stage and the numbers run past it to the screen's edges. */
const EDGE = 16;
const supportedSections = TRYON_SECTIONS;
const onePiece = new Set(['Платье', 'Сарафан', 'Комбинезон']);

// How many garments of a section one look can layer, and how many the upper
// body takes in all: a T-shirt, a long-sleeve, a hoodie and a jacket.
const LAYERS: Record<string, number> = { 'Верх': 4, 'Верхняя одежда': 2 };
const UPPER = ['Верх', 'Верхняя одежда'];
const MAX_UPPER = 4;

/** A colour of the stage («#rrggbb») with its alpha. */
const withAlpha = (color: string, alpha: number) => {
  const rgb = [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16));
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
};

/**
 * «Примерка», the runway, kept plain. Before a try-on: the title with «Сменить фото» and «История», the person's photo
 * standing large in the light, the chosen garments as a row of tiles under it (each with its ✕, then «＋ Добавить»), and
 * one button: «Выбрать вещи», or «Примерить · 3 вещи». A try-on in the stage: while it runs the lights go down and the one
 * generation view plays in the photo's place; when it lands, a flash, and the result stands on flash-grey with its exit
 * number huge at its lower corner, its name, one line, «Сохранить в образы» and two labelled buttons.
 */
export function FittingRoom({ items, modelUri, onProfile, onModelChange, onWardrobe, onOpenHistory, initialItemId, initialItemIds, visible = true }: Props) {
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [exitsOpen, setExitsOpen] = useState(false);
  const [adviceOpen, setAdviceOpen] = useState(false);

  // The try-on in the stage (an exit), or none: the runway. A newly started try-on takes the stage, so its generation shows.
  const { jobs, ready, error } = useTryOnJobs();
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
    const supported = supportedSections.includes(item.section);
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
  const { advice } = usePhotoAdvice(modelUri);
  const later = (action: () => void) => setTimeout(action, SHEET_CLOSE_MS);

  return (
    <View style={styles.room}>
      {current ? (
        <ExitStage key={current.id} job={current} jobs={jobs} items={items} modelUri={modelUri} visible={visible} onLooked={() => show(current)}
          onBack={() => setStageId(null)}
          // «Ещё вещь»: back on the runway with this look's pieces chosen, and the line-up open to add one.
          onMore={() => {
            const present = current.itemIds.flatMap(id => items.filter(item => item.id === id));
            if (present.length) setSelectedIds(present.map(item => item.id));
            setStageId(null);
            setPickerOpen(true);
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
        <Runway items={items} modelUri={modelUri} selection={selection} tryOnLabel={tryOnLabel} adviceCount={advice.length} hasHistory={jobs.length > 0}
          error={error ? t(error) : ''} onChangePhoto={askModel} onAddPhoto={askModel} onPick={() => setPickerOpen(true)} onRemove={toggle} onTryOn={tryOn}
          onWardrobe={onWardrobe} onHistory={() => setExitsOpen(true)} onAdvice={() => setAdviceOpen(true)} />
      )}

      <PickerSheet visible={pickerOpen} entries={pickEntries} selectedIds={selectedIds} layersHint={layersHint} tryOnLabel={tryOnLabel} onToggle={toggle} onClear={() => setSelectedIds([])}
        onClose={() => setPickerOpen(false)}
        // The try-on window opens once the line-up has slid away: iOS drops a window opened while another goes.
        onTryOn={() => { setPickerOpen(false); later(tryOn); }}
        emptyAction={{ label: t('Добавить вещи'), onPress: () => { setPickerOpen(false); onWardrobe(); } }} />
      <ExitsSheet visible={exitsOpen} title={t('Недавние примерки')} rows={exitRows} more={Math.max(0, jobs.length - exitRows.length)} onClose={() => setExitsOpen(false)}
        onPick={id => { setExitsOpen(false); const job = jobs.find(one => one.id === id); if (job) show(job); }}
        onAll={onOpenHistory ? () => { setExitsOpen(false); onOpenHistory(); } : undefined} />
      <StageSheet visible={adviceOpen} title={t('Фото можно улучшить')} onClose={() => setAdviceOpen(false)}>
        {advice.map(line => (
          <View key={line} style={styles.adviceLine}>
            <View style={[styles.dot, { backgroundColor: STAGE.tally }]} />
            <AdviceText>{line}</AdviceText>
          </View>
        ))}
        {/* The photo sources open once this sheet has gone (iOS shows one window at a time). */}
        <StageButton label={t('Заменить фото')} onPress={() => { setAdviceOpen(false); later(askModel); }} />
      </StageSheet>
      <PhotoSourcePicker visible={sourceOpen} onClose={() => setSourceOpen(false)} onSelect={source => { void pickModel(source); }} />
      {cropModal}
    </View>
  );
}

function AdviceText({ children }: { children: ReactNode }) {
  const c = useStageColors();
  return <Text style={[font('regular'), styles.adviceBody, { color: c.ink }]}>{children}</Text>;
}

/**
 * The runway before a try-on: the title and its two links, the photo standing in the light, the chosen garments under it
 * and one button. Without a photo, an empty frame of a figure's height waits in the pool of light and the button adds it.
 */
function Runway({ items, modelUri, selection, tryOnLabel, adviceCount, hasHistory, error, onChangePhoto, onAddPhoto, onPick, onRemove, onTryOn, onWardrobe, onHistory, onAdvice }: {
  items: WardrobeItem[]; modelUri?: string; selection: WardrobeItem[]; tryOnLabel: string; adviceCount: number; hasHistory: boolean; error: string;
  onChangePhoto: () => void; onAddPhoto: () => void; onPick: () => void; onRemove: (item: WardrobeItem) => void; onTryOn: () => void;
  onWardrobe: () => void; onHistory: () => void; onAdvice: () => void;
}) {
  const t = useT();
  const c = useStageColors();
  const dock = useGenerationDock();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const stageRef = useRef<ViewInstance>(null);
  // Where the stage starts in the window: the backdrop's pool of light is laid on the floor under the photo.
  const [stageY, setStageY] = useState<number | undefined>(undefined);
  const measured = useImageAspect(modelUri);
  const held = useRef<MeasuredAspect>(undefined);
  held.current = heldAspect(held.current, measured);
  const floorGapOf = (height: number) => Math.round(Math.max(12, Math.min(26, height * 0.05)));
  const floorGap = box ? floorGapOf(box.height) : 20;
  const floorY = box ? box.height - floorGap : 0;
  // The photograph stands inside the content's margins, as large as they allow, at the top of the stage; the floor is
  // its foot (a wide photo leaves the room under it to the pool of light, not a dark band over it).
  const fitted = box && modelUri && held.current !== undefined ? fitRect(held.current, box.width - EDGE * 2, floorY) : null;
  const photo = fitted ? { ...fitted, x: fitted.x + EDGE, y: 0 } : null;
  const footY = photo ? photo.height : floorY;
  const floor = stageY !== undefined && windowHeight > 0 ? Math.min(0.95, (stageY + footY) / windowHeight) : undefined;
  // The house lights go down while the try-on window is up over the runway.
  useStageScene({ light: dock.windowUp ? 'none' : 'pool', floor });
  const measure = () => stageRef.current?.measureInWindow((_x: number, y: number, _w: number, h: number) => {
    if (h > 0) setStageY(value => (value === y ? value : y));
  });

  const count = selection.length;
  // The one button, and the one plain line over it when there is something to say.
  const action = !modelUri ? { label: t('Добавить фото'), onPress: onAddPhoto, hint: t('Нужно фото в полный рост') }
    : !items.length ? { label: t('Добавить вещи'), onPress: onWardrobe, hint: t('Гардероб пока пуст') }
      : !count ? { label: t('Выбрать вещи'), onPress: onPick, hint: t('Выбери верх, низ, обувь или сумку') }
        : { label: tryOnLabel, onPress: onTryOn, hint: t('≈ 1 минута') };
  // On a narrow phone the two links go under the title, so neither is squeezed.
  const narrow = windowWidth < 360;
  const links = (
    <View style={styles.links}>
      {modelUri ? <StageButton variant="link" label={t('Сменить фото')} accessibilityLabel={t('Заменить фото')} onPress={onChangePhoto} /> : null}
      {hasHistory ? <StageButton variant="link" label={t('История')} accessibilityLabel={t('Недавние примерки')} onPress={onHistory} /> : null}
    </View>
  );
  const photoTop = 0;
  return (
    <View style={styles.room}>
      {/* A moderate one-line title (26 pt): the two links beside it keep their room on a 390 pt phone. */}
      <StageTitle title={t('Примерка')} size={26} right={narrow ? undefined : links} />
      {narrow && (modelUri || hasHistory) ? <View style={styles.linksBelow}>{links}</View> : null}
      {modelUri && adviceCount ? (
        <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Фото можно улучшить')} onPress={onAdvice} hitSlop={8} style={styles.adviceLink}>
          <Text style={[font('regular'), styles.adviceText, { color: c.soft }]} numberOfLines={2}>
            {`${t('Фото можно улучшить')} — `}<Text style={[font('medium'), styles.underline, { color: c.ink }]}>{t('как?')}</Text>
          </Text>
        </AppPressable>
      ) : null}

      {/* The stage: edge to edge, the photo standing on the floor line, the pool of light at its feet. */}
      <View ref={stageRef} style={styles.stage} onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        setBox(value => (value && value.width === width && value.height === height ? value : { width, height }));
        measure();
      }}>
        {photo && modelUri ? <RunwayPhoto uri={modelUri} left={photo.x} top={photoTop} width={photo.width} height={photo.height} /> : null}
        {!modelUri && box ? <EmptyFrame box={box} floorY={floorY} onPress={onAddPhoto} /> : null}
      </View>

      {count ? <View style={styles.chosen}><GarmentRow items={selection} onRemove={onRemove} onAdd={onPick} /></View> : null}
      {error ? <View style={styles.errorLine}><View style={[styles.dot, { backgroundColor: c.tally }]} /><Text style={[font('regular'), styles.errorText, { color: c.ink }]} numberOfLines={2}>{error}</Text></View> : null}
      <Text style={[font('regular'), styles.hint, { color: c.soft }]} numberOfLines={2}>{action.hint}</Text>
      <StageButton label={action.label} onPress={action.onPress} />
    </View>
  );
}

/**
 * The person's photo on the runway: a photograph standing in the light, crisp-edged and large, on the floor line. In the
 * show a hairline keeps its edge against the dark and the stage's own pool of light lies on the floor under it; in the
 * studio it stands on the cyclorama with a soft contact shadow. Nothing is laid over the picture, so a light or a dark
 * background reads the same way: a print on the stage.
 */
function RunwayPhoto({ uri, left, top, width, height }: { uri: string; left: number; top: number; width: number; height: number }) {
  const t = useT();
  const c = useStageColors();
  return (
    <>
      {!c.show ? <Image source={STAGE_IMAGES.contactShadow.source} resizeMode="stretch" fadeDuration={0} pointerEvents="none"
        style={{ position: 'absolute', left: left - width * 0.06, top: top + height - 10, width: width * 1.12, height: 26 }} /> : null}
      <View pointerEvents="none" style={[styles.print, { left, top, width, height, borderColor: c.show ? 'rgba(242,240,235,0.16)' : 'rgba(12,12,13,0.10)' }]}>
        <Image source={{ uri }} resizeMode="contain" accessibilityLabel={t('Фото для примерки')} style={{ width: width - 2, height: height - 2 }} />
      </View>
    </>
  );
}

/** No photo yet: an empty frame of a figure's height standing in the pool of light, one line in it; a tap adds the photo. */
function EmptyFrame({ box, floorY, onPress }: { box: { width: number; height: number }; floorY: number; onPress: () => void }) {
  const t = useT();
  const c = useStageColors();
  const height = Math.round(floorY * 0.86);
  const width = Math.round(Math.min(box.width * 0.56, Math.max(150, height * 0.42)));
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Добавить фото')} onPress={onPress}
      style={[styles.empty, { left: (box.width - width) / 2, top: floorY - height, width, height, borderColor: c.edge }]}>
      <Text style={[font('semibold'), styles.emptyTitle, { color: c.ink }]}>{t('Начнём с твоего фото')}</Text>
    </AppPressable>
  );
}

/**
 * A try-on on the runway, an exit. Running (and while its reveal plays) the lights are down: the generation status and
 * the one generation picture, its number in outline under it. Finished, a flash, and it stands on flash-grey: the result
 * large, its exit number huge rising over the photo's lower edge beside the caption, then what can be done with it.
 * Failed, it says so and offers it again.
 */
function ExitStage({ job, jobs, items, modelUri, visible, onBack, onMore, onRedo, onLooked }: {
  job: TryOnJob; jobs: TryOnJob[]; items: WardrobeItem[]; modelUri?: string; visible: boolean;
  onBack: () => void; onMore: () => void; onRedo: (job: TryOnJob) => void; onLooked: () => void;
}) {
  const t = useT();
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const theme = useStageColors();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { store, error, login } = useTryOnJobs();
  const dock = useGenerationDock();
  const current = job;
  // The try-on whose result is being checked: its button spins until the poll answers.
  const [checking, setChecking] = useState(false);
  const result = current.result;
  const busy = current.status === 'pending';
  const [after, setAfter] = useState(true);
  useEffect(() => { setAfter(true); }, [result?.imageUri]);
  // «Before» is the very photo this look was made from; a look without it on record has no comparison rather than a wrong one.
  const beforeUri = result ? current.sourceUri : undefined;
  const showResult = Boolean(result && (after || !beforeUri));
  // 1 shows the try-on, 0 the person's own photo.
  const fade = useRef(new Animated.Value(showResult ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: showResult ? 1 : 0, duration: reduced ? 0 : 700, easing: Easing.bezier(0.2, 0.7, 0.2, 1), useNativeDriver: true }).start();
  }, [showResult, reduced, fade]);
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
  const exitWords = numbered ? t('Выход {n}', { n: numberText }) : '';
  // «Примерить снова» is a new try-on: it asks first.
  const confirm = useConfirmTryOn();
  const redo = () => confirm.ask(pieces.map(item => item.name), () => onRedo(current));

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
              onChange={value => setAfter(value === 'after')} options={[{ value: 'before', label: t('До') }, { value: 'after', label: t('После') }]} /> : null}
            <StageIconButton icon={Share2} light="show" label={t('Поделиться')} onPress={() => sharing.offer({ uri: result.imageUri, items: pieces, title: current.name })} />
            {gallery.status === 'saving' ? <View style={styles.iconSlot}><ActivityIndicator size="small" color={c.ink} /></View>
              : <StageIconButton icon={gallery.status === 'saved' ? Check : Download} light="show" onPress={() => { void gallery.save(); }}
                label={t(gallery.status === 'saved' ? 'Сохранено в галерею' : gallery.draft ? 'Сохранить черновик в галерею' : 'Сохранить в галерею')} />}
          </View>
        ) : null}
      </View>

      {/* The one generation status, over the picture while it runs and while its reveal plays, so the frame stays still. */}
      {phase === 'busy' ? <GenerationStatus label={tryOnStatusLabel(current.progress, t)} stage={current.progress?.stage} startedAt={current.createdAt} active={visible && !dock.windowUp} /> : null}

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
                active={visible && !dock.windowUp}
                onRevealStart={() => { revealing.current = current.id; setRevealingId(current.id); successHaptic(); }}
                onRevealEnd={() => {
                  const played = revealing.current === current.id;
                  revealing.current = undefined;
                  setRevealPlayed(current.id); setRevealingId(undefined);
                  if (played) setFlashShot(shot => shot + 1);
                }}>
                {result ? <Image source={{ uri: result.imageUri }} resizeMode="contain" style={StyleSheet.absoluteFill} /> : null}
              </DevelopingImage>
            </View> : null}
            {/* The shade the number's top stands on where it rises over the photo's lower-left corner. */}
            {showNumber && place.rise > 0 ? <Image pointerEvents="none" source={STAGE_IMAGES.shadeCornerBottomLeftDark.source} resizeMode="stretch" fadeDuration={0}
              style={[styles.layer, { left: -photo.x, top: photo.height - Math.round(place.rise * 3.4), width: Math.round(place.width * 1.55), height: Math.round(place.rise * 3.4) }]} /> : null}
            {phase === 'failed' ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.ground, 0.45) }]} /> : null}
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
          {phase === 'failed' ? (
            <View style={styles.failLine}>
              <View style={[styles.dot, { backgroundColor: c.tally }]} />
              <Text style={[font('regular'), styles.failText, { color: c.ink }]} numberOfLines={3}>{current.error ? t(current.error) : t('Примерка не завершена')}</Text>
            </View>
          ) : note ? <Text style={[font('regular'), styles.note, { color: c.soft }]} numberOfLines={1}>{note}</Text> : null}
        </View>
      </View>

      {phase === 'busy' ? <StageButton variant="secondary" label={t('Открыть примерку')} onPress={() => dock.open(current.id)} style={styles.action} />
        : phase === 'result' && result ? (
          <View style={styles.resultActions}>
            <StageButton light="show" label={t(favorite.saved ? 'В образах' : 'Сохранить в образы')} icon={favorite.saved ? Check : undefined} busy={favorite.busy}
              accessibilityLabel={t(favorite.saved ? 'В избранном' : 'Сохранить образ')} onPress={() => { void favorite.toggle(); }} />
            <View style={styles.pair}>
              <StageButton light="show" variant="secondary" label={t('Ещё вещь')} compact={narrow} style={styles.even} onPress={onMore} />
              <StageButton light="show" variant="secondary" label={t('Примерить снова')} disabled={!pieces.length} onPress={redo} compact={narrow} style={styles.even} />
            </View>
          </View>
        ) : (
          <View style={styles.actions}>
            <StageButton label={t('Попробовать снова')} icon={RefreshCw} disabled={!pieces.length} compact={narrow} style={styles.even} onPress={redo} />
            {current.status === 'retry' ? <StageButton variant="secondary" label={t('Проверить результат')} busy={checking} compact={narrow} style={styles.even}
              onPress={() => { setChecking(true); void store.poll(current).finally(() => setChecking(false)); }} /> : null}
          </View>
        )}
      {lit && (message || gallery.note) ? (
        <Text accessibilityLiveRegion="polite" style={[font('regular'), styles.message, { color: message ? c.ink : c.soft }]} numberOfLines={2}>{message || gallery.note}</Text>
      ) : null}
      {error ? <Text style={[font('regular'), styles.message, { color: c.ink }]} numberOfLines={2}>{t(error)}</Text> : null}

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
  links: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  linksBelow: { marginTop: 2, marginBottom: 2 },
  adviceLink: { marginTop: 6, alignSelf: 'flex-start' },
  adviceText: { fontSize: 14, lineHeight: 19 },
  underline: { textDecorationLine: 'underline' },
  // The stage runs edge to edge; it has a height because it is the one flexible child of a screen of fixed height.
  stage: { flex: 1, minHeight: 170, marginHorizontal: -EDGE, marginTop: 8 },
  layer: { position: 'absolute', left: 0, top: 0 },
  print: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  empty: { position: 'absolute', borderWidth: 1, borderRadius: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  emptyTitle: { fontSize: 19, lineHeight: 24, letterSpacing: -0.2, textAlign: 'center' },
  chosen: { marginTop: 12 },
  hint: { fontSize: 14, lineHeight: 19, marginTop: 14, marginBottom: 10 },
  errorLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  errorText: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  adviceLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  adviceBody: { flex: 1, fontSize: 15, lineHeight: 22 },
  panel: { position: 'absolute', top: -12, left: -EDGE, right: -EDGE, bottom: 0, overflow: 'hidden' },
  exitHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconSlot: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  caption: { flexDirection: 'row', marginTop: 0 },
  captionText: { flex: 1, minWidth: 0, gap: 4, paddingTop: 8 },
  title: { fontSize: 20, lineHeight: 25, letterSpacing: -0.3, flexShrink: 1 },
  titleNarrow: { fontSize: 18, lineHeight: 23 },
  note: { fontSize: 14, lineHeight: 19 },
  failLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  failText: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  action: { marginTop: 12 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  resultActions: { gap: 8, marginTop: 12 },
  pair: { flexDirection: 'row', gap: 8 },
  even: { flex: 1 },
  message: { fontSize: 12, lineHeight: 16, marginTop: 6 }
});
