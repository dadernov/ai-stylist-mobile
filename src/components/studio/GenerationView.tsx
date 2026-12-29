import { ReactNode, useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { selectionHaptic, successHaptic } from '../../services/haptics';
import { FittedFrame } from '../ui/FittedFrame';
import { Flash } from '../kit/Flash';
import { usePalette } from '../kit/palette';
import { useReducedMotion } from '../kit/motion';
import { DevelopingImage } from './DevelopingImage';
import { DressingStage } from './DressingStage';
import { lineSeed } from './generationLines';
import { revealLedger } from './generationReveal';
import { useFrameAspect } from './useImageAspect';
import { RESULT_RADIUS } from './resultLayout';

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
  /** The look's garments: the scene is made of them. */
  garments?: (WardrobeItem | undefined | null)[];
  /**
   * The scene takes the whole place this view stands in, edge to edge, not only the picture's frame (the try-on window);
   * the look's own frame waits under it, laid out, so nothing moves when the look comes.
   */
  immersive?: boolean;
  /** The camera flash over the frame as the reveal starts: the look appears under it (a screen with a flash of its own leaves it out). */
  flash?: boolean;
  /** The caller draws that flash itself, over a larger place than this view. */
  onFlash?: () => void;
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
 * The scene (DressingStage) while it runs, giving way to the look when it comes, with the camera's flash as it does.
 */
export function GenerationView({ jobKey, busy, label, stage, sourceUri, photoUri, resultUri, garments, immersive = false, flash = false, onFlash, active = true, radius = RESULT_RADIUS, frameStyle, showBefore = false, renderResult, startedAt, overlay, note, onRevealStart, onRevealEnd }: Props) {
  const c = usePalette();
  const reduced = useReducedMotion();
  const done = Boolean(resultUri) && !busy;
  // The frame is the picture's own rect: in the source photo's shape from the start, the result's once it is known.
  const { aspect, settling, fit } = useFrameAspect(sourceUri || photoUri, resultUri, busy);
  // The scene stands until the look is revealed here, a look that finished while nobody watched included.
  const [sceneUp, setSceneUp] = useState(() => busy || (done && Boolean(jobKey) && revealLedger.owes(jobKey!, 'full')));
  useEffect(() => { if (busy) setSceneUp(true); else if (!resultUri) setSceneUp(false); }, [busy, resultUri]);
  // The flash: once, when a reveal seen here starts (not on a look reopened later); the look appears as it fades.
  const [flashShot, setFlashShot] = useState(0);
  const [place, setPlace] = useState({ width: 0, height: 0 });
  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setPlace(current => (current.width === width && current.height === height ? current : { width, height }));
  };
  const flashLayer = flash && !onFlash ? <Flash fire={flashShot} /> : null;
  return (
    <>
      <FittedFrame aspect={aspect} radius={radius} holdHeight={!done || settling} style={frameStyle}>
        <DevelopingImage photoUri={photoUri} resultUri={resultUri} developing={busy || settling} isDark={c.isDark} active={active} beforeUri={sourceUri} showBefore={showBefore}
          revealKey={jobKey} startedAt={startedAt} stage={stage} garments={garments} label={label} stageless={immersive} settle flashCut={flash}
          onRevealStart={() => { if (flash) { if (onFlash) onFlash(); else setFlashShot(shot => shot + 1); } successHaptic(); onRevealStart?.(); }}
          onRevealEnd={() => { setSceneUp(false); onRevealEnd?.(); }}>
          {resultUri ? renderResult(fit) : null}
        </DevelopingImage>
        {overlay}
        {immersive ? null : flashLayer}
      </FittedFrame>
      {immersive ? <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={measure}>
        {sceneUp ? <DressingStage width={place.width} height={place.height} isDark={c.isDark} garments={garments} label={label} note={note} stage={stage} startedAt={startedAt} jobKey={jobKey}
          finished={done} running={active && (busy || settling)} reduced={reduced} seed={lineSeed(jobKey)} /> : null}
        {flashLayer}
      </View> : null}
    </>
  );
}
