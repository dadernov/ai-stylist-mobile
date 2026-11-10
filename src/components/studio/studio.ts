import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, TextStyle } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { darkColors, FONTS, PAPERS } from '../../constants/theme';
import { getActiveLang, Lang } from '../../constants/i18n';
import { paperFor } from './paper';

/** «Обложка» UI text: Jost at the weights the screens use, by family name (custom fonts ignore fontWeight). Bold is 600. */
export const JOST = { regular: FONTS.text, medium: FONTS.textMedium, semibold: FONTS.textSemibold, bold: FONTS.textSemibold };
export const font = (weight: 'regular' | 'medium' | 'semibold' | 'bold' = 'regular'): TextStyle => ({ fontFamily: JOST[weight] });

/** The display face, Noto Serif Display: titles, garment and look names, big numbers and prices (its figures are lining). */
const SERIF_FACES = { light: FONTS.display, lightItalic: FONTS.displayItalic, regular: FONTS.displayRegular, medium: FONTS.displayMedium };
export const serif = (style: 'light' | 'lightItalic' | 'regular' | 'medium' = 'light'): TextStyle => ({ fontFamily: SERIF_FACES[style] });

/**
 * The stylist's hand (Bad Script): one short remark a screen at most, never on a control. Bad Script has no Chinese
 * glyphs, so in Chinese the remark is set in the text face instead of a system fallback mixed into a script.
 */
export const hand = (lang: Lang = getActiveLang()): TextStyle => ({ fontFamily: lang === 'zh' ? FONTS.text : FONTS.hand });

/** How long a closing sheet stays on screen: iOS drops a window opened before it has gone. */
export const SHEET_CLOSE_MS = 450;

/** True black: ink is never a tinted near-black. */
export const INK = '#000000';
/** Secondary text on white. */
export const INK_SOFT = '#5C5C5C';
/** Placeholders and quiet icons on white. */
export const INK_FAINT = '#8C8C8C';
/** Text on black and on dark sheets. */
export const INK_ON_DARK = '#FFFFFF';
/** Secondary text in the theme (on a paper use onPaper(paper).soft instead). */
export const inkSoft = (isDark: boolean) => (isDark ? darkColors.muted : INK_SOFT);
/** Glass without the blur, for surfaces over photos only: a tint and a hairline edge. */
export const glassFill = (isDark: boolean) => (isDark ? 'rgba(22,22,22,0.62)' : 'rgba(255,255,255,0.62)');
export const glassEdge = (isDark: boolean) => (isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)');
/** The fill of sheets, dialogs and floating cards that carry text: chrome is white, or raised black. */
export const sheetFill = (isDark: boolean) => (isDark ? '#161616' : '#FFFFFF');
/** The dim laid over the screen behind a modal. */
export const backdropDim = (isDark: boolean) => (isDark ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.32)');
/** The grab handle of a sheet. */
export const handleTint = (isDark: boolean) => (isDark ? '#3A3A3A' : '#D6D6D6');
/** The black behind a picture shown full screen. */
export const VIEWER_BLACK = 'rgba(0,0,0,0.92)';
/** The hairline between rows on white or on a sheet. */
export const hairline = (isDark: boolean) => (isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)');

/**
 * The colour a screen takes from a piece: its paper's hex («Обложка» shows every piece on its own paper). Kept for the
 * callers of the «Студия» tint; StudioBackdrop turns the hex back into that paper. Null for no piece.
 */
export function studioTint(item?: (Pick<WardrobeItem, 'color' | 'profile'> & { id?: string }) | null) {
  if (!item) return null;
  return PAPERS[paperFor({ id: item.id ?? '', color: item.color, profile: item.profile })].hex;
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
