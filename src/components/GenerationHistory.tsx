import { useEffect, useMemo, useRef, useState } from 'react';
import { TRYON_SECTIONS } from '../domain/accessories';
import { ActivityIndicator, FlatList, Keyboard, Modal, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, History, PersonStanding, RefreshCw, X } from 'lucide-react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WardrobeItem } from '../data/mock';
import { formatLookDate } from '../domain/lookDate';
import { lookFromJob } from '../domain/favorites';
import { useSaveLook } from './SaveLook';
import { ResultActions, ResultPhotoControls, ResultPicture, ResultPieces, useGallerySave } from './ResultKit';
import { useShareChoice } from './SharePoster';
import { EmptyState } from './ui/EmptyState';
import { RESULT_GAP } from './studio/resultLayout';
import { TryOnJob } from '../services/tryOnJobs';
import { useTryOnJobs } from './TryOnJobsContext';
import { useTheme, useThemedStyles } from '../constants/ThemeContext';
import { RADII, ThemeColors, TYPE } from '../constants/theme';
import { localeFor, useLanguage, useT } from '../constants/i18n';
import { AppPressable } from './AppPressable';
import { FormScrollView } from './ui/FormScrollView';
import { OptionPicker } from './ui/OptionPicker';
import { FittedImage } from './ui/FittedFrame';
import { PillButton } from './ui/PillButton';
import { ZoomableImage } from './ui/ZoomableImage';
import { StudioBackdrop } from './studio/StudioBackdrop';
import { GarmentImage } from './studio/Garment';
import { PaperSurface } from './studio/PaperBackdrop';
import { onPaper, paperFor, paperForLook } from './studio/paper';
import { font, hairline, serif, SHEET_CLOSE_MS } from './studio/studio';
import { GarmentOptions } from '../domain/garmentOptions';
import { coverDate, LookCollage, LookCover } from './LookCollage';
import { RoundButton } from './LookVote';

type Props = {
  items: WardrobeItem[];
  itemId?: string;
  onFilter: (id?: string) => void;
  /** A garment of a try-on opened in the wardrobe; without it the pieces are only shown. */
  onOpenItem?: (id: string) => void;
  /** «Ещё раз» and the empty list's button: the garments to try on again, with the choices the look had. Called once the detail has gone. */
  onTryOn: (ids: string[], preset?: { options?: GarmentOptions; name?: string }) => void;
};

const GAP = 12;

/** Every try-on of the durable journal, newest first, filtered by a garment; drawn inside a screen with its own header. */
export function GenerationHistory({ items, itemId, onFilter, onOpenItem, onTryOn }: Props) {
  const { jobs, ready, error, store } = useTryOnJobs();
  const { colors: c, isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const { lang } = useLanguage();
  const [selectedId, setSelectedId] = useState<string>();
  const selected = jobs.find(job => job.id === selectedId);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const [expanded, setExpanded] = useState(false);
  const [listWidth, setListWidth] = useState(0);
  const [detailBox, setDetailBox] = useState({ width: 0, height: 0 });
  const coverWidth = listWidth > 0 ? Math.floor((listWidth - GAP) / 2) : 0;
  const byId = useMemo(() => new Map(items.map(item => [item.id, item])), [items]);
  const labels = useMemo(() => {
    const names: Record<string, string> = { '': t('Все вещи') };
    for (const job of jobs) for (const id of job.itemIds) {
      names[id] = byId.get(id)?.name || job.garments?.find(g => g.id === id)?.name || (job.itemIds.length === 1 ? job.name : t('Удалённая вещь'));
    }
    if (itemId && !names[itemId]) names[itemId] = byId.get(itemId)?.name || t('Удалённая вещь');
    return names;
  }, [jobs, byId, itemId, t]);
  const filtered = useMemo(() => jobs.filter(job => !itemId || job.itemIds.includes(itemId))
    .sort((a, b) => b.createdAt - a.createdAt), [jobs, itemId]);
  // The cover says the day; the open try-on says the time too.
  const date = (job: TryOnJob) => job.createdAt > 0 ? coverDate(job.createdAt, localeFor(lang)) : t('Ранее');
  const when = (job: TryOnJob) => job.createdAt > 0 ? formatLookDate(job.createdAt, localeFor(lang)) : t('Ранее');
  const status = (job: TryOnJob) => t(job.status === 'succeeded' ? 'Готово' : job.status === 'pending' ? 'Собираем образ…'
    : job.status === 'retry' ? 'Ожидает проверки' : 'Не получилось');
  // The pieces still in the wardrobe, and the paper of the look they make; a look with none left takes a paper by its id.
  const piecesOf = (job: TryOnJob) => job.itemIds.flatMap(id => byId.get(id) ?? []);
  const paperOf = (job: TryOnJob) => { const pieces = piecesOf(job); return pieces.length ? paperForLook(pieces) : paperFor({ id: job.id }); };
  const canRepeat = !!selected?.itemIds.length && selected.itemIds.every(id => {
    const item = byId.get(id);
    return item?.imageUri && TRYON_SECTIONS.includes(item.section);
  });
  const close = () => { setExpanded(false); setSelectedId(undefined); };
  // The detail slides away first: iOS drops the try-on window opened while it is still going.
  const again = (job: TryOnJob) => {
    close();
    const name = job.name === job.itemIds.map(id => byId.get(id)?.name).join(' + ') ? undefined : job.name;
    setTimeout(() => onTryOn(job.itemIds, { options: job.options, name }), SHEET_CLOSE_MS);
  };
  const openItem = onOpenItem ? (id: string) => { close(); onOpenItem(id); } : undefined;
  const selectedPaper = selected ? paperOf(selected) : null;
  // Each try-on is a cover on its look's paper: the photo once it is ready, the pieces until then.
  return <>
    <FlatList key={itemId || 'all'} data={filtered} numColumns={2} keyExtractor={job => job.id}
      style={styles.list} contentContainerStyle={styles.content} columnWrapperStyle={styles.columns}
      onLayout={event => setListWidth(event.nativeEvent.layout.width)}
      showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onScrollBeginDrag={Keyboard.dismiss}
      initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5}
      ListHeaderComponent={<View style={styles.filters}>
        {/* The screen's own header and its «Все примерки» name the list: here only the filter. */}
        <OptionPicker label="Вещь в образе" options={Object.keys(labels)} labels={labels} value={itemId || ''}
          onChange={id => onFilter(id || undefined)} />
        {error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
      </View>}
      ListEmptyComponent={ready ? <EmptyState icon={History} title={t(itemId ? 'С этой вещью пока нет примерок' : 'Пока нет примерок')}
        actionLabel={t(itemId && byId.has(itemId) ? 'Примерить вещь' : 'К примерке')} onAction={() => onTryOn(itemId && byId.has(itemId) ? [itemId] : [])} />
        : <View style={styles.empty}><ActivityIndicator color={c.text} /><Text style={styles.heading}>{t('История ещё загружается.')}</Text></View>}
      renderItem={({ item: job }) => coverWidth ? <LookCover items={piecesOf(job)} paper={paperOf(job)} width={coverWidth} title={job.name}
        meta={job.status === 'succeeded' ? date(job) : status(job)}
        picture={job.result ? <FittedImage uri={job.result.imageUri} radius={3} style={StyleSheet.absoluteFill} /> : null}
        accessibilityLabel={t('Открыть генерацию: {name}', { name: job.name })} onPress={() => setSelectedId(job.id)} style={styles.cover}
        badge={job.status === 'pending' ? <View style={styles.badge}><ActivityIndicator size="small" color="#000000" /></View> : null} /> : null} />
    {selected && <Modal presentationStyle="fullScreen" animationType="slide" onRequestClose={close}>
      <SafeAreaProvider>
      <StudioBackdrop>
      <SafeAreaView style={styles.modal}>
        <View style={styles.toolbar}><View style={{ flex: 1, gap: 2 }}>
          <Text style={[TYPE.itemTitle, styles.detailTitle]}>{selected.name}</Text><Text style={styles.muted}>{when(selected)}</Text>
        </View><RoundButton icon={X} size={44} label={t('Закрыть генерацию')} onPress={close} /></View>
        {expanded && selected.result ? <>
          <ZoomableImage uri={selected.result.imageUri} />
          <PillButton variant="secondary" label={t('К деталям')} onPress={() => setExpanded(false)} style={{ margin: 16 }} />
        </> : selected.result ? <HistoryResult job={selected} byId={byId} canRepeat={canRepeat} onExpand={() => setExpanded(true)}
          onAgain={() => again(selected)} onOpenItem={openItem} /> : <FormScrollView contentContainerStyle={styles.detail}>
          {/* Not ready, or not made: the look's pieces on its paper, and what is happening to it. */}
          {selectedPaper ? <View style={styles.result}>
            <PaperSurface paper={selectedPaper} />
            <View style={StyleSheet.absoluteFill} onLayout={event => setDetailBox({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}>
              <LookCollage items={piecesOf(selected)} paper={selectedPaper} width={detailBox.width} height={detailBox.height * 0.78} pad={20} shadows />
            </View>
            <View style={styles.resultStatus}>
              {selected.status === 'pending' ? <ActivityIndicator color={onPaper(selectedPaper).ink} /> : null}
              <Text style={[serif('regular'), styles.statusText, { color: onPaper(selectedPaper).ink }]}>{status(selected)}</Text>
            </View>
          </View> : null}
          {selected.error && <Text accessibilityRole="alert" style={styles.error}>{t(selected.error)}</Text>}
          <Text style={[TYPE.sectionTitle, styles.title]}>{t('Вещи в образе')}</Text>
          <View>
            {selected.itemIds.map((id, n) => {
              const item = byId.get(id);
              const name = item?.name || selected.garments?.find(g => g.id === id)?.name || (selected.itemIds.length === 1 ? selected.name : t('Удалённая вещь'));
              const opens = Boolean(item && openItem);
              return <AppPressable key={id} disabled={!opens} accessibilityRole={opens ? 'button' : undefined}
                accessibilityLabel={opens ? t('Открыть вещь: {name}', { name }) : undefined} style={[styles.garment, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: hairline(isDark) }]}
                onPress={() => openItem?.(id)}>
                <View style={styles.garmentPhoto}>
                  <PaperSurface paper={paperFor(item ?? { id })} />
                  <GarmentImage item={item} print printRadius={2} style={styles.garmentImage} />
                </View>
                <View style={{ flex: 1, gap: 2 }}><Text style={styles.name}>{name}</Text>
                  <Text style={styles.muted}>{item ? t(item.category) : t('Удалена из гардероба')}</Text></View>
                {item && openItem && <ChevronRight size={19} strokeWidth={1.6} color={c.muted} />}
              </AppPressable>;
            })}
          </View>
          {selected.status === 'retry' && <PillButton variant="secondary" label={t('Проверить результат')} icon={RefreshCw} busy={checkingId === selected.id}
            onPress={() => { const id = selected.id; setCheckingId(id); void store.poll(selected).finally(() => { if (mounted.current) setCheckingId(value => value === id ? null : value); }); }} />}
          {canRepeat && <PillButton label={t('Примерить снова')} icon={PersonStanding} onPress={() => again(selected)} />}
        </FormScrollView>}
      </SafeAreaView>
      </StudioBackdrop>
      </SafeAreaProvider>
    </Modal>}
  </>;
}

/** A finished try-on from the history: the same photo, thumbnails and three buttons as every result. A thumbnail opens its piece. */
function HistoryResult({ job, byId, canRepeat, onExpand, onAgain, onOpenItem }: {
  job: TryOnJob; byId: Map<string, WardrobeItem>; canRepeat: boolean; onExpand: () => void; onAgain: () => void; onOpenItem?: (id: string) => void;
}) {
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const { login } = useTryOnJobs();
  const uri = job.result!.imageUri;
  const gallery = useGallerySave(uri);
  const save = useSaveLook(lookFromJob(job));
  const sharing = useShareChoice(login);
  const pieces = job.itemIds.map(id => {
    const item = byId.get(id);
    return { id, item, imageUri: item?.imageUri, name: item?.name || job.garments?.find(g => g.id === id)?.name || (job.itemIds.length === 1 ? job.name : t('Удалённая вещь')) };
  });
  return <View style={styles.resultColumn}>
    <ResultPicture uri={uri} onOpen={onExpand}>
      <ResultPhotoControls onShare={() => sharing.offer({ uri, items: pieces.flatMap(piece => piece.item ? [piece.item] : []), title: job.name })} />
    </ResultPicture>
    {job.error ? <Text accessibilityRole="alert" style={styles.error} numberOfLines={2}>{t(job.error)}</Text> : null}
    {/* Several warnings stand one under another, not strung on dots. */}
    {job.result?.warning ? <Text style={styles.muted} numberOfLines={3}>{job.result.warning.split(' · ').map(part => t(part)).join('\n')}</Text> : null}
    <ResultPieces items={pieces} onPress={onOpenItem} />
    <ResultActions gallery={gallery} save={save} againDisabled={!canRepeat} onAgain={onAgain} />
    {sharing.sheet}
  </View>;
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  resultColumn: { flex: 1, gap: RESULT_GAP, paddingHorizontal: 20, paddingBottom: 12, width: '100%', maxWidth: 700, alignSelf: 'center' },
  list: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  content: { paddingBottom: 28 }, columns: { gap: GAP, marginBottom: GAP },
  cover: { flexGrow: 0 },
  filters: { gap: 14, paddingBottom: 16 },
  title: { color: c.text, marginTop: 10 },
  heading: { ...font('medium'), color: c.text, fontSize: 15, lineHeight: 20, flexShrink: 1, textAlign: 'center' },
  muted: { ...font('regular'), color: c.muted, fontSize: 13, lineHeight: 18 },
  error: { ...font('regular'), color: c.danger, fontSize: 13, lineHeight: 18 },
  badge: { position: 'absolute', top: 8, right: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  name: { ...font('medium'), color: c.text, fontSize: 15, lineHeight: 20 },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 20, paddingVertical: 36, paddingHorizontal: 8 },
  modal: { flex: 1 }, toolbar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12, width: '100%', maxWidth: 700, alignSelf: 'center' },
  detailTitle: { color: c.text },
  detail: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 14, width: '100%', maxWidth: 700, alignSelf: 'center' },
  result: { width: '100%', aspectRatio: 3 / 4, borderRadius: RADII.print, overflow: 'hidden' },
  resultStatus: { position: 'absolute', left: 20, right: 20, bottom: 20, flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusText: { fontSize: 22, lineHeight: 26, flexShrink: 1 },
  garment: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  garmentPhoto: { width: 52, height: 64, borderRadius: RADII.print, overflow: 'hidden' },
  garmentImage: { position: 'absolute', left: 5, top: 6, width: 42, height: 52 }
});
