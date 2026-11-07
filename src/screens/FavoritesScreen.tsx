import { PersonStanding, Heart, Palette, Pencil, Scissors, Shirt, Trash2 } from 'lucide-react-native';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SheetStrip } from '../components/ui/FormScrollView';
import { memo, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTryOnJobs } from '../components/TryOnJobsContext';
import { Chip } from '../components/Chip';
import { formatLookDate } from '../domain/lookDate';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppDialog } from '../components/AppDialog';
import { ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../constants/ThemeContext';
import { useT, localeFor, useLanguage } from '../constants/i18n';
import { GeneratedLook } from '../types/looks';
import { WardrobeItem } from '../data/mock';
import { AppPressable } from '../components/AppPressable';
import { reanchorTryOnUri } from '../services/tryOnPhotos';
import { bareTwin, piecesChanged } from '../domain/favorites';
import { LookEditor } from '../components/LookEditor';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { FadeInView } from '../components/ui/FadeInView';
import { Glass, Pill } from '../components/studio/Glass';
import { GarmentImage } from '../components/studio/Garment';
import { gridCount, gridLook } from '../components/studio/lookLayout';
import { FittedImage } from '../components/ui/FittedFrame';
import { useImageAspect } from '../components/studio/useImageAspect';
import { StudioSheet } from '../components/studio/StudioSheet';
import { PhotoViewer, ResultActions, ResultPhotoControls, ResultPicture, ResultPieces, useGallerySave } from '../components/ResultKit';
import { useSaveLook, useFavorites } from '../components/SaveLook';
import { useShareChoice } from '../components/SharePoster';
import { font, INK_FAINT, SHEET_CLOSE_MS, studioTint } from '../components/studio/studio';
import { GenerationHistory } from '../components/GenerationHistory';
import { useGenerationDock } from '../components/GenerationDock';
import { canTryOn } from '../components/onboarding/firstLookLogic';
import { GarmentOptions } from '../domain/garmentOptions';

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
  /** To the fitting room, to pick garments: the empty lists' button. */
  onGoToBuilder?: () => void;
  /** @deprecated Try-ons start right here in the generation window (useGenerationDock); kept so older callers compile, unused. */
  onTryOn?: (itemIds: string[]) => void;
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

// Card heights from the mock-up, so the two columns step against each other.
const HEIGHTS = [[250, 210, 236], [210, 250, 224]];
const GAP = 12;
const CAPTION_ROOM = 62;
const PIECES_LOW = 112;
const PIECES_TALL = 156;
const RIGHT_OFFSET = 32;

const lookTitle = (look: GeneratedLook, t: (key: string) => string) => look.title.split(' + ').map(part => t(part)).join(' + ');

type CardProps = {
  look: GeneratedLook;
  height: number;
  width: number;
  index: number;
  itemsById: Record<string, WardrobeItem>;
  onOpen: (id: string) => void;
};

// Memoised like the wardrobe's item card: a card with a try-on picture should not redraw on unrelated updates.
const FavoriteCard = memo(function FavoriteCard({ look, height, width, index, itemsById, onOpen }: CardProps) {
  const t = useT();
  const { colors: c, isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const lookItems = useMemo(() => look.itemIds.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[], [look.itemIds, itemsById]);
  const tryOnUri = reanchorTryOnUri(look.tryOnImageUri);
  // A picture that can't be read any more (an old link long gone) leaves its look to the pieces, with no empty frame.
  const aspect = useImageAspect(tryOnUri);
  const shownTryOn = aspect === null ? null : tryOnUri;
  const piecesHeight = shownTryOn ? (gridCount(lookItems) >= 4 ? PIECES_TALL : PIECES_LOW) : height - CAPTION_ROOM;
  const placed = useMemo(() => (!width ? [] : gridLook(lookItems, width, piecesHeight)), [lookItems, width, piecesHeight]);
  // The try-on on top in its own shape, the pieces under it: the card is as tall as the two together, so neither stands in a blank frame.
  const tryOnHeight = shownTryOn ? Math.round(Math.min(width * 1.7, Math.max(width * 0.9, width / (aspect || 0.75)))) : 0;
  const cardHeight = shownTryOn ? tryOnHeight + (placed.length ? piecesHeight : 0) + CAPTION_ROOM : height;
  const byId = new Map(lookItems.map(item => [item.id, item]));
  const tint = studioTint(lookItems.find(item => item.id === placed[0]?.id));
  const title = lookTitle(look, t);
  return (
    <FadeInView delay={Math.min(index, 6) * 70}>
      <AppPressable accessibilityRole="button" accessibilityLabel={title} onPress={() => onOpen(look.id)} style={[styles.card, { height: cardHeight }]}>
        <LinearGradient colors={isDark ? ['#2A2D32', '#1C1F23'] : ['#FFFFFF', tint || '#E4E4E1']} style={StyleSheet.absoluteFill} />
        {shownTryOn ? <FittedImage uri={shownTryOn} radius={26} style={{ width, height: tryOnHeight }} /> : null}
            {placed.length ? placed.map(piece => (
              <View key={piece.id} pointerEvents="none" style={{ position: 'absolute', left: piece.x, top: tryOnHeight + piece.y, width: piece.w, height: piece.h }}>
                <GarmentImage item={byId.get(piece.id)} print printRadius={Math.min(16, piece.w * 0.14)} style={{ width: piece.w, height: piece.h }} />
              </View>
            )) : shownTryOn ? null : <View style={[styles.emptyPieces, { bottom: CAPTION_ROOM }]}><Shirt size={40} strokeWidth={1} color={INK_FAINT} /></View>}
        <Glass radius={18} style={styles.caption}>
          <View style={styles.captionText}>
            <Text style={[font('semibold'), styles.captionTitle]} numberOfLines={2}>{title}</Text>
            {look.event ? <Text style={[font('regular'), styles.captionEvent, { color: isDark ? '#D0D3D8' : '#4F555C' }]} numberOfLines={1}>{t(look.event)}</Text> : null}
          </View>
        </Glass>
      </AppPressable>
    </FadeInView>
  );
});

export function FavoritesScreen({ looks, items, modelUri, onRemove, onEdit, onGoToBuilder, beautyAdvice, initialPart = 'favorites', historyItemId, request, onOpenItem }: FavoritesScreenProps) {
  const Alert = useAppDialog();
  const styles = useThemedStyles(makeStyles);
  const { colors: c } = useTheme();
  const t = useT();
  const { lang } = useLanguage();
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
  // A glass track with the open part as a black pill sliding along it.
  const segmentAnim = useRef(new Animated.Value(part === 'history' ? 1 : 0)).current;
  const [segmentWidth, setSegmentWidth] = useState(0);
  useEffect(() => {
    Animated.spring(segmentAnim, { toValue: part === 'history' ? 1 : 0, friction: 9, tension: 90, useNativeDriver: true }).start();
  }, [part, segmentAnim]);
  const segmentThumbWidth = segmentWidth > 0 ? (segmentWidth - 6) / 2 : 0;
  const segmentTab = (value: FavoritesPart, label: string) => (
    <AppPressable haptics accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: part === value }} style={styles.segmentTab} onPress={() => setPart(value)}>
      <Text style={[styles.segmentText, part === value && styles.segmentTextActive]}>{label}</Text>
    </AppPressable>
  );
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [gridWidth, setGridWidth] = useState(0);
  const itemsById = useMemo(() => Object.fromEntries(items.map(item => [item.id, item])), [items]);

  const shown = useMemo(() => (filter === 'tried' ? looks.filter(look => reanchorTryOnUri(look.tryOnImageUri)) : looks), [filter, looks]);
  const columnWidth = gridWidth > 0 ? Math.floor((gridWidth - GAP) / 2) : 0;
  const columns = [0, 1].map(col => shown.map((look, index) => ({ look, index })).filter(({ index }) => index % 2 === col));
  const current = looks.find(look => look.id === openId) || null;
  // The sheet keeps the look it showed while it slides out (also after the look was deleted or the list emptied).
  const lastOpen = useRef<GeneratedLook | null>(null);
  if (current) lastOpen.current = current;
  const open = current || lastOpen.current;

  const handleRemove = useCallback(
    (id: string) => {
      // A try-on that joined a look saved bare takes only itself away.
      const joined = looks.some(look => look.id === id && look.joined);
      Alert.alert(t(joined ? 'Убрать примерку?' : 'Удалить образ?'), t(joined ? 'Образ останется в избранном без примерки.' : 'Вернуть её не получится.'), [
        { text: t('Отмена'), style: 'cancel' },
        { text: t('Удалить'), style: 'destructive', onPress: () => { setOpenId(null); setEditing(false); onRemove(id); } }
      ]);
    },
    [looks, onRemove, t]
  );

  const close = () => { setOpenId(null); setEditing(false); };
  // A try-on starts right here, in the generation window over this tab: the user stays on «Образы» and the corner keeps the job.
  // Nothing in this wardrobe to try on: off to the fitting room to pick.
  const tryOn = (ids: string[], preset?: { options?: GarmentOptions; name?: string }) => {
    const present = ids.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[];
    if (present.length) dock.prepare(present, preset); else onGoToBuilder?.();
  };
  // From the sheet: it slides away first, as iOS drops a window opened meanwhile.
  const tryOnLook = (look: GeneratedLook) => {
    const ids = look.itemIds.filter(id => itemsById[id]);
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

  const header = <>
    <ScreenHeader
      title={t('Образы')}
      right={part === 'favorites' && looks.length ? <Text style={[font('regular'), styles.count]}>{t('Образов: {count}', { count: shown.length })}</Text> : undefined}
    />
    <Glass style={styles.segmentGlass}>
      <View accessibilityRole="tablist" style={styles.segment} onLayout={(e) => setSegmentWidth(e.nativeEvent.layout.width)}>
        {segmentThumbWidth > 0 ? (
          <Animated.View pointerEvents="none" style={[styles.segmentThumb, { width: segmentThumbWidth,
            transform: [{ translateX: segmentAnim.interpolate({ inputRange: [0, 1], outputRange: [0, segmentThumbWidth] }) }] }]} />
        ) : null}
        {segmentTab('favorites', t('Избранное'))}
        {segmentTab('history', t('Все примерки'))}
      </View>
    </Glass>
  </>;

  const openItems = open ? (open.itemIds.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[]) : [];
  // «Примерить» only where the look still has a garment the try-on can put on.
  const openTryable = openItems.some(canTryOn);
  const openTryOn = open ? reanchorTryOnUri(open.tryOnImageUri) : undefined;
  const meta = open
    ? [t(open.event), t(open.style).toLocaleLowerCase(), open.weather?.toLocaleLowerCase(), open.tryOnUpdatedAt ? formatLookDate(open.tryOnUpdatedAt, localeFor(lang)) : ''].filter(Boolean)
    : [];

  const beautyPanel = open && beautyAdvice && (open.makeup || open.hair) ? (
    <View style={styles.beauty}>
      {open.makeup ? (
        <View style={styles.beautyRow}>
          <Palette size={19} strokeWidth={1.6} color={c.muted} />
          <View style={styles.beautyBody}>
            <Text style={[font('semibold'), styles.beautyTitle]}>{t('Макияж')}</Text>
            <Text style={[font('regular'), styles.beautyText]}>{t(open.makeup)}</Text>
          </View>
        </View>
      ) : null}
      {open.makeup && open.hair ? <View style={styles.hairline} /> : null}
      {open.hair ? (
        <View style={styles.beautyRow}>
          <Scissors size={19} strokeWidth={1.6} color={c.muted} />
          <View style={styles.beautyBody}>
            <Text style={[font('semibold'), styles.beautyTitle]}>{t('Укладка')}</Text>
            <Text style={[font('regular'), styles.beautyText]}>{t(open.hair)}</Text>
          </View>
        </View>
      ) : null}
    </View>
  ) : null;

  return (
    <View style={styles.container}>
      {header}

      {part === 'history' ? (
        <GenerationHistory items={items} itemId={historyFilter} onFilter={setHistoryFilter} onOpenItem={onOpenItem} onTryOn={tryOn} />
      ) : !looks.length ? (
        <EmptyState
          icon={Heart}
          title={t('Здесь будут образы, которые запали в душу')}
          hint={t('Нажми на сердце у образа в «Идеях» или у готовой примерки, и он останется здесь.')}
          actionLabel={onGoToBuilder ? t('Собрать образ') : undefined}
          onAction={onGoToBuilder}
        />
      ) : <>
      <View style={styles.filters}>
        {(['all', 'tried'] as Filter[]).map(value => (
          <Chip key={value} label={t(value === 'all' ? 'Все' : 'С примеркой')} active={filter === value} onPress={() => setFilter(value)} />
        ))}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {!shown.length ? (
          <EmptyState title={t('Пока ничего не примерено')} hint={t('Примерь любой образ на себе, и он появится здесь.')} />
        ) : (
          <View style={styles.grid} onLayout={event => setGridWidth(event.nativeEvent.layout.width)}>
            {columns.map((column, col) => (
              <View key={col} style={[styles.column, col === 1 && { paddingTop: RIGHT_OFFSET }]}>
                {column.map(({ look, index }, k) => (
                  <FavoriteCard key={look.id} look={look} index={index} width={columnWidth} height={HEIGHTS[col][k % 3]} itemsById={itemsById} onOpen={setOpenId} />
                ))}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      </>}

      <StudioSheet visible={Boolean(current)} title={open ? (editing ? t('Редактировать образ') : lookTitle(open, t)) : ''} onClose={close} height={editing ? '88%' : openTryOn ? '92%' : undefined} scroll={editing || !openTryOn}>
        {open && editing ? (
          <LookEditor key={open.id} title={lookTitle(open, t)} itemIds={open.itemIds} items={items} onCancel={() => setEditing(false)}
            onSave={(title, itemIds) => saveEdit(open, title === lookTitle(open, t) ? open.title : title, itemIds)} />
        ) : open && openTryOn ? (
          <FavoriteResult look={open} uri={openTryOn} items={openItems} meta={meta.join(', ')} beauty={beautyPanel}
            onPreview={uri => setPreviewUri(uri)} onRemove={() => handleRemove(open.id)} onEdit={() => setEditing(true)}
            onTryOn={openTryable ? () => tryOnLook(open) : undefined} />
        ) : open ? (
          <>
            <Text style={[font('regular'), styles.meta]}>{meta.join(', ')}</Text>

            {openItems.length ? (
              <SheetStrip showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.pieces}>
                {openItems.map(item => (
                  <View key={item.id} style={styles.piece}>
                    <View style={styles.pieceStage}>
                      <GarmentImage item={item} print printRadius={14} style={styles.pieceImage} />
                    </View>
                    <Text style={[font('regular'), styles.pieceName]} numberOfLines={1}>{item.name}</Text>
                  </View>
                ))}
              </SheetStrip>
            ) : null}

            {beautyPanel}

            <View style={styles.actions}>
              {openTryable ? (
                <Pill variant="primary" icon={PersonStanding} title={t('Примерить')} onPress={() => tryOnLook(open)} />
              ) : null}
              <Pill icon={Pencil} title={t('Изменить')} onPress={() => setEditing(true)} />
              <Pill icon={Trash2} title={t('Удалить')} iconColor={c.danger} onPress={() => handleRemove(open.id)} />
            </View>
          </>
        ) : null}
        {/* The try-on full screen opens from inside the sheet: on iOS a window opened beside an open sheet never shows. */}
        <PhotoViewer inSheet uri={previewUri} onClose={() => setPreviewUri(null)} />
      </StudioSheet>
    </View>
  );
}

/** A favourite with a try-on: the same photo, thumbnails and three buttons as every result; its advice opens over the photo so nothing scrolls. */
function FavoriteResult({ look, uri, items, meta, beauty, onPreview, onRemove, onEdit, onTryOn }: {
  look: GeneratedLook; uri: string; items: WardrobeItem[]; meta: string; beauty: ReactNode; onPreview: (uri: string) => void; onRemove: () => void; onEdit: () => void; onTryOn?: () => void;
}) {
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const { colors: c } = useTheme();
  const { login } = useFavorites();
  const gallery = useGallerySave(uri);
  const save = useSaveLook(look);
  const sharing = useShareChoice(login);
  const [advice, setAdvice] = useState(false);
  const [before, setBefore] = useState(false);
  // «Before» is the photo this look was made from, as the journal remembers it; none on record means no comparison, not a wrong one.
  const { jobs } = useTryOnJobs();
  const beforeUri = jobs.find(job => job.result && (job.result.imageUri === uri || job.result.imageUri === look.tryOnSourceUri))?.sourceUri;
  const shown = before && beforeUri ? beforeUri : uri;
  return <>
    {meta ? <Text style={[font('regular'), styles.meta]} numberOfLines={1}>{meta}</Text> : null}
    {advice ? <ScrollView style={styles.resultPhoto}>{beauty}</ScrollView> : null}
    {advice ? <Pill size="sm" icon={Palette} title={t('Примерка')} style={{ alignSelf: 'flex-start' }} onPress={() => setAdvice(false)} /> : (
      <ResultPicture uri={shown} onOpen={() => onPreview(shown)}>
        <ResultPhotoControls onShare={() => sharing.offer({ uri, items, title: look.title })} compare={beforeUri ? { before, onToggle: () => setBefore(value => !value) } : undefined}>
          <Pill size="sm" icon={Pencil} accessibilityLabel={t('Изменить')} onPress={onEdit} />
          {beauty ? <Pill size="sm" icon={Palette} accessibilityLabel={t('Макияж и укладка')} onPress={() => setAdvice(true)} /> : null}
          <Pill size="sm" icon={Trash2} iconColor={c.danger} accessibilityLabel={t('Удалить')} onPress={onRemove} />
        </ResultPhotoControls>
      </ResultPicture>
    )}
    {look.tryOnWarning ? <Text style={[font('regular'), styles.meta]} numberOfLines={2}>{look.tryOnWarning.split(' · ').map(part => t(part)).join(' · ')}</Text> : null}
    <ResultPieces items={items.map(item => ({ id: item.id, name: item.name, imageUri: item.imageUri }))} />
    <ResultActions gallery={gallery} save={save} onUnsave={onRemove} againDisabled={!onTryOn || !items.length} onAgain={() => onTryOn?.()} />
    {sharing.sheet}
  </>;
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  resultPhoto: { flex: 1, minHeight: 150 },
  container: { flex: 1 },
  count: { fontSize: 13, color: c.muted },
  segmentGlass: { marginBottom: 14 },
  segment: { flexDirection: 'row', padding: 3, height: 44 },
  segmentThumb: { position: 'absolute', top: 3, bottom: 3, left: 3, borderRadius: 999, backgroundColor: c.text },
  segmentTab: { flex: 1, flexBasis: 0, minWidth: 0, borderRadius: 999, justifyContent: 'center', alignItems: 'center' },
  segmentText: { ...font('semibold'), fontSize: 13, color: c.text, opacity: 0.78 },
  segmentTextActive: { color: c.background, opacity: 1 },
  filters: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  word: { fontSize: 13, lineHeight: 18, color: c.muted },
  scroll: { paddingBottom: 32 },
  grid: { flexDirection: 'row', gap: GAP, alignItems: 'flex-start' },
  column: { flex: 1, gap: GAP },
  card: {
    borderRadius: 26,
    overflow: 'hidden',
    backgroundColor: c.surface,
    shadowColor: '#14191E',
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 14 }
  },
  emptyPieces: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  caption: { position: 'absolute', left: 8, right: 8, bottom: 8 },
  captionText: { paddingHorizontal: 12, paddingVertical: 8 },
  captionTitle: { fontSize: 13, lineHeight: 17, color: c.text },
  captionEvent: { fontSize: 12, lineHeight: 16 },
  meta: { fontSize: 13, lineHeight: 19, color: c.muted },
  bleed: { marginHorizontal: -20 },
  pieces: { gap: 12, paddingHorizontal: 20 },
  piece: { width: 96, gap: 6 },
  pieceStage: { width: 96, height: 120, borderRadius: 18, backgroundColor: c.stage, overflow: 'hidden' },
  pieceImage: { width: 96, height: 120 },
  pieceName: { fontSize: 12, lineHeight: 16, color: c.muted },
  beauty: { gap: 12 },
  beautyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  beautyBody: { flex: 1, gap: 2 },
  beautyTitle: { fontSize: 14, lineHeight: 20, color: c.text },
  beautyText: { fontSize: 13, lineHeight: 19, color: c.muted },
  hairline: { height: StyleSheet.hairlineWidth * 2, backgroundColor: c.border, marginLeft: 33 },
  actions: { gap: 10, marginTop: 4 }
});
