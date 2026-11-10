import type { ViewInstance } from 'react-native';
import { usePhotoPicker } from './usePhotoPicker';
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Download, RefreshCw, Share2, X } from 'lucide-react-native';
import { WardrobeItem } from '../data/mock';
import { STAGE } from '../constants/theme';
import { useTheme } from '../constants/ThemeContext';
import { localeFor, useLanguage, useT } from '../constants/i18n';
import { AppPressable } from './AppPressable';
import { font, mono, useReducedMotion, SHEET_CLOSE_MS } from './studio/studio';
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
import { ExitNumber, formatExit } from './stage/ExitNumber';
import { exitCount, exitText, jobNumber, nextExit } from './stage/exits';
import { useConfirmTryOn } from './stage/ConfirmTryOn';
import { SquareButton } from './stage/SquareButton';
import { Flash } from './stage/Flash';
import { noteJoin, ShowNote } from './stage/ShowNote';
import { useStageScene } from './stage/StageBackdrop';
import { StageButton, StageIconButton } from './stage/StageButton';
import { StageSheet } from './stage/StageSheet';
import { stageColors, StageColors, useStageColors } from './stage/tokens';
import { COLLECTION_SECTIONS, collectionOrder, sectionRuns } from './wardrobe/collection';
import { plural } from '../domain/plural';
import { exitPlacement, noteLine, openingExit, readySeconds } from './runway/runway';
import { RunwayBar } from './runway/RunwayBar';
import { GarmentStrip } from './runway/GarmentStrip';
import { PickerSheet, PickRow } from './runway/PickerSheet';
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
 * «Примерка», the runway. Before a try-on: the person's photo fills the stage as a photograph fading into the dark (the
 * show) or the cyclorama (the studio), a pool of light at the feet, the chosen garments as lit tiles down the right edge,
 * and one wide «ПРИМЕРИТЬ» bar with the exit it will be. A try-on in the stage is an exit: while it runs the house lights
 * go down and the one generation view plays in the photo's place; when it lands, a flash, and the result stands on
 * flash-grey with its exit number huge at its lower edge, and what can be done with it.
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

  // The collection's numbers, as the wardrobe gives them.
  const collection = useMemo(() => collectionOrder(items, COLLECTION_SECTIONS), [items]);
  const numbers = useMemo(() => new Map(collection.map((item, at) => [item.id, at + 1])), [collection]);
  const numberOf = useCallback((item: WardrobeItem) => formatExit(numbers.get(item.id) ?? 0, items.length + 1), [numbers, items.length]);
  const pickRows = useMemo(() => {
    const rows: PickRow[] = [];
    for (const run of sectionRuns(collection)) {
      rows.push({ kind: 'section', key: `s:${run.section}:${run.from}`, section: run.section, count: run.count });
      for (const item of collection.slice(run.from, run.to + 1)) {
        const supported = supportedSections.includes(item.section);
        rows.push({ kind: 'item', key: item.id, item, number: numberOf(item), disabled: !(supported && item.imageUri),
          status: !supported ? t('Примерка недоступна') : !item.imageUri ? t('Нет фото') : undefined });
      }
    }
    return rows;
  }, [collection, numberOf, t]);
  const layersHint = selection.filter(item => UPPER.includes(item.section)).length > 1;

  // The last exits of the durable journal, for «Недавние примерки».
  const exitRows = useMemo<ExitRow[]>(() => jobs.slice(0, 12).map(job => {
    const pieces = job.itemIds.flatMap(id => items.filter(item => item.id === id));
    const state = job.status === 'pending' ? 'running' : job.result ? 'done' : 'failed';
    const said = job.status === 'pending' ? t('В работе') : job.status === 'retry' ? t('Примерка не завершена') : job.result ? '' : t('Не вышло');
    return { id: job.id, number: exitText(jobNumber(jobs, job.id), jobs), title: coverLines(job.name, pieces, t('и'), job.garments).title || job.name,
      note: noteLine(said, formatLookDate(job.result?.updatedAt ?? job.createdAt, localeFor(lang))), state, pictureUri: job.result?.imageUri, current: job.id === current?.id };
  }), [jobs, items, lang, t, current?.id]);
  // The finished try-ons are the exits (stage/exits); a journal of failed ones only is just «Недавние примерки».
  const exits = exitCount(jobs);
  const exitsLabel = !jobs.length ? '' : !exits ? t('Недавние примерки') : exits === 1 ? t('Выход {n}', { n: exitText(1, jobs) })
    : t('Выходы {from}–{to}', { from: exitText(1, jobs), to: exitText(exits, jobs) });

  const { checked, advice } = usePhotoAdvice(modelUri);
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
        <Runway items={items} modelUri={modelUri} selection={selection} numberOf={numberOf} next={exitText(nextExit(jobs), jobs)}
          photoChecked={checked && !advice.length} adviceCount={advice.length} exitsLabel={exitsLabel} error={error ? t(error) : ''}
          onChangePhoto={askModel} onAddPhoto={askModel} onPick={() => setPickerOpen(true)} onRemove={toggle} onTryOn={tryOn}
          onWardrobe={onWardrobe} onExits={() => setExitsOpen(true)} onAdvice={() => setAdviceOpen(true)} />
      )}

      <PickerSheet visible={pickerOpen} rows={pickRows} selectedIds={selectedIds} layersHint={layersHint} onToggle={toggle} onClear={() => setSelectedIds([])}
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
            <View style={[styles.adviceDot, { backgroundColor: STAGE.tally }]} />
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
  return <Text style={[font('regular'), styles.adviceText, { color: c.ink }]}>{children}</Text>;
}

/**
 * The runway before a try-on: what is on, the photo standing in the light with the chosen garments down its right edge,
 * and the bar. Without a photo, an empty frame of a figure's height waits in the pool of light.
 */
function Runway({ items, modelUri, selection, numberOf, next, photoChecked, adviceCount, exitsLabel, error, onChangePhoto, onAddPhoto, onPick, onRemove, onTryOn, onWardrobe, onExits, onAdvice }: {
  items: WardrobeItem[]; modelUri?: string; selection: WardrobeItem[]; numberOf: (item: WardrobeItem) => string; next: string;
  photoChecked: boolean; adviceCount: number; exitsLabel: string; error: string;
  onChangePhoto: () => void; onAddPhoto: () => void; onPick: () => void; onRemove: (item: WardrobeItem) => void; onTryOn: () => void;
  onWardrobe: () => void; onExits: () => void; onAdvice: () => void;
}) {
  const t = useT();
  const c = useStageColors();
  const dock = useGenerationDock();
  const { height: windowHeight } = useWindowDimensions();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const stageRef = useRef<ViewInstance>(null);
  const [floor, setFloor] = useState<{ share: number; x: number; y: number } | undefined>(undefined);
  // The house lights go down while the try-on window is up over the runway.
  useStageScene({ light: dock.windowUp ? 'none' : 'pool', floor: floor?.share });
  const measured = useImageAspect(modelUri);
  const held = useRef<MeasuredAspect>(undefined);
  held.current = heldAspect(held.current, measured);
  const floorGapOf = (height: number) => Math.round(Math.max(14, Math.min(30, height * 0.05)));
  const floorGap = box ? floorGapOf(box.height) : 20;
  const floorY = box ? box.height - floorGap : 0;
  // The photograph stands inside the content's margins, as large as they allow, on the floor line.
  const fitted = box && modelUri && held.current !== undefined ? fitRect(held.current, box.width - EDGE * 2, floorY) : null;
  const photo = fitted ? { ...fitted, x: fitted.x + EDGE } : null;
  const measure = () => stageRef.current?.measureInWindow((x: number, y: number, _w: number, h: number) => {
    if (h > 0 && windowHeight > 0) setFloor({ share: Math.min(0.95, (y + h - floorGapOf(h)) / windowHeight), x, y });
  });

  const { lang } = useLanguage();
  const count = selection.length;
  // What the bar does now, and the show note over it.
  const bar = !modelUri ? { label: t('Добавить фото'), onPress: onAddPhoto, note: t('Нужно фото в полный рост') }
    : !items.length ? { label: t('Добавить вещи'), onPress: onWardrobe, note: t('Гардероб пока пуст'), aside: '→' }
      : !count ? { label: t('Выбрать вещи'), onPress: onPick, note: t('Выбери верх, низ, обувь или сумку') }
        : { label: t('Примерить'), onPress: onTryOn, aside: `${t('Выход {n}', { n: next })} →`, a11y: t('Примерить ({count})', { count }),
          note: t(plural(count, lang, { one: 'Готово · {count} вещь', few: 'Готово · {count} вещи', many: 'Готово · {count} вещей' }), { count }), tally: true, eta: t('≈ 1 мин') };
  const photoTop = photo ? floorY - photo.height : 0;
  return (
    <View style={styles.room}>
      <View style={styles.header}>
        <ShowNote tone="ink" style={styles.shrink}>{modelUri ? t('Примерка · твоё фото') : t('Примерка')}</ShowNote>
        {modelUri ? <StageButton variant="link" label={t('Сменить')} accessibilityLabel={t('Заменить фото')} onPress={onChangePhoto} /> : null}
      </View>
      {modelUri && (photoChecked || adviceCount || exitsLabel) ? (
        <View style={styles.facts}>
          {adviceCount ? (
            <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Фото можно улучшить')} onPress={onAdvice} hitSlop={10} style={styles.shrink}>
              <ShowNote tally tone="ink" numberOfLines={2}>{`${t('Фото можно улучшить')} ›`}</ShowNote>
            </AppPressable>
          ) : photoChecked ? <ShowNote style={styles.shrink}>{t('Фото проверено ✓')}</ShowNote> : <View />}
          {exitsLabel ? (
            <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t('Недавние примерки')} onPress={onExits} hitSlop={10}>
              <ShowNote>{`${exitsLabel} ›`}</ShowNote>
            </AppPressable>
          ) : null}
        </View>
      ) : null}

      {/* The stage: edge to edge, the photo standing on the floor line, the pool of light at its feet. */}
      <View ref={stageRef} style={styles.stage} onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        setBox(value => (value && value.width === width && value.height === height ? value : { width, height }));
        measure();
      }}>
        {photo && modelUri ? <RunwayPhoto uri={modelUri} left={photo.x} top={photoTop} width={photo.width} height={photo.height} /> : null}
        {!modelUri && box ? <EmptyFrame box={box} floorY={floorY} onPress={onAddPhoto} /> : null}
        {box && (modelUri || count) ? (
          <View style={styles.strip}>
            <GarmentStrip items={selection} numberOf={numberOf} onRemove={onRemove} onAdd={onPick} maxHeight={floorY - 12} />
          </View>
        ) : null}
      </View>

      {error ? <View style={styles.errorLine}><View style={[styles.adviceDot, { backgroundColor: c.tally }]} /><Text style={[font('regular'), styles.errorText, { color: c.ink }]} numberOfLines={2}>{error}</Text></View> : null}
      <View style={styles.noteRow}>
        <ShowNote tally={'tally' in bar && bar.tally} tone={'tally' in bar ? 'ink' : 'soft'} numberOfLines={2} style={styles.shrink}>{bar.note}</ShowNote>
        {'eta' in bar && bar.eta ? <ShowNote>{bar.eta}</ShowNote> : null}
      </View>
      <RunwayBar label={bar.label} aside={'aside' in bar ? bar.aside : undefined} onPress={bar.onPress} accessibilityLabel={'a11y' in bar ? bar.a11y : undefined} />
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
      <ShowNote style={styles.emptyNote}>{t('Полный рост')}</ShowNote>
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
  const place = exitPlacement(numbered ? numberText : '00', windowWidth, maxDigits, lit ? 0.3 : 0);
  // Without a number the caption stands at the content's edge.
  const captionLeft = numbered ? place.captionLeft - EDGE : 0;
  const title = coverLines(current.name, pieces, t('и'), current.garments).title;
  const count = pieces.length || current.itemIds.length;
  const things = t(plural(count, lang, { one: '{count} вещь', few: '{count} вещи', many: '{count} вещей' }), { count });
  const seconds = readySeconds(current);
  const took = seconds === null ? '' : seconds < 90 ? t('Готово за {n} с', { n: seconds }) : t('Готово за {n} мин', { n: Math.round(seconds / 60) });
  const note = phase === 'busy' ? noteLine(things, t('≈ 1 мин'))
    : phase === 'result' ? noteLine(things, took, result ? formatLookDate(result.updatedAt, localeFor(lang)) : '') : '';
  const narrow = windowWidth < 360;
  // «Сохранить в образы» keeps one line: the buttons go compact under 400 pt, and under 370 the label is the short one.
  const tight = windowWidth < 400;
  const shortSave = windowWidth < 370;
  const message = gallery.message || (favorite.failed ? t('Не удалось сохранить образ. Проверь интернет и место на устройстве.') : null);
  const exitWords = numbered ? t('Выход {n}', { n: numberText }) : '';
  // «Примерить снова» is a new try-on: from the small icon it asks first.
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
            {beforeUri ? <CompareToggle before={!after} onToggle={() => setAfter(value => !value)} c={c} /> : null}
            {gallery.status === 'saving' ? <View style={styles.iconSlot}><ActivityIndicator size="small" color={c.ink} /></View>
              : <StageIconButton icon={gallery.status === 'saved' ? Check : Download} light="show" onPress={() => { void gallery.save(); }}
                label={t(gallery.status === 'saved' ? 'Сохранено в галерею' : gallery.draft ? 'Сохранить черновик в галерею' : 'Сохранить в галерею')} />}
            <StageIconButton icon={RefreshCw} light="show" label={t('Примерить снова')} disabled={!pieces.length} onPress={redo} />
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
            {lit && numbered && place.rise > 0 ? <Image pointerEvents="none" source={STAGE_IMAGES.shadeCornerBottomLeftDark.source} resizeMode="stretch" fadeDuration={0}
              style={[styles.layer, { left: -photo.x, top: photo.height - Math.round(place.rise * 3.4), width: Math.round(place.width * 1.55), height: Math.round(place.rise * 3.4) }]} /> : null}
            {phase === 'failed' ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.ground, 0.45) }]} /> : null}
          </View>
        ) : null}
      </View>

      {/* The caption: the exit number huge at the left, rising over the photo's edge; the look's name and its note beside it. */}
      <View style={[styles.caption, { minHeight: numbered ? place.below + 6 : 0 }]} accessible accessibilityLabel={noteJoin(exitWords, title, note)}>
        {numbered ? <ExitNumber value={numberText} height={maxDigits} maxWidth={windowWidth * 0.38} outline={!lit} roll={false}
          color={lit ? c.ink : theme.ink} style={{ position: 'absolute', left: place.left - EDGE, top: place.top }} /> : null}
        <View style={[styles.captionText, { marginLeft: captionLeft }]}>
          <Text style={[font('semibold'), styles.title, narrow && styles.titleNarrow, { color: c.ink }]} numberOfLines={2}>{title}</Text>
          {phase === 'failed' ? (
            <View style={styles.failLine}>
              <View style={[styles.adviceDot, { backgroundColor: c.tally }]} />
              <Text style={[font('regular'), styles.failText, { color: c.ink }]} numberOfLines={3}>{current.error ? t(current.error) : t('Примерка не завершена')}</Text>
            </View>
          ) : note ? <ShowNote tally={phase === 'busy'} color={c.soft} numberOfLines={2}>{note}</ShowNote> : null}
        </View>
      </View>

      {phase === 'busy' ? <StageButton variant="secondary" label={t('Открыть примерку')} onPress={() => dock.open(current.id)} style={styles.action} />
        : phase === 'result' && result ? (
          <View style={styles.actions}>
            <StageButton light="show" label={t(favorite.saved ? 'В образах' : shortSave ? 'Сохранить' : 'Сохранить в образы')} icon={favorite.saved ? Check : undefined} busy={favorite.busy}
              accessibilityLabel={t(favorite.saved ? 'В избранном' : 'Сохранить образ')} compact={tight} style={styles.primary}
              onPress={() => { void favorite.toggle(); }} />
            <StageButton light="show" variant="secondary" label={t('Ещё вещь')} compact={tight} onPress={onMore} />
            <SquareButton icon={Share2} label={t('Поделиться')} light="show" onPress={() => sharing.offer({ uri: result.imageUri, items: pieces, title: current.name })} />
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

/** «До · После»: the source photo or the look, in mono, the one showing lit by the tally dot. */
function CompareToggle({ before, onToggle, c }: { before: boolean; onToggle: () => void; c: StageColors }) {
  const t = useT();
  const word = (on: boolean, label: string) => (
    <View style={styles.compareWord}>
      {on ? <View style={[styles.compareDot, { backgroundColor: c.tally }]} /> : null}
      <Text style={[mono(500), styles.compareText, { color: on ? c.ink : c.soft }]}>{label}</Text>
    </View>
  );
  return (
    <AppPressable haptics="selection" accessibilityRole="button" accessibilityLabel={t(before ? 'Показать результат' : 'Показать исходное фото')}
      accessibilityState={{ selected: before }} onPress={onToggle} hitSlop={6} style={styles.compare}>
      {word(before, t('До'))}
      {word(!before, t('После'))}
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1 },
  shrink: { flexShrink: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 36 },
  facts: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 28 },
  // The stage runs edge to edge; it has a height because it is the one flexible child of a screen of fixed height.
  stage: { flex: 1, minHeight: 180, marginHorizontal: -EDGE },
  layer: { position: 'absolute', left: 0, top: 0 },
  print: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  strip: { position: 'absolute', right: EDGE, top: 4 },
  empty: { position: 'absolute', borderWidth: 1, borderRadius: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  emptyNote: { position: 'absolute', top: 12 },
  emptyTitle: { fontSize: 19, lineHeight: 24, letterSpacing: -0.2, textAlign: 'center' },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 10, marginBottom: 10, minHeight: 16 },
  errorLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  errorText: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  adviceLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  adviceDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  adviceText: { flex: 1, fontSize: 15, lineHeight: 22 },
  panel: { position: 'absolute', top: -12, left: -EDGE, right: -EDGE, bottom: 0, overflow: 'hidden' },
  exitHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconSlot: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  caption: { flexDirection: 'row', marginTop: 0 },
  captionText: { flex: 1, minWidth: 0, gap: 5, paddingTop: 8 },
  title: { fontSize: 20, lineHeight: 25, letterSpacing: -0.3, flexShrink: 1 },
  titleNarrow: { fontSize: 18, lineHeight: 23 },
  failLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  failText: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  action: { marginTop: 10 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  primary: { flex: 1 },
  even: { flex: 1 },
  message: { fontSize: 12, lineHeight: 16, marginTop: 6 },
  compare: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 2 },
  compareWord: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  compareDot: { width: 5, height: 5, borderRadius: 2.5 },
  compareText: { fontSize: 11, lineHeight: 15, letterSpacing: 1.5, textTransform: 'uppercase' }
});
