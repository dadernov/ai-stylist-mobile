import { usePhotoPicker } from './usePhotoPicker';
import { memo, useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Keyboard, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SheetStrip } from './ui/FormScrollView';
import { Check, ImageOff, Pencil, RefreshCw, Search, Shirt, UserRound, X } from 'lucide-react-native';
import { WardrobeItem } from '../data/mock';
import { useTheme, useThemedStyles } from '../constants/ThemeContext';
import { PAPERS, ThemeColors, TYPE } from '../constants/theme';
import { localeFor, useT, useLanguage } from '../constants/i18n';
import { AppPressable } from './AppPressable';
import { EmptyState } from './ui/EmptyState';
import { PillButton } from './ui/PillButton';
import { Chip } from './Chip';
import { PhotoAdvice } from './PhotoAdvice';
import { Glass, Pill } from './studio/Glass';
import { PaperBackdrop } from './studio/PaperBackdrop';
import { onPaper, paperFor, paperForLook } from './studio/paper';
import { font, isCutout, serif, useReducedMotion, SHEET_CLOSE_MS } from './studio/studio';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTryOnJobs } from './TryOnJobsContext';
import { useGenerationDock } from './GenerationDock';
import { formatLookDate } from '../domain/lookDate';
import { tryOnStatusLabel } from './tryOnStatus';
import { DevelopingImage } from './studio/DevelopingImage';
import { GenerationStatus } from './studio/GenerationView';
import { useFrameAspect, useImageAspect } from './studio/useImageAspect';
import { FittedFrame } from './ui/FittedFrame';
import { revealLedger } from './studio/generationReveal';
import { successHaptic } from '../services/haptics';
import { useShareChoice } from './SharePoster';
import { PhotoSource, PhotoSourcePicker } from './PhotoSourcePicker';
import { coverLines, PhotoButton, PhotoViewer, ResultActions, ResultPhotoControls, ResultPieces, useGallerySave } from './ResultKit';
import { estimatedViewport, RESULT_GAP, RESULT_RADIUS, resultPhotoHeight } from './studio/resultLayout';
import { TryOnJob } from '../services/tryOnJobs';
import { lookFromJob } from '../domain/favorites';
import { useSaveLook } from './SaveLook';
import { isLegwear } from '../domain/legwear';
import { accessorySlot, TRYON_SECTIONS } from '../domain/accessories';

type Props = {
  items: WardrobeItem[];
  modelUri?: string;
  onProfile: () => void;
  onModelChange?: (uri: string) => void;
  onWardrobe: () => void;
  /** «Все» beside «Недавние примерки»: every try-on, where the screen keeps them. Without it the link is not shown. */
  onOpenHistory?: () => void;
  /** A try-on picked down in «Недавние примерки» takes the stage at the top: the screen brings it into view. */
  onShowStage?: () => void;
  /** Garments to start with, picked already. Nothing is sent until «Примерить» is tapped. */
  initialItemId?: string;
  initialItemIds?: string[];
  // The screen shows "Try on" as a floating button, always in reach while picking.
  onSelectionCta: (cta: { count: number; open: () => void } | null) => void;
  /** The tab holding this room is on screen: hidden, its generation sweep pauses and a finished look's reveal waits. */
  visible?: boolean;
  /** The height of the list this room scrolls in, less what floats over it: the frame and its buttons fit it whole. */
  viewport?: number;
};

const supportedSections = TRYON_SECTIONS;
// Before a result the photo takes about this much of the screen, so the garments to pick show under it.
const STAGE_SHARE = 0.55;
// The passe-partout: the paper left around the person's photo, at its sides.
const MAT = 12;
// A cover's headline under it: one line of the serif and the air after it.
const TITLE_ROOM = 28 + RESULT_GAP;
// The air between the paper tiles of the picker.
const GRID_GAP = 12;
const onePiece = new Set(['Платье', 'Сарафан', 'Комбинезон']);

// How many garments of a section one look can layer, and how many the upper
// body takes in all: a T-shirt, a long-sleeve, a hoodie and a jacket.
const LAYERS: Record<string, number> = { 'Верх': 4, 'Верхняя одежда': 2 };
const UPPER = ['Верх', 'Верхняя одежда'];
const MAX_UPPER = 4;

export function FittingRoom({ items, modelUri, onProfile, onModelChange, onWardrobe, onOpenHistory, onShowStage, initialItemId, initialItemIds, onSelectionCta, visible = true, viewport }: Props) {
  // Фото для примерки выбирается прямо здесь, без перехода в профиль: с камеры или из галереи.
  const { pickPhoto, cropModal } = usePhotoPicker();
  const [sourceOpen, setSourceOpen] = useState(false);
  const askModel = () => { if (onModelChange) setSourceOpen(true); else onProfile(); };
  const pickModel = async (source: PhotoSource) => {
    const uri = await pickPhoto(source);
    if (uri) onModelChange?.(uri);
  };
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const [selectedIds, setSelectedIds] = useState<string[]>(initialItemIds || (initialItemId ? [initialItemId] : []));
  // Two tiles a row on a phone, three on a wide screen: sized from the grid's own width, so the gaps always fit.
  const [gridWidth, setGridWidth] = useState(0);
  const columns = width >= 720 ? 3 : 2;
  const tileWidth = gridWidth ? Math.floor((gridWidth - GRID_GAP * (columns - 1)) / columns) : columns === 3 ? '31%' as const : '47%' as const;
  const [section, setSection] = useState('Все');
  const [search, setSearch] = useState('');
  const selection = useMemo(() => selectedIds.map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[], [items, selectedIds]);
  const dock = useGenerationDock();
  const chosen = useRef(selection);
  chosen.current = selection;
  useEffect(() => {
    onSelectionCta(selection.length ? { count: selection.length, open: () => dock.prepare(chosen.current) } : null);
  }, [selection.length, onSelectionCta, dock.prepare]);
  useEffect(() => () => onSelectionCta(null), [onSelectionCta]);
  // Garments brought here (initialItemIds) are only picked: the dock may start a paid try-on at once, so it is asked
  // only by a «Примерить» the user taps, never on arrival.

  // The try-on in the stage: the newest, or the one picked in «Недавние примерки».
  const { jobs } = useTryOnJobs();
  const recent = jobs.slice(0, 12);
  const [currentId, setCurrentId] = useState<string>();
  // A newly started try-on takes the frame, so its veil shows.
  const newest = recent[0]?.id;
  useEffect(() => { setCurrentId(undefined); }, [newest]);
  const current: TryOnJob | undefined = recent.find(job => job.id === currentId) || recent[0];
  // A finished try-on brought into the frame has been looked at: it no longer waits in the small window.
  const show = (job: TryOnJob) => {
    setCurrentId(job.id);
    if (job.result) dock.viewed(job.id);
  };
  const visibleItems = items.filter(item => (section === 'Все' || item.section === section)
    && `${item.name} ${item.category} ${item.color}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  // Stable while the wardrobe is unchanged, so a tile redraws only when its own state does.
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

  return (
    <View style={styles.content}>
      <FittingStage viewport={viewport} visible={visible} items={items} selection={selection} modelUri={modelUri} current={current} onShow={show}
        onPickModel={askModel}
        // «Ещё раз»: the look's pieces go back into the picker and go to the dock with the choices it had: its setup step, or the try-on itself when there is nothing to choose.
        onRedo={job => {
          const present = job.itemIds.flatMap(id => items.filter(item => item.id === id));
          if (!present.length) return;
          setSelectedIds(present.map(item => item.id));
          const name = job.name === present.map(item => item.name).join(' + ') ? undefined : job.name;
          setTimeout(() => dock.prepare(present, { options: job.options, name, itemIds: job.itemIds }), SHEET_CLOSE_MS);
        }} />
      <PhotoAdvice uri={modelUri} />
      <View style={styles.pickerHead}>
        <Text accessibilityRole="header" style={[TYPE.sectionTitle, styles.sectionTitle]}>{t('Вещи для примерки')}</Text>
        <Text style={styles.muted}>{t('Выбрано: {count}', { count: selection.length })}</Text>
      </View>
      <Glass style={styles.searchBar}>
        <View style={styles.searchInner}>
          <Search size={17} strokeWidth={1.6} color={colors.muted} />
          <TextInput accessibilityLabel={t('Найти вещь')} placeholder={t('Найти вещь')} placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={styles.searchInput} returnKeyType="done" onSubmitEditing={Keyboard.dismiss} />
          {search.length > 0 && <AppPressable accessibilityLabel={t('Очистить поиск')} onPress={() => setSearch('')} style={{ padding: 8 }}><X size={16} color={colors.muted} /></AppPressable>}
        </View>
      </Glass>
      <SheetStrip showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {['Все', ...Array.from(new Set(items.map(item => item.section)))].map(value => (
          <Chip key={value} label={t(value)} active={section === value} onPress={() => setSection(value)} />
        ))}
      </SheetStrip>
      {selection.length > 0 && (
        <View style={styles.selected}>
          {selection.map(item => (
            <AppPressable key={item.id} haptics="selection" onPress={() => toggle(item)} accessibilityRole="button" accessibilityLabel={t('Убрать {name}', { name: item.name })}
              style={[styles.chosen, { borderColor: isDark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.22)' }]}>
              <View style={[styles.chosenSwatch, { backgroundColor: PAPERS[paperFor(item)].hex }]}>
                {item.imageUri ? <Image source={{ uri: item.imageUri }} resizeMode="contain" style={styles.chosenCutout} /> : null}
              </View>
              <Text style={styles.chosenName} numberOfLines={2}>{item.name}</Text>
              <X size={14} strokeWidth={1.8} color={colors.muted} />
            </AppPressable>
          ))}
          <AppPressable accessibilityRole="button" onPress={() => setSelectedIds([])} hitSlop={6}><Text style={styles.link}>{t('Очистить')}</Text></AppPressable>
        </View>
      )}
      {selection.filter(item => UPPER.includes(item.section)).length > 1 && (
        <Text style={styles.layerHint}>{t('До четырёх слоёв верха: они надеваются в естественном порядке. Например, футболка окажется под лонгсливом, а куртка — поверх всего.')}</Text>
      )}
      <View style={styles.grid} onLayout={event => { const next = Math.floor(event.nativeEvent.layout.width); setGridWidth(value => value === next ? value : next); }}>
        {visibleItems.map(item => {
          const supported = supportedSections.includes(item.section);
          const available = supported && Boolean(item.imageUri);
          const selected = selection.some(candidate => candidate.id === item.id);
          return (
            <View key={item.id} style={{ width: tileWidth }}>
              <PickTile item={item} selected={selected} disabled={!available} onToggle={toggle}
                status={!supported ? t('Примерка недоступна') : !item.imageUri ? t('Нет фото') : undefined} />
            </View>
          );
        })}
      </View>
      {!visibleItems.length ? <EmptyState icon={Shirt} title={t(items.length ? 'Ничего не найдено' : 'Гардероб пока пуст')}
        actionLabel={items.length ? undefined : t('Добавить вещи')} onAction={items.length ? undefined : onWardrobe} /> : null}
      {/* After the picker, so «Вещи для примерки» stands right under the stage. */}
      <RecentTryOns recent={recent} items={items} currentId={current?.id} onOpenHistory={onOpenHistory}
        onShow={job => { show(job); onShowStage?.(); }} />
      <PhotoSourcePicker visible={sourceOpen} onClose={() => setSourceOpen(false)} onSelect={source => { void pickModel(source); }} />
      {cropModal}
    </View>
  );
}


/**
 * The fitting room's picture. The person's own photo waits for clothes printed on a paper mat (a passe-partout) in the
 * paper of the look being picked, lilac before anything is. A try-on, running or finished, takes the whole frame: a
 * finished one is a cover, its headline, pieces and pills under it, with a glass switch that fades to the photo it was
 * made from. The one chosen in «Недавние примерки» (the durable try-on journal) takes the stage the same way.
 */
function FittingStage({ viewport, visible, items, selection, modelUri, current, onShow, onPickModel, onRedo }: {
  viewport?: number; visible: boolean;
  items: WardrobeItem[]; selection: WardrobeItem[]; modelUri?: string;
  /** The try-on in the frame, if any; `onShow` marks one looked at. */
  current?: TryOnJob; onShow: (job: TryOnJob) => void;
  onPickModel: () => void; onRedo: (job: TryOnJob) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const { lang } = useLanguage();
  const { isDark } = useTheme();
  const reduced = useReducedMotion();
  const { store, error, login } = useTryOnJobs();
  const dock = useGenerationDock();
  // The try-on whose result is being checked: its pill spins and waits until the poll answers.
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const result = current?.result;
  const busy = current?.status === 'pending';
  const [after, setAfter] = useState(true);
  useEffect(() => { setAfter(true); }, [result?.imageUri]);
  // «Before» is the very photo this look was made from; a look without it on record has no comparison rather than a wrong one.
  const beforeUri = result ? current?.sourceUri : undefined;
  const showResult = Boolean(result && (after || !beforeUri));
  // 1 shows the try-on, 0 the person's own photo.
  const fade = useRef(new Animated.Value(showResult ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: showResult ? 1 : 0, duration: reduced ? 0 : 700, easing: Easing.bezier(0.2, 0.7, 0.2, 1), useNativeDriver: true }).start();
  }, [showResult, reduced, fade]);
  // The photo on its mat: only while it waits for clothes. A try-on (running or done) prints edge to edge.
  const matted = Boolean(modelUri) && !result && !busy;
  const matPaper = paperForLook(selection);
  const mat = useRef(new Animated.Value(matted ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(mat, { toValue: matted ? 1 : 0, duration: reduced ? 0 : 420, easing: Easing.bezier(0.2, 0.7, 0.2, 1), useNativeDriver: true }).start();
  }, [matted, reduced, mat]);
  // The frame as drawn: the mat's margin is a share of it, the photo scaled down whole (never cropped) to leave it.
  const [print, setPrint] = useState({ width: 0, height: 0 });
  const share = print.width > MAT * 4 ? (print.width - MAT * 2) / print.width : 1;
  const inset = matted ? { x: MAT, y: Math.round(print.height * (1 - share) / 2) } : { x: 0, y: 0 };
  const [viewer, setViewer] = useState(false);
  // The picture itself only zooms: its actions stand right under it.
  const zoom = (job: TryOnJob) => { onShow(job); if (job.result) setViewer(true); };
  const gallery = useGallerySave(result?.imageUri);
  const favorite = useSaveLook(current && result ? lookFromJob(current) : null);
  const sharing = useShareChoice(login);
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pieces = (current?.itemIds || []).map(id => items.find(item => item.id === id)).filter(Boolean) as WardrobeItem[];
  // A look that finished owes its reveal here until it has played, seen live or on coming back.
  const [revealPlayed, setRevealPlayed] = useState<string>();
  // The ledger settles as the reveal starts: from then on this keeps the placeholder in the frame until it has played.
  const [revealingId, setRevealingId] = useState<string>();
  const fieldOwed = Boolean(current && result && (revealingId === current.id || (revealPlayed !== current.id && revealLedger.owes(current.id, 'full'))));
  // The frame hugs the picture: the result's shape once known, the photo's until then.
  const frame = useFrameAspect(modelUri, result?.imageUri, busy);
  const inlineId = visible && current ? current.id : null;
  useEffect(() => { dock.showingInline(inlineId); return () => dock.showingInline(null); }, [inlineId, dock.showingInline]);
  const fullHeight = resultPhotoHeight({ available: (viewport || estimatedViewport(windowHeight, insets.top)) - (result ? TITLE_ROOM : 0), pieces: pieces.length > 0 });
  // A result takes the whole room with its buttons; before one, the photo leaves «Вещи для примерки» peeking above the fold.
  const room = result ? fullHeight : Math.min(fullHeight, Math.round(windowHeight * STAGE_SHARE));
  // No taller than the picture at the frame's full width, so a cover's headline stands right under it.
  const [frameWidth, setFrameWidth] = useState(0);
  const photoHeight = frameWidth && frame.aspect ? Math.min(room, Math.ceil(frameWidth / frame.aspect)) : room;
  const title = current ? coverLines(current.name, pieces, t('и'), current.garments).title : '';

  // No photo to dress yet, and nothing tried on: a small cover asks for one.
  if (!modelUri && !current) {
    return <View style={{ gap: RESULT_GAP }}>
      <EmptyState icon={UserRound} title={t('Начнём с твоего фото')} hint={t('Нужно фото в полный рост')} actionLabel={t('Добавить фото')} onAction={onPickModel} />
      {error ? <Text style={styles.error}>{t(error)}</Text> : null}
    </View>;
  }

  return <View style={{ gap: RESULT_GAP }}>
    {busy && current ? <GenerationStatus label={tryOnStatusLabel(current.progress, t)} stage={current.progress?.stage} startedAt={current.createdAt} active={visible && !dock.windowUp} /> : null}
    <View style={[styles.frameBox, { height: photoHeight }]} onLayout={event => { const next = Math.round(event.nativeEvent.layout.width); setFrameWidth(value => value === next ? value : next); }}>
      <FittedFrame aspect={frame.aspect} radius={RESULT_RADIUS} holdHeight={busy || frame.settling} style={styles.frame}>
        <View style={StyleSheet.absoluteFill} onLayout={event => {
          const { width, height } = event.nativeEvent.layout;
          setPrint(value => value.width === width && value.height === height ? value : { width, height });
        }}>
          {/* The mat: the paper of the look being picked, crossing to the next as garments are chosen. */}
          {modelUri ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: mat }]}><PaperBackdrop paper={matPaper} /></Animated.View> : null}
          <Animated.View style={[StyleSheet.absoluteFill, styles.photoLayer, { transform: [{ scale: mat.interpolate({ inputRange: [0, 1], outputRange: [1, share] }) }] }]}>
            {modelUri ? <Animated.Image source={{ uri: beforeUri || modelUri }} resizeMode="contain" accessibilityLabel={t('Фото для примерки')}
              style={[StyleSheet.absoluteFill, { opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                transform: [{ scale: reduced ? 1 : fade.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }] }]} />
              : <EmptyState icon={UserRound} title={t('Начнём с твоего фото')} hint={t('Нужно фото в полный рост')} actionLabel={t('Добавить фото')} onAction={onPickModel} />}
            {result ? <Animated.View pointerEvents={showResult ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade,
              transform: [{ scale: reduced ? 1 : fade.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1] }) }] }]}>
              <AppPressable feedback={false} accessibilityRole="imagebutton" accessibilityLabel={t('Открыть во весь экран')}
                onPress={() => zoom(current!)} style={StyleSheet.absoluteFill}>
                <Image source={{ uri: result.imageUri }} resizeMode="contain" style={StyleSheet.absoluteFill} />
              </AppPressable>
            </Animated.View> : null}
            {/* The one generation picture, while it runs and until its reveal has played; then the frame's own layers, identical under it. */}
            {current && (busy || fieldOwed) ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <DevelopingImage key={current.id} revealKey={current.id} photoUri={current.progress?.previewUrl || modelUri || null} resultUri={result?.imageUri || null} developing={busy} isDark={isDark} startedAt={current.createdAt} stage={current.progress?.stage}
                active={visible && !dock.windowUp} onRevealStart={() => { setRevealingId(current.id); successHaptic(); }} onRevealEnd={() => { setRevealPlayed(current.id); setRevealingId(undefined); }}>
                {result ? <Image source={{ uri: result.imageUri }} resizeMode="contain" style={StyleSheet.absoluteFill} /> : null}
              </DevelopingImage>
            </View> : null}
          </Animated.View>
          {/* The controls stand on the photo itself, inside the mat. */}
          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { top: inset.y, bottom: inset.y, left: inset.x, right: inset.x }]}>
            <ResultPhotoControls onShare={result && current ? () => sharing.offer({ uri: result.imageUri, items: pieces, title: current.name }) : undefined}
              compare={result && beforeUri && !fieldOwed ? { before: !after, onToggle: () => setAfter(value => !value) } : undefined}>
              {modelUri && !busy ? <PhotoButton icon={Pencil} a11y={t('Заменить фото')} onPress={onPickModel} /> : null}
            </ResultPhotoControls>
            {current && !result && !busy ? <Glass blur radius={14} style={styles.caption}>
              <View style={styles.captionInner}>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={styles.captionTitle} numberOfLines={2}>{title}</Text>
                  {current.error ? <Text style={styles.captionError} numberOfLines={3}>{t(current.error)}</Text>
                    : <Text style={styles.captionMeta}>{t('Примерка не завершена')}</Text>}
                </View>
                {!result && current.status === 'retry' ? <Pill size="icon" icon={RefreshCw} loading={checkingId === current.id} haptics={false}
                  accessibilityLabel={t('Проверить результат')}
                  onPress={() => { const id = current.id; setCheckingId(id); void store.poll(current).finally(() => setCheckingId(value => value === id ? null : value)); }} /> : null}
              </View>
            </Glass> : null}
          </View>
        </View>
      </FittedFrame>
    </View>
    {current && result ? <View style={styles.under}>
      <Text accessibilityRole="header" style={styles.coverTitle} numberOfLines={2}>{title}</Text>
      <Text style={styles.coverDate}>{formatLookDate(result.updatedAt, localeFor(lang))}</Text>
    </View> : null}
    {busy && current ? <PillButton variant="secondary" label={t('Открыть примерку')} onPress={() => dock.open(current.id)} />
      : current && result ? <>
        <ResultPieces items={pieces.map(item => ({ id: item.id, name: item.name, imageUri: item.imageUri, item }))} />
        <ResultActions gallery={gallery} save={favorite} againDisabled={!pieces.length} onAgain={() => onRedo(current)} />
      </> : current && !result ? <PillButton variant="secondary" icon={RefreshCw} label={t('Попробовать снова')} disabled={!pieces.length} onPress={() => onRedo(current)} /> : null}
    {error ? <Text style={styles.error}>{t(error)}</Text> : null}
    <PhotoViewer uri={viewer && result ? result.imageUri : null} onClose={() => setViewer(false)} />
    {sharing.sheet}
  </View>;
}

/** The last try-ons of the durable journal as small covers, each in a thin frame of its look's paper: one tap brings it into the stage. */
function RecentTryOns({ recent, items, currentId, onShow, onOpenHistory }: {
  recent: TryOnJob[]; items: WardrobeItem[]; currentId?: string; onShow: (job: TryOnJob) => void; onOpenHistory?: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const { colors: c } = useTheme();
  if (!recent.length) return null;
  return <View style={styles.recent}>
    <View style={styles.sectionHead}>
      <Text accessibilityRole="header" style={[TYPE.sectionTitle, styles.sectionTitle]}>{t('Недавние примерки')}</Text>
      {onOpenHistory ? <AppPressable accessibilityRole="button" accessibilityLabel={t('Вся история')} onPress={onOpenHistory} hitSlop={8}>
        <Text style={styles.sectionLink}>{t('Все')}</Text>
      </AppPressable> : null}
    </View>
    <SheetStrip showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentRow}>
      {recent.map(job => {
        const on = job.id === currentId;
        const present = job.itemIds.flatMap(id => items.filter(item => item.id === id));
        // A look whose pieces have all left the wardrobe still gets a paper: by its own id.
        const paper = present.length ? paperForLook(present) : paperFor({ id: job.id });
        const { ink } = onPaper(paper);
        return <AppPressable key={job.id} haptics="selection" accessibilityRole="button" accessibilityLabel={t('Открыть примерку: {name}', { name: job.name })}
          accessibilityState={{ selected: on }} onPress={() => onShow(job)}
          style={[styles.coverRing, { borderColor: on ? c.text : 'transparent' }]}>
          <View style={[styles.cover, { backgroundColor: PAPERS[paper].hex }]}>
            {job.result ? <Image source={{ uri: job.result.imageUri }} resizeMode="contain" style={styles.coverPhoto} />
              : <View style={styles.coverState}>
                {job.status === 'pending' ? <ActivityIndicator color={ink} /> : <RefreshCw color={ink} size={20} strokeWidth={1.6} />}
              </View>}
          </View>
        </AppPressable>;
      })}
    </SheetStrip>
  </View>;
}

/** A photo with its own ground, on its paper: a print in a thin white border, in the photo's own shape. */
function PrintOnPaper({ uri, onError }: { uri: string; onError: () => void }) {
  const aspect = useImageAspect(uri) || 3 / 4;
  // The room on the tile is 78 % × 80 % of a 4:5 tile: a photo taller than that fills its height, a wider one its width.
  const tall = aspect <= 0.78;
  return (
    <View style={[printStyles.frame, tall ? { height: '80%' } : { width: '78%' }, { aspectRatio: aspect }]}>
      <Image source={{ uri }} resizeMode="contain" onError={onError} style={printStyles.photo} />
    </View>
  );
}

/**
 * A garment to pick: on its own sheet of paper, flat, a cut-out standing bare on it and a photo with a ground as a print.
 * Chosen, an ink check sits in its corner. A wardrobe can hold hundreds, so the tile is memoised and drawn flat: no
 * sweep, grain or blur of its own.
 */
const PickTile = memo(function PickTile({ item, selected, disabled, status, onToggle }: {
  item: WardrobeItem; selected: boolean; disabled: boolean; status?: string; onToggle: (item: WardrobeItem) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [item.imageUri]);
  const paper = paperFor(item);
  const { ink, soft } = onPaper(paper);
  const hex = PAPERS[paper].hex;
  const missing = t(failed ? 'Фото недоступно' : 'Нет фото');
  const shown = Boolean(item.imageUri && !failed);
  return (
    <AppPressable haptics="selection" onPress={() => onToggle(item)} disabled={disabled} accessibilityRole="checkbox"
      accessibilityLabel={item.name} accessibilityState={{ checked: selected, disabled }} style={styles.pick}>
      {/* The paper keeps its colour in either theme; a piece that can't be tried on is faded on it, and says why. */}
      <View style={[styles.tile, { backgroundColor: hex }]}>
        {shown && item.imageUri ? <View style={[styles.tilePiece, disabled && styles.tileOff]}>{isCutout(item.imageUri)
          ? <Image source={{ uri: item.imageUri }} resizeMode="contain" onError={() => setFailed(true)} style={styles.tileCutout} />
          : <PrintOnPaper uri={item.imageUri} onError={() => setFailed(true)} />}</View>
          : <View style={styles.tileMissing}>
            {failed ? <ImageOff size={28} strokeWidth={1.2} color={soft} /> : <Shirt size={32} strokeWidth={1.2} color={soft} />}
            <Text style={[styles.tileMissingText, { color: soft }]}>{missing}</Text>
          </View>}
        {selected ? <View style={[styles.check, { backgroundColor: ink }]}><Check size={15} strokeWidth={2.4} color={hex} /></View> : null}
        {status && (shown || status !== missing) ? <Text style={[styles.tileStatus, { color: ink }]} numberOfLines={2}>{status}</Text> : null}
      </View>
      <Text style={styles.tileName} numberOfLines={2}>{item.name}</Text>
    </AppPressable>
  );
});

const printStyles = StyleSheet.create({
  frame: { backgroundColor: '#FFFFFF', padding: 4, borderRadius: 2 },
  photo: { flex: 1 }
});

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  content: { gap: 16, paddingBottom: 20 },
  pickerHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, rowGap: 2, flexWrap: 'wrap', marginTop: 8 },
  sectionTitle: { color: c.text, flexShrink: 1 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  sectionLink: { ...font('medium'), color: c.text, fontSize: 14, lineHeight: 18, textDecorationLine: 'underline' },
  muted: { ...font('regular'), color: c.muted, fontSize: 13, lineHeight: 18 },
  error: { ...font('regular'), color: c.danger, fontSize: 13, lineHeight: 18 },
  link: { ...font('medium'), color: c.text, fontSize: 13, lineHeight: 18, paddingVertical: 8, textDecorationLine: 'underline' },
  frameBox: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  frame: { flex: 1 },
  photoLayer: { borderRadius: RESULT_RADIUS, overflow: 'hidden' },
  // The headline and its date side by side; a long pair puts the date under the headline rather than past the edge.
  under: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, rowGap: 2 },
  coverTitle: { ...serif('light'), color: c.text, fontSize: 24, lineHeight: 28, letterSpacing: -0.2, flexShrink: 1 },
  coverDate: { ...font('regular'), color: c.muted, fontSize: 12, lineHeight: 16, flexShrink: 0 },
  caption: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  captionInner: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  captionTitle: { ...serif('regular'), color: c.text, fontSize: 16, lineHeight: 20 },
  captionMeta: { ...font('regular'), color: c.muted, fontSize: 12, lineHeight: 16 },
  captionError: { ...font('regular'), color: c.danger, fontSize: 12, lineHeight: 16 },
  recent: { gap: 12, marginTop: 8 },
  recentRow: { gap: 8, paddingVertical: 2 },
  coverRing: { borderRadius: RESULT_RADIUS + 3, borderWidth: 1.5, padding: 2 },
  cover: { width: 64, height: 86, borderRadius: RESULT_RADIUS, padding: 3, overflow: 'hidden' },
  coverPhoto: { flex: 1 },
  coverState: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  searchBar: { height: 44 },
  searchInner: { flex: 1, flexDirection: 'row', gap: 10, alignItems: 'center', paddingHorizontal: 16 },
  searchInput: { ...font('regular'), flex: 1, minWidth: 0, color: c.text, fontSize: 15, height: '100%' },
  filters: { gap: 0 },
  layerHint: { ...font('regular'), color: c.muted, fontSize: 13, lineHeight: 18 },
  selected: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingVertical: 3, paddingLeft: 4, paddingRight: 12, maxWidth: '100%', borderRadius: 999, borderWidth: 1, backgroundColor: c.background },
  chosenSwatch: { width: 32, height: 32, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  // Inside the circle, whole: a photo with corners never meets the rim.
  chosenCutout: { width: '70%', height: '70%' },
  chosenName: { ...font('medium'), color: c.text, fontSize: 13, lineHeight: 17, flexShrink: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GRID_GAP, rowGap: 18 },
  pick: { gap: 8 },
  tile: { width: '100%', aspectRatio: 0.8, borderRadius: RESULT_RADIUS, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  tilePiece: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  tileOff: { opacity: 0.4 },
  tileCutout: { width: '80%', height: '80%' },
  tileMissing: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
  tileMissingText: { ...font('regular'), fontSize: 12, lineHeight: 16, textAlign: 'center' },
  check: { position: 'absolute', right: 8, top: 8, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tileStatus: { ...font('medium'), position: 'absolute', left: 10, right: 10, bottom: 8, fontSize: 12, lineHeight: 16 },
  tileName: { ...serif('light'), color: c.text, fontSize: 16, lineHeight: 20, paddingHorizontal: 2 }
});
