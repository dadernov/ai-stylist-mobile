import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PAPERS, PaperName } from '../../constants/theme';
import { useTheme } from '../../constants/ThemeContext';
import { Grain } from './Grain';
import { inkSwitch, onPaper } from './paper';
import { useReducedMotion } from './studio';

/** How long a new paper takes to cover the old one. */
export const PAPER_FADE_MS = 600;
const NATIVE = Platform.OS !== 'web';
// More papers than this mid-fade (a fast run through the rail): the oldest, already covered, goes at once.
const MAX_LAYERS = 3;

// The paper roll's sweep: light on the wall at the top, clear by 55 %, a 10 % shade down on the floor.
const SWEEP = ['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.10)'] as const;
const SWEEP_AT = [0, 0.55, 0.55, 1] as const;

/** What a component stands on: a paper, or the plain page (null). Sheets, dialogs and cards set it back to the page. */
const GroundContext = createContext<PaperName | null>(null);

/** Marks what its children stand on: a white surface (sheet, dialog, card) passes null over a paper. */
export function GroundProvider({ paper, children }: { paper: PaperName | null; children: ReactNode }) {
  return <GroundContext.Provider value={paper}>{children}</GroundContext.Provider>;
}

/**
 * The text colours for what a component stands on: the paper's own ink and secondary text over a paper (white on
 * cobalt, ink on butter in either theme), the theme's on the plain page.
 */
export function useGround(): { paper: PaperName | null; ink: string; soft: string; isDark: boolean } {
  const paper = useContext(GroundContext);
  const { colors, isDark } = useTheme();
  return useMemo(() => (paper ? { paper, ...onPaper(paper) } : { paper: null, ink: colors.text, soft: colors.muted, isDark }), [paper, colors, isDark]);
}

/** One sheet of paper: its flat colour, the sweep and the grain. Null is the plain page: white, black in the dark theme. */
export function PaperSurface({ paper, style }: { paper: PaperName | null; style?: StyleProp<ViewStyle> }) {
  const { isDark } = useTheme();
  if (!paper) return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#000000' : '#FFFFFF' }, style]} />;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: PAPERS[paper].hex }, style]}>
      <LinearGradient colors={SWEEP} locations={SWEEP_AT} style={StyleSheet.absoluteFill} />
      <Grain />
    </View>
  );
}

type Layer = { key: number; paper: PaperName | null; opacity: Animated.Value };

/**
 * A full-bleed studio paper behind its children. A new paper is laid over the old one and fades in (600 ms, on the
 * native side); the old one goes once it is covered. Text on it (useGround) takes the new ink halfway through, when the
 * new paper is most of what shows. With reduced motion the colour and the ink change at once.
 */
export function PaperBackdrop({ paper, style, children }: { paper: PaperName | null; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const reduced = useReducedMotion();
  const [layers, setLayers] = useState<Layer[]>(() => [{ key: 0, paper, opacity: new Animated.Value(1) }]);
  const counter = useRef(0);
  const asked = useRef(paper);
  const started = useRef(new Set<number>([0]));
  const mounted = useRef(true);
  const [ground, setGround] = useState<PaperName | null>(paper);
  const ink = useRef<ReturnType<typeof inkSwitch> | null>(null);
  if (!ink.current) ink.current = inkSwitch(setGround, PAPER_FADE_MS / 2);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; ink.current?.dispose(); }; }, []);

  useEffect(() => {
    if (paper === asked.current) return;
    asked.current = paper;
    counter.current += 1;
    const key = counter.current;
    ink.current?.change(paper, reduced);
    if (reduced) {
      started.current = new Set([key]);
      setLayers([{ key, paper, opacity: new Animated.Value(1) }]);
      return;
    }
    setLayers(current => [...current, { key, paper, opacity: new Animated.Value(0) }].slice(-MAX_LAYERS));
  }, [paper, reduced]);

  // A layer starts fading in once it is on screen; when it covers everything, the layers under it go.
  useEffect(() => {
    for (const layer of layers) {
      if (started.current.has(layer.key)) continue;
      started.current.add(layer.key);
      Animated.timing(layer.opacity, { toValue: 1, duration: PAPER_FADE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE })
        .start(({ finished }) => {
          if (!finished || !mounted.current) return;
          setLayers(current => {
            const at = current.findIndex(entry => entry.key === layer.key);
            return at > 0 ? current.slice(at) : current;
          });
        });
    }
  }, [layers]);

  return (
    <View style={[styles.fill, style]}>
      {layers.map((layer, index) => (
        <Animated.View key={layer.key} pointerEvents="none" style={[StyleSheet.absoluteFill, index > 0 ? { opacity: layer.opacity } : null]}>
          <PaperSurface paper={layer.paper} />
        </Animated.View>
      ))}
      <GroundProvider paper={ground}>{children}</GroundProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 }
});
