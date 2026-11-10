import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, TextStyle } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { darkColors, FONTS, STAGE } from '../../constants/theme';
import { getActiveLang } from '../../constants/i18n';

/** UI text: Golos Text at the weights the screens use, by family name (custom fonts ignore fontWeight). Bold is 600. */
export const GOLOS = { regular: FONTS.text, medium: FONTS.textMedium, semibold: FONTS.textSemibold, bold: FONTS.textSemibold };
/** The old name of the text faces, kept for callers. */
export const JOST = GOLOS;
export const font = (weight: 'regular' | 'medium' | 'semibold' | 'bold' = 'regular'): TextStyle => ({ fontFamily: GOLOS[weight] });

/** Chinese, Japanese or Korean characters in a text (Inter Tight has none of them). */
export const isCJK = (text?: string | null) => Boolean(text && /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/.test(text));

/**
 * The heavy system face for Chinese display lines: Inter Tight has no CJK glyphs, and a missing glyph falls back to a
 * thin system face. PingFang SC on iOS (its heaviest cut answers 900), the system sans elsewhere.
 */
const CJK_DISPLAY: TextStyle = Platform.select<TextStyle>({
  ios: { fontFamily: 'PingFang SC', fontWeight: '900' },
  android: { fontFamily: 'sans-serif', fontWeight: '900' },
  default: { fontFamily: 'system-ui, -apple-system, "PingFang SC", "Noto Sans CJK SC", "Noto Sans SC", sans-serif', fontWeight: '900' }
});

/**
 * The display face, Inter Tight 900 (or 800): exit numbers, the wordmark, the big lines. Set it in capitals with tight
 * tracking (StageTitle and ExitNumber do); never for a garment's name or body text. Given the `text`, a line with
 * Chinese characters takes the heavy system face instead (and digits or Latin stay in Inter Tight in any language);
 * without it, the interface's language decides.
 */
export const display = (weight: 900 | 800 = 900, text?: string): TextStyle =>
  (text !== undefined ? isCJK(text) : getActiveLang() === 'zh') ? CJK_DISPLAY : { fontFamily: weight === 900 ? FONTS.display : FONTS.displayHeavy };

/** Show notes: IBM Plex Mono 500 (or 400), set in capitals with wide tracking by ShowNote / TYPE.note. */
export const mono = (weight: 500 | 400 = 500): TextStyle => ({ fontFamily: weight === 500 ? FONTS.monoMedium : FONTS.mono });

/** How a closing sheet stays on screen: iOS drops a window opened before it has gone. */
export const SHEET_CLOSE_MS = 450;

/** Ink in the studio. */
export const INK = STAGE.ink;
/** Secondary text in the studio. */
export const INK_SOFT = STAGE.inkSoft;
/** Placeholders and quiet marks in the studio. */
export const INK_FAINT = STAGE.inkFaint;
/** Text in the show. */
export const INK_ON_DARK = STAGE.text;
/** Secondary text in the theme. */
export const inkSoft = (isDark: boolean) => (isDark ? darkColors.muted : INK_SOFT);
/** A translucent surface over photos only: a tint and a hairline edge. */
export const glassFill = (isDark: boolean) => (isDark ? 'rgba(20,20,22,0.78)' : 'rgba(255,255,255,0.82)');
export const glassEdge = (isDark: boolean) => (isDark ? 'rgba(242,240,235,0.16)' : 'rgba(12,12,13,0.12)');
/** The fill of sheets, dialogs and slips that carry text: graphite in the show, white in the studio. */
export const sheetFill = (isDark: boolean) => (isDark ? STAGE.graphite : STAGE.white);
/** The dim laid over the screen behind a modal: the house lights going down. */
export const backdropDim = (isDark: boolean) => (isDark ? 'rgba(0,0,0,0.66)' : 'rgba(12,12,13,0.42)');
/** The grab handle of a sheet. */
export const handleTint = (isDark: boolean) => (isDark ? 'rgba(242,240,235,0.28)' : 'rgba(12,12,13,0.22)');
/** The black behind a picture shown full screen. */
export const VIEWER_BLACK = 'rgba(8,8,10,0.94)';
/** The hairline between rows. */
export const hairline = (isDark: boolean) => (isDark ? 'rgba(242,240,235,0.14)' : 'rgba(12,12,13,0.12)');

/** Legacy «Студия»/«Обложка» tint: the stage has no coloured backdrop, so there is none. */
export function studioTint(_item?: (Pick<WardrobeItem, 'color' | 'profile'> & { id?: string }) | null): string | null {
  return null;
}

/** A cut-out garment (PNG with a transparent background) floats on its own; a photo with a ground is shown as a print. */
export const isCutout = (uri?: string) => Boolean(uri && (/^data:image\/png/i.test(uri) || /\.png(\?|$)/i.test(uri)));

// One shared reduce-motion subscription for the whole app (AppPressable alone mounts hundreds of callers).
let reducedMotion = false;
const motionListeners = new Set<() => void>();
let motionSubscribed = false;
const setReducedMotion = (value: boolean) => {
  if (value === reducedMotion) return;
  reducedMotion = value;
  motionListeners.forEach(listener => listener());
};
function subscribeReducedMotion(listener: () => void) {
  motionListeners.add(listener);
  if (!motionSubscribed) {
    motionSubscribed = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then(setReducedMotion).catch(() => {});
    AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReducedMotion);
  }
  return () => { motionListeners.delete(listener); };
}
const getReducedMotion = () => reducedMotion;

/** Whether the person asked the system to cut motion down: floating and automatic effects stay still then. */
export function useReducedMotion() {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotion, getReducedMotion);
}

let screenReaderOn = false;
const screenReaderListeners = new Set<() => void>();
let screenReaderSubscribed = false;
const setScreenReader = (value: boolean) => {
  if (value === screenReaderOn) return;
  screenReaderOn = value;
  screenReaderListeners.forEach(listener => listener());
};
function subscribeScreenReader(listener: () => void) {
  screenReaderListeners.add(listener);
  // The web has no way to tell, whatever react-native-web answers.
  if (!screenReaderSubscribed && Platform.OS !== 'web') {
    screenReaderSubscribed = true;
    AccessibilityInfo.isScreenReaderEnabled?.().then(setScreenReader).catch(() => {});
    AccessibilityInfo.addEventListener?.('screenReaderChanged', setScreenReader);
  }
  return () => { screenReaderListeners.delete(listener); };
}
const getScreenReader = () => screenReaderOn;

/** Whether VoiceOver or TalkBack is on: one system subscription however many use it. */
export function useScreenReader() {
  return useSyncExternalStore(subscribeScreenReader, getScreenReader, getScreenReader);
}

/**
 * How a label fits its line: a single word may shrink to fit one line; several words wrap (up to `lines`) at the full size.
 * iOS mis-measures `adjustsFontSizeToFit` with more than one line (the text box takes all the height it is offered, which
 * inside a ScrollView stretches a pill over the whole screen), so the shrink is only ever used on one line.
 */
export function fitLines(text: string | undefined | null, lines: number, minimumFontScale = 0.8) {
  return text && /\s/.test(text.trim()) ? { numberOfLines: lines } : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale };
}
