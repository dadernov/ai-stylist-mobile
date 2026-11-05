import { Component, memo, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { blobsAt, dotAt, dotColors, dotGrid, dotUniforms } from './dotField';
import { REVEAL_TOTAL_MS } from './generationReveal';
import { DotEngine, loadDots } from './skiaModule';

type Props = {
  width: number;
  height: number;
  isDark: boolean;
  seed: number;
  /** Drifting; otherwise one still frame (reduced motion, a page or screen out of sight). */
  running: boolean;
  /** The dots open onto the picture under them. It plays to its end whatever `running` says. */
  revealing: boolean;
  onRevealed: () => void;
  /** The canvas could not draw: the still matrix has taken its place. */
  onFailed: () => void;
};

const FRAME_MS = 14;
/** A blob's clock in seconds, from the wall clock so every window of a look shows the same cloud. */
const clockSeconds = () => (Date.now() % 3_600_000) / 1000;

/** The picture's place while it is made. One shader fill per frame, however many dots: drawn on the canvas when there is one, still otherwise. */
export function DotMatrix(props: Props) {
  const { width, height, isDark, seed, onFailed } = props;
  const [broken, setBroken] = useState(false);
  const engine = loadDots();
  const fail = () => { setBroken(true); onFailed(); };
  const live = Boolean(engine && !broken);
  return (
    // The canvas paints its own ground, for it opens onto the picture under it; the still matrix needs one behind it.
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, live ? null : { backgroundColor: dotColors(isDark).groundCss }]}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {width > 0 && height > 0 ? (engine && live
        ? <DotBoundary onError={fail}><DotCanvas {...props} engine={engine} onFailed={fail} /></DotBoundary>
        : <StillDots width={width} height={height} isDark={isDark} seed={seed} />) : null}
    </View>
  );
}

function DotCanvas({ engine, width, height, isDark, seed, running, revealing, onRevealed, onFailed }: Props & { engine: DotEngine }) {
  const view = useRef<{ nativeId: number; redraw: () => void } | null>(null);
  const latest = useRef({ onRevealed, onFailed });
  latest.current = { onRevealed, onFailed };
  // Its own clock: a change of size in mid-reveal does not start it over.
  const revealFrom = useRef(0);
  useEffect(() => {
    if (!revealing) revealFrom.current = 0;
    else if (!revealFrom.current) revealFrom.current = Date.now();
    let handle = 0;
    let last = 0;
    const draw = () => {
      if (!view.current) return true;
      const reveal = revealing ? Math.min(1, (Date.now() - revealFrom.current) / REVEAL_TOTAL_MS) : 0;
      try {
        engine.paint(view.current, width, height, dotUniforms(width, height, isDark, blobsAt(clockSeconds(), seed), reveal));
      } catch {
        latest.current.onFailed();
        return false;
      }
      if (reveal >= 1) { latest.current.onRevealed(); return false; }
      return true;
    };
    if (!draw() || !(running || revealing)) return;
    const frame = (at: number) => {
      // Also keeps a 120 Hz screen at 60.
      if (at - last >= FRAME_MS) {
        last = at;
        if (!draw()) return;
      }
      handle = requestAnimationFrame(frame);
    };
    handle = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(handle);
  }, [engine, width, height, isDark, seed, running, revealing]);
  return <engine.View ref={view as never} style={StyleSheet.absoluteFill} />;
}

/** The same matrix as one still frame, where there is no canvas to animate it on. */
const StillDots = memo(function StillDots({ width, height, isDark, seed }: { width: number; height: number; isDark: boolean; seed: number }) {
  const dots = useMemo(() => {
    const grid = dotGrid(width, height);
    const blobs = blobsAt(0, seed);
    const out = [];
    for (let row = 0; row < grid.rows; row++) for (let column = 0; column < grid.columns; column++) out.push(dotAt(column, row, grid, width, height, blobs));
    return out;
  }, [width, height, seed]);
  const color = dotColors(isDark).dotCss;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      {dots.map((dot, index) => <Circle key={index} cx={dot.x} cy={dot.y} r={dot.radius} fill={color} fillOpacity={dot.alpha} />)}
    </Svg>
  );
});

/** A canvas that fails to mount costs only the motion. */
class DotBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}
