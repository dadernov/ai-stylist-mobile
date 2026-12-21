import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '../../constants/ThemeContext';
import { useT } from '../../constants/i18n';
import { selectionHaptic, successHaptic } from '../../services/haptics';
import { FittedFrame } from '../ui/FittedFrame';
import { Flash } from '../stage/Flash';
import { DevelopingImage } from './DevelopingImage';
import { font, glassEdge, INK, INK_ON_DARK, inkSoft, useReducedMotion } from './studio';
import { elapsedParts } from './generationProgress';
import { useFrameAspect } from './useImageAspect';
import { RESULT_RADIUS } from './resultLayout';

type StatusProps = {
  /** What the try-on is doing, in words (runway/statusLine: one line, forward only). */
  label: string;
  /** The running try-on's stage: a new one is felt as well as read. */
  stage?: string | null;
  /** When it began: the caption counts from here. */
  startedAt?: number;
  active?: boolean;
};

/**
 * Over the picture in every window: one line, what it is doing (runway/statusLine: forward only, plain words) with the
 * time it has been working at its end, and a hairline under it. Nothing else: the stylist's remarks stay in the picture.
 */
export function GenerationStatus({ label, stage, startedAt, active = true }: StatusProps) {
  const t = useT();
  const { isDark } = useTheme();
  const reduced = useReducedMotion();
  const soft = inkSoft(isDark);
  // The status line changes calmly: the old words fade out, the new ones in.
  const [shown, setShown] = useState(label);
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (label === shown) return;
    if (reduced) { setShown(label); return; }
    Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => {
      setShown(label);
      Animated.timing(fade, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    });
  }, [label]);

  // Each new stage of the try-on on screen is a small tick under the thumb.
  const lastStage = useRef(stage);
  useEffect(() => {
    if (stage === lastStage.current) return;
    lastStage.current = stage;
    if (stage && active) selectionHaptic();
  }, [stage, active]);

  const began = useRef(startedAt ?? Date.now());
  if (startedAt) began.current = startedAt;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  const { minutes, seconds, total } = elapsedParts(began.current, now);
  const ink = isDark ? INK_ON_DARK : INK;

  return (
    <View style={styles.status}>
      <View style={styles.statusRow}>
        <Animated.Text accessibilityLiveRegion="polite" numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.statusText, { color: ink, opacity: fade }]}>{shown}</Animated.Text>
        <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.clock, { color: soft }]}
          accessibilityLabel={total < 60 ? t('Работает уже {n} с', { n: total }) : t('Работает уже {m} мин {s} с', { m: minutes, s: seconds })}>
          {`${minutes}:${String(seconds).padStart(2, '0')}`}
        </Text>
      </View>
      <View style={[styles.hairline, { backgroundColor: glassEdge(isDark) }]} />
    </View>
  );
}

type Props = {
  /** The try-on's id: its reveal owed once, wherever it finished. */
  jobKey?: string;
  busy: boolean;
  label: string;
  stage?: string | null;
  /** The photo the look started from; it gives the frame its shape while running. */
  sourceUri?: string | null;
  /** The photo being dressed, or the intermediate frame once there is one. */
  photoUri: string | null;
  resultUri: string | null;
  /** The chosen garments' pictures, for the runway: they go onto the figure while the look is put on. */
  garments?: (string | undefined | null)[];
  /** The camera flash over the frame once its reveal has played (a screen with a flash of its own leaves it out). */
  flash?: boolean;
  active?: boolean;
  radius?: number;
  frameStyle?: StyleProp<ViewStyle>;
  showBefore?: boolean;
  /** The sharp look; `fit` is how it fills the frame. */
  renderResult: (fit: 'contain' | 'cover') => ReactNode;
  /** When the try-on began. */
  startedAt?: number;
  /** Over the frame (the before/after pill). */
  overlay?: ReactNode;
  note?: string;
  onRevealStart?: () => void;
  onRevealEnd?: () => void;
};

/**
 * THE generation view: every window a try-on is watched in shows this, big or small, staying or coming back.
 * The status over it and the runway in the picture's shape while it runs (DevelopingImage), giving way to the look when
 * it comes, and the camera flash once that reveal has played here.
 */
export function GenerationView({ jobKey, busy, label, stage, sourceUri, photoUri, resultUri, garments, flash = false, active = true, radius = RESULT_RADIUS, frameStyle, showBefore = false, renderResult, startedAt, overlay, note, onRevealStart, onRevealEnd }: Props) {
  const { isDark } = useTheme();
  const done = Boolean(resultUri) && !busy;
  // The frame is the picture's own rect: in the source photo's shape from the start, the result's once it is known.
  const { aspect, settling, fit } = useFrameAspect(sourceUri || photoUri, resultUri, busy);
  // The status stays while the dots open, so the frame does not move under the reveal; then the picture takes the room in one calm move.
  const [statusUp, setStatusUp] = useState(busy);
  useEffect(() => { if (busy) setStatusUp(true); }, [busy]);
  const showNote = useNoteTime(busy && Boolean(note));
  // The flash: once, when a reveal seen here has played (not on a look reopened later).
  const played = useRef(false);
  const [flashShot, setFlashShot] = useState(0);
  return (
    <>
      {busy || statusUp ? <GenerationStatus label={label} stage={stage} startedAt={startedAt} active={active && busy} /> : null}
      <FittedFrame aspect={aspect} radius={radius} holdHeight={!done || settling} style={frameStyle}>
        <DevelopingImage photoUri={photoUri} resultUri={resultUri} developing={busy || settling} isDark={isDark} active={active} beforeUri={sourceUri} showBefore={showBefore}
          revealKey={jobKey} startedAt={startedAt} stage={stage} garments={garments}
          onRevealStart={() => { played.current = true; successHaptic(); onRevealStart?.(); }}
          onRevealEnd={() => { setStatusUp(false); if (played.current) setFlashShot(shot => shot + 1); played.current = false; onRevealEnd?.(); }}>
          {resultUri ? renderResult(fit) : null}
        </DevelopingImage>
        {overlay}
        {flash ? <Flash fire={flashShot} /> : null}
      </FittedFrame>
      {busy && note && showNote ? <Text maxFontSizeMultiplier={1.3} numberOfLines={2} style={[styles.note, { color: inkSoft(isDark) }]}>{note}</Text> : null}
    </>
  );
}

/** The note says it once and leaves the room to the picture. */
function useNoteTime(wanted: boolean) {
  const [up, setUp] = useState(true);
  useEffect(() => {
    if (!wanted) return;
    const timer = setTimeout(() => setUp(false), 7000);
    return () => clearTimeout(timer);
  }, [wanted]);
  return up;
}

const styles = StyleSheet.create({
  status: { paddingBottom: 14 },
  statusRow: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingBottom: 10 },
  clock: { ...font('regular'), fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
  hairline: { height: StyleSheet.hairlineWidth * 2 },
  statusText: { ...font('medium'), fontSize: 15, lineHeight: 20, flex: 1, minWidth: 0 },
  note: { ...font('regular'), fontSize: 12, lineHeight: 16, paddingTop: 10, textAlign: 'center' },
});
