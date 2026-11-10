import { memo, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Check, ImageOff, MoreHorizontal, Plus, Shirt } from 'lucide-react-native';
import { WardrobeItem } from '../data/mock';
import { useTheme, useThemedStyles } from '../constants/ThemeContext';
import { RADII, ThemeColors } from '../constants/theme';
import { useT } from '../constants/i18n';
import { AppPressable } from './AppPressable';
import { GarmentImage } from './studio/Garment';
import { onPaper, paperFor } from './studio/paper';
import { PaperSurface } from './studio/PaperBackdrop';
import { font, serif } from './studio/studio';

/**
 * A garment to pick, as a print of «Обложка»: the piece on its own paper (radius 6), its name under it in the serif.
 * Chosen: an ink ring around the paper and an ink check. The marks on the paper take the paper's own ink.
 */
export const GarmentTile = memo(function GarmentTile({ item, selected, disabled, status, onPress }: {
  item: WardrobeItem;
  selected?: boolean;
  disabled?: boolean;
  status?: string;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const t = useT();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(Boolean(item.imageUri));
  useEffect(() => { setFailed(false); setLoading(Boolean(item.imageUri)); }, [item.imageUri]);
  const paper = paperFor(item);
  const { ink, soft } = onPaper(paper);
  const SelectionIcon = selected ? Check : Plus;
  return (
    <AppPressable haptics="selection" onPress={onPress} disabled={disabled} accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
      accessibilityLabel={item.name} accessibilityState={{ checked: selected, disabled }} style={styles.tile}>
      <View style={[styles.ring, { borderColor: selected ? colors.text : 'transparent' }]}>
        <View style={styles.paper}>
          <PaperSurface paper={paper} />
          {item.imageUri && !failed ? (
            <GarmentImage item={item} print style={styles.photo}
              onLoadEnd={() => setLoading(false)} onError={() => { setFailed(true); setLoading(false); }} />
          ) : <View style={styles.missing}>
            {failed ? <ImageOff size={32} strokeWidth={1} color={soft} /> : <Shirt size={40} strokeWidth={1} color={soft} />}
            <Text style={[styles.missingText, { color: soft }]}>{t(failed ? 'Фото недоступно' : 'Нет фото')}</Text>
          </View>}
          {loading && !failed && <ActivityIndicator style={styles.loading} size="small" color={soft} />}
          {!disabled && <View style={[styles.badge, selected ? { backgroundColor: colors.text } : { borderColor: ink, borderWidth: 1.5 }]}>
            {selected === undefined ? <MoreHorizontal size={18} color={ink} strokeWidth={1.6} />
              : <SelectionIcon size={16} color={selected ? colors.background : ink} strokeWidth={1.8} />}
          </View>}
          {status && <View style={styles.status}><Text style={styles.statusText}>{status}</Text></View>}
        </View>
      </View>
      {/* The name says what it is; category and colour live on the item's label (its card), not under every photo. */}
      <View style={styles.caption}>
        <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
        {item.size ? <Text style={styles.detail} numberOfLines={1}>{t('Размер {size}', { size: item.size })}</Text> : null}
      </View>
    </AppPressable>
  );
});

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  tile: { width: '100%', gap: 6 },
  // The chosen one: an ink ring standing just off its paper.
  ring: { borderWidth: 1.5, borderRadius: RADII.print + 3, padding: 2 },
  paper: { width: '100%', aspectRatio: 0.8, borderRadius: RADII.print, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  // A cut-out floats on the paper; a photo with its own ground is a print in a white border (GarmentImage).
  photo: { width: '82%', height: '82%' },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  missingText: { ...font('regular'), fontSize: 12 },
  loading: { position: 'absolute', bottom: 12, left: 12 },
  badge: { position: 'absolute', right: 8, top: 8, width: 28, height: 28, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  status: { position: 'absolute', left: 6, bottom: 6, right: 6, backgroundColor: c.card, padding: 6, borderRadius: 999 },
  statusText: { ...font('medium'), color: c.muted, fontSize: 12, textAlign: 'center' },
  caption: { gap: 1, paddingHorizontal: 2, paddingBottom: 10 },
  name: { ...serif('regular'), color: c.text, fontSize: 16, lineHeight: 20, minHeight: 20 },
  detail: { ...font('regular'), color: c.muted, fontSize: 12, lineHeight: 16 }
});
