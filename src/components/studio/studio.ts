import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, TextStyle } from 'react-native';
import { WardrobeItem } from '../../data/mock';
import { darkColors, FONTS, ROOM } from '../../constants/theme';
import { getActiveLang, Lang } from '../../constants/i18n';

/** UI text: Golos Text at the weights the screens use, by family name (custom fonts ignore fontWeight). Bold is 600. */
export const GOLOS = { regular: FONTS.text, medium: FONTS.textMedium, semibold: FONTS.textSemibold, bold: FONTS.textSemibold };
/** The old name of the text faces, kept for callers. */
export const JOST = GOLOS;
export const font = (weight: 'regular' | 'medium' | 'semibold' | 'bold' = 'regular'): TextStyle => ({ fontFamily: GOLOS[weight] });

/**
 * The display face, Playfair Display: titles, garment and look names, big numbers. It has no light weight: 'light' and
 * 'regular' are its 400, 'lightItalic' its 400 italic, 'medium' its 500. Never for prices (no ₽ glyph): use font().
 */
const SERIF_FACES = { light: FONTS.display, lightItalic: FONTS.displayItalic, regular: FONTS.displayRegular, medium: FONTS.displayMedium };
export const serif = (style: 'light' | 'lightItalic' | 'regular' | 'medium' = 'light'): TextStyle => ({ fontFamily: SERIF_FACES[style] });

/**
 * The pencil caption under a print (the Playfair italic; there is no handwriting face). One short line, never on a
 * control. Playfair has no Chinese glyphs, so in Chinese it is set in the text face.
 */
export const hand = (lang: Lang = getActiveLang()): TextStyle => ({ fontFamily: lang === 'zh' ? FONTS.text : FONTS.hand });

/** How long a closing sheet stays on screen: iOS drops a window opened before it has gone. */
export const SHEET_CLOSE_MS = 450;

/** Espresso: the ink of the room by day. */
export const INK = ROOM.espresso;
/** Secondary text by day. */
export const INK_SOFT = ROOM.espressoSoft;
/** Placeholders and quiet icons by day. */
export const INK_FAINT = '#9A8F83';
/** Ivory: the ink of the room in the evening and of text on velvet. */
export const INK_ON_DARK = ROOM.ivory;
/** Secondary text in the theme. */
export const inkSoft = (isDark: boolean) => (isDark ? darkColors.muted : INK_SOFT);
/** A translucent plaster for surfaces over photos only: a tint and a hairline edge. */
export const glassFill = (isDark: boolean) => (isDark ? 'rgba(33,27,24,0.78)' : 'rgba(243,236,224,0.84)');
export const glassEdge = (isDark: boolean) => (isDark ? 'rgba(243,236,224,0.16)' : 'rgba(30,25,21,0.12)');
/** The fill under sheets, dialogs and slips that carry text (RoomSheet lays the plaster over it). */
export const sheetFill = (isDark: boolean) => (isDark ? ROOM.raised : ROOM.plaster);
/** The dim laid over the screen behind a modal: warm, never grey. */
export const backdropDim = (isDark: boolean) => (isDark ? 'rgba(8,6,5,0.62)' : 'rgba(30,25,21,0.38)');
/** The grab handle of a sheet. */
export const handleTint = (isDark: boolean) => (isDark ? 'rgba(243,236,224,0.24)' : 'rgba(30,25,21,0.22)');
/** The dark behind a picture shown full screen. */
export const VIEWER_BLACK = 'rgba(12,9,8,0.94)';
/** The hairline between rows. */
export const hairline = (isDark: boolean) => (isDark ? 'rgba(243,236,224,0.14)' : 'rgba(30,25,21,0.14)');

/** Legacy «Студия»/«Обложка» tint: the room has no coloured backdrop, so there is none. */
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
