import { PersonStanding, Heart, Palette, Pencil, Scissors, Trash2 } from 'lucide-react-native';
import { Animated, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SheetStrip } from '../components/ui/FormScrollView';
import { memo, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTryOnJobs } from '../components/TryOnJobsContext';
import { Chip } from '../components/Chip';
import { formatLookDate } from '../domain/lookDate';
import { useAppDialog } from '../components/AppDialog';
import { RADII, ThemeColors } from '../constants/theme';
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
import { PillButton } from '../components/ui/PillButton';
import { Pill } from '../components/studio/Glass';
import { GarmentImage } from '../components/studio/Garment';
import { FittedImage } from '../components/ui/FittedFrame';
import { useImageAspect } from '../components/studio/useImageAspect';
import { StudioSheet } from '../components/studio/StudioSheet';
import { PaperSurface } from '../components/studio/PaperBackdrop';
import { paperFor, paperForLook } from '../components/studio/paper';
import { PhotoViewer, ResultActions, ResultPhotoControls, ResultPicture, ResultPieces, useGallerySave } from '../components/ResultKit';
import { useSaveLook, useFavorites } from '../components/SaveLook';
import { useShareChoice } from '../components/SharePoster';
import { font, hairline, SHEET_CLOSE_MS, useReducedMotion } from '../components/studio/studio';
import { coverDate, LookCover } from '../components/LookCollage';
import { GenerationHistory } from '../components/GenerationHistory';
import { TryOnPreset, useGenerationDock } from '../components/GenerationDock';
import { canTryOn } from '../components/onboarding/firstLookLogic';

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

const GAP = 12;

const lookTitle = (look: GeneratedLook, t: (key: string) => string) => look.title.split(' + ').map(part => t(part)).join(' + ');

type CoverProps = {
  look: GeneratedLook;
  width: number;
  itemsById: Record<string, WardrobeItem>;
  onOpen: (id: string) => void;
};

// Memoised like the wardrobe's item card: a cover with a try-on picture should not redraw on unrelated updates.
const FavoriteCover = memo(function FavoriteCover({ look, width, itemsById, onOpen }: CoverProps) {
  const t = useT();
  const { lang } = useLanguage();
  const lookItems = useMemo(() => look.itemIds.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[], [look.itemIds, itemsById]);
  const tryOnUri = reanchorTryOnUri(look.tryOnImageUri);
  // A picture that can't be read any more (an old link long gone) leaves its look to the collage, with no empty frame.
  const aspect = useImageAspect(tryOnUri);
  const shownTryOn = aspect === null ? null : tryOnUri;
  const title = lookTitle(look, t);
  // Two facts at most, side by side in one quiet line: when it was tried on, else how many pieces it has.
  const meta = shownTryOn && look.tryOnUpdatedAt ? coverDate(look.tryOnUpdatedAt, localeFor(lang)) : lookItems.length ? t('Вещей: {count}', { count: lookItems.length }) : '';
  return <LookCover items={lookItems} paper={paperForLook(lookItems)} width={width} title={title} meta={meta} onPress={() => onOpen(look.id)}
    picture={shownTryOn ? <FittedImage uri={shownTryOn} radius={3} style={StyleSheet.absoluteFill} /> : null} />;
});

export function FavoritesScreen({ looks, items, modelUri, onRemove, onEdit, onGoToBuilder, beautyAdvice, initialPart = 'favorites', historyItemId, request, onOpenItem }: FavoritesScreenProps) {
  const Alert = useAppDialog();
  const styles = useThemedStyles(makeStyles);
  const { colors: c, isDark } = useTheme();
  const t = useT();
  const { lang } = useLanguage();
  const reduced = useReducedMotion();
  // Two pills side by side on the narrowest phones: the words alone, so «Изменить» stands whole beside «Удалить».
  const pairIcons = useWindowDimensions().width >= 360;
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
  // An outlined track with the open part as an ink pill sliding along it.
  const segmentAnim = useRef(new Animated.Value(part === 'history' ? 1 : 0)).current;
  const [segmentWidth, setSegmentWidth] = useState(0);
  useEffect(() => {
    if (reduced) { segmentAnim.setValue(part === 'history' ? 1 : 0); return; }
    Animated.spring(segmentAnim, { toValue: part === 'history' ? 1 : 0, friction: 9, tension: 90, useNativeDriver: true }).start();
  }, [part, segmentAnim, reduced]);
  const segmentThumbWidth = segmentWidth > 0 ? (segmentWidth - 2 * SEGMENT_INSET) / 2 : 0;
  const segmentTab = (value: FavoritesPart, label: string) => (
    <AppPressable haptics="selection" accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: part === value }} style={styles.segmentTab} onPress={() => setPart(value)}>
      <Text style={[font('medium'), styles.segmentText, { color: part === value ? c.background : c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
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
  // `ids` are the look's own, gone pieces included: the dock then shows what is left instead of starting it (piecesMissing).
  const tryOn = (ids: string[], preset?: TryOnPreset) => {
    const present = ids.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[];
    if (present.length) dock.prepare(present, { ...preset, itemIds: ids }); else onGoToBuilder?.();
  };
  // From the sheet: it slides away first, as iOS drops a window opened meanwhile.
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

  const header = <>
    <ScreenHeader
      title={t('Образы')}
      right={part === 'favorites' && looks.length ? <Text style={[font('regular'), styles.count]}>{t('Образов: {count}', { count: shown.length })}</Text> : undefined}
    />
    <View accessibilityRole="tablist" style={[styles.segment, { borderColor: hairline(isDark) }]} onLayout={(e) => setSegmentWidth(e.nativeEvent.layout.width)}>
      {segmentThumbWidth > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.segmentThumb, { width: segmentThumbWidth,
          transform: [{ translateX: segmentAnim.interpolate({ inputRange: [0, 1], outputRange: [0, segmentThumbWidth] }) }] }]} />
      ) : null}
      {segmentTab('favorites', t('Избранное'))}
      {segmentTab('history', t('Все примерки'))}
    </View>
  </>;

  const openItems = open ? (open.itemIds.map(id => itemsById[id]).filter(Boolean) as WardrobeItem[]) : [];
  // «Примерить» only where the look still has a garment the try-on can put on.
  const openTryable = openItems.some(canTryOn);
  const openTryOn = open ? reanchorTryOnUri(open.tryOnImageUri) : undefined;
  const meta = open
    ? [t(open.event), t(open.style).toLocaleLowerCase(), open.weather, open.tryOnUpdatedAt ? formatLookDate(open.tryOnUpdatedAt, localeFor(lang)) : ''].filter(Boolean)
    : [];

  const beautyPanel = open && beautyAdvice && (open.makeup || open.hair) ? (
    <View style={styles.beauty}>
      {open.makeup ? (
        <View style={styles.beautyRow}>
          <Palette size={19} strokeWidth={1.6} color={c.muted} />
          <View style={styles.beautyBody}>
            <Text style={[font('medium'), styles.beautyTitle]}>{t('Макияж')}</Text>
            <Text style={[font('regular'), styles.beautyText]}>{t(open.makeup)}</Text>
          </View>
        </View>
      ) : null}
      {open.makeup && open.hair ? <View style={styles.hairline} /> : null}
      {open.hair ? (
        <View style={styles.beautyRow}>
          <Scissors size={19} strokeWidth={1.6} color={c.muted} />
          <View style={styles.beautyBody}>
            <Text style={[font('medium'), styles.beautyTitle]}>{t('Укладка')}</Text>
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
          // A grid of covers, each look on its own paper; covers side by side share a height.
          <View style={styles.grid} onLayout={event => setGridWidth(event.nativeEvent.layout.width)}>
            {columnWidth ? shown.map(look => (
              <FavoriteCover key={look.id} look={look} width={columnWidth} itemsById={itemsById} onOpen={setOpenId} />
            )) : null}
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
            {meta.length ? <Text style={[font('regular'), styles.meta]}>{meta.join(', ')}</Text> : null}

            {openItems.length ? (
              <SheetStrip showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.pieces}>
                {openItems.map(item => (
                  <View key={item.id} style={styles.piece}>
                    {/* Each piece on its own paper, as in the wardrobe. */}
                    <View style={styles.pieceStage}>
                      <PaperSurface paper={paperFor(item)} />
                      <GarmentImage item={item} print printRadius={3} style={styles.pieceImage} />
                    </View>
                    <Text style={[font('regular'), styles.pieceName]} numberOfLines={2}>{item.name}</Text>
                  </View>
                ))}
              </SheetStrip>
            ) : null}

            {beautyPanel}

            <View style={styles.actions}>
              {openTryable ? (
                <PillButton icon={PersonStanding} label={t('Примерить')} onPress={() => tryOnLook(open)} />
              ) : null}
              <View style={styles.actionPair}>
                <PillButton variant="secondary" icon={pairIcons ? Pencil : undefined} label={t('Изменить')} onPress={() => setEditing(true)} style={styles.half} />
                <PillButton variant="secondary" icon={pairIcons ? Trash2 : undefined} label={t('Удалить')} onPress={() => handleRemove(open.id)} style={styles.half} />
              </View>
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
    {/* Several warnings stand one under another, not strung on dots. */}
    {look.tryOnWarning ? <Text style={[font('regular'), styles.meta]} numberOfLines={3}>{look.tryOnWarning.split(' · ').map(part => t(part)).join('\n')}</Text> : null}
    <ResultPieces items={items.map(item => ({ id: item.id, name: item.name, imageUri: item.imageUri }))} />
    <ResultActions gallery={gallery} save={save} onUnsave={onRemove} againDisabled={!onTryOn || !items.length} onAgain={() => onTryOn?.()} />
    {sharing.sheet}
  </>;
}

const SEGMENT_INSET = 3;

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  resultPhoto: { flex: 1, minHeight: 150 },
  container: { flex: 1 },
  count: { fontSize: 13, lineHeight: 18, color: c.muted },
  segment: { flexDirection: 'row', padding: SEGMENT_INSET, height: 46, borderRadius: 999, borderWidth: 1, marginBottom: 14 },
  segmentThumb: { position: 'absolute', top: SEGMENT_INSET, bottom: SEGMENT_INSET, left: SEGMENT_INSET, borderRadius: 999, backgroundColor: c.text },
  segmentTab: { flex: 1, flexBasis: 0, minWidth: 0, borderRadius: 999, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
  segmentText: { fontSize: 15, lineHeight: 19 },
  filters: { flexDirection: 'row', gap: 0, marginBottom: 14 },
  scroll: { paddingBottom: 32 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  meta: { fontSize: 13, lineHeight: 19, color: c.muted },
  bleed: { marginHorizontal: -20 },
  pieces: { gap: 10, paddingHorizontal: 20 },
  piece: { width: 96, gap: 6 },
  pieceStage: { width: 96, height: 120, borderRadius: RADII.print, overflow: 'hidden' },
  pieceImage: { position: 'absolute', left: 10, top: 10, width: 76, height: 100 },
  pieceName: { fontSize: 12, lineHeight: 16, color: c.muted },
  beauty: { gap: 12 },
  beautyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  beautyBody: { flex: 1, gap: 2 },
  beautyTitle: { fontSize: 15, lineHeight: 20, color: c.text },
  beautyText: { fontSize: 14, lineHeight: 20, color: c.muted },
  hairline: { height: StyleSheet.hairlineWidth * 2, backgroundColor: c.border, marginLeft: 33 },
  actions: { gap: 10, marginTop: 4 },
  actionPair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 }
});
