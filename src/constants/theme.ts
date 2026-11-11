// «Подиум»: the show (dark theme) and the studio (light theme). The keys of both palettes MUST match.
// Light is drawn with prepared images (assets/stage); colour comes from the clothes and the photographs. One accent:
// the tally red, used only as light (a dot, a mark, a 1 px frame, a 3 px stripe), never a fill, a button or body text.

import type { TextStyle, ViewStyle } from 'react-native';

/** Every value of the stage, by name. */
export const STAGE = {
  // The show (dark).
  black: '#08080A',
  graphite: '#141416',
  raised: '#1C1C1F',
  hairline: '#2A2A2E',
  text: '#F2F0EB',
  textSoft: '#8E8C88',
  textFaint: '#5A5956',
  // The studio (light).
  cyclorama: '#F3F2EF',
  white: '#FFFFFF',
  studioHairline: '#DAD8D3',
  ink: '#0C0C0D',
  inkSoft: '#6B6966',
  inkFaint: '#A3A19C',
  // The only accent, as light.
  tally: '#FF3B2F',
  // The grey a flash leaves behind a try-on result.
  flashGrey: '#3A3A3C'
};

// --- Legacy «Обложка» paper names, kept so old callers compile. Every paper is a neutral studio print. ---

export type PaperName = 'peony' | 'butter' | 'lilac' | 'pistachio' | 'sky' | 'mandarin' | 'cobalt' | 'cherry' | 'chocolate';

const PRINT = { hex: '#EDECE8', ink: STAGE.ink, soft: '#5F5D5A', shade: '#2A2A2E' };
const PRINT_GREY = { hex: '#E2E1DD', ink: STAGE.ink, soft: '#575553', shade: '#2A2A2E' };

/**
 * What used to be coloured studio papers: every name is now a neutral studio print (no coloured field renders anywhere),
 * with ink text, secondary text that keeps AA on it, and a graphite contact shade. Same in both themes.
 */
export const PAPERS: Record<PaperName, { hex: string; ink: string; soft: string; shade: string }> = {
  peony: PRINT,
  butter: PRINT,
  lilac: PRINT,
  pistachio: PRINT,
  sky: PRINT,
  mandarin: PRINT,
  cobalt: PRINT_GREY,
  cherry: PRINT_GREY,
  chocolate: PRINT_GREY
};

/** Every paper name, in the old spec's order (paperFor still hashes over it). */
export const PAPER_NAMES = Object.keys(PAPERS) as PaperName[];

/**
 * The faces, by family name (custom fonts ignore fontWeight). Display: Inter Tight 900/800, set in capitals (exit
 * numbers, the wordmark, big lines). Text and UI: Golos Text 400/500/600. Show notes: IBM Plex Mono 400/500, capitals,
 * wide tracking. No serif anywhere.
 */
export const FONTS = {
  display: 'InterTight_900Black',
  displayHeavy: 'InterTight_800ExtraBold',
  text: 'GolosText_400Regular',
  textMedium: 'GolosText_500Medium',
  textSemibold: 'GolosText_600SemiBold',
  mono: 'IBMPlexMono_400Regular',
  monoMedium: 'IBMPlexMono_500Medium'
} as const;

/** The studio (light theme): a white cyclorama by day. */
export const lightColors = {
  background: STAGE.cyclorama,
  card: STAGE.white,
  surface: 'rgba(12,12,13,0.05)',
  chip: '#E8E7E3',
  accent: '#DEDDD8',
  border: 'rgba(12,12,13,0.12)',
  text: STAGE.ink,
  muted: STAGE.inkSoft,
  success: STAGE.ink,
  tabActiveBg: STAGE.cyclorama,
  tabBarBorder: 'rgba(12,12,13,0.12)',
  toastBg: STAGE.ink,
  toastText: STAGE.cyclorama,
  buttonPrimaryBg: STAGE.ink,
  buttonPrimaryText: STAGE.cyclorama,
  overlay: 'rgba(12,12,13,0.42)',
  // Legacy names: the old «gold» accents are the ink now.
  accentGold: STAGE.ink,
  accentGoldSoft: '#E8E7E3',
  goldHairline: 'rgba(12,12,13,0.12)',
  goldTransparent: 'rgba(243,242,239,0)',
  goldFrom: STAGE.ink,
  goldTo: STAGE.ink,
  textOnGold: STAGE.cyclorama,
  // Errors are told in words (and the tally dot), not in a second colour.
  danger: STAGE.ink,
  dangerSoft: '#E8E7E3',
  heroFrom: STAGE.cyclorama,
  heroTo: STAGE.cyclorama,
  skeleton: '#E8E7E3',
  // The light ground garment photos stand on, in both themes: black jeans vanish on a dark one.
  stage: '#EDECE8',
  // «Подиум» additions.
  tally: STAGE.tally,
  raised: STAGE.white,
  hairline: 'rgba(12,12,13,0.12)',
  faint: STAGE.inkFaint
};

/** The show (dark theme): black, one hard light. */
export const darkColors: typeof lightColors = {
  background: STAGE.black,
  card: STAGE.graphite,
  surface: 'rgba(242,240,235,0.06)',
  chip: STAGE.raised,
  accent: STAGE.hairline,
  border: 'rgba(242,240,235,0.14)',
  text: STAGE.text,
  muted: STAGE.textSoft,
  success: STAGE.text,
  tabActiveBg: STAGE.black,
  tabBarBorder: 'rgba(242,240,235,0.14)',
  toastBg: STAGE.raised,
  toastText: STAGE.text,
  buttonPrimaryBg: STAGE.text,
  buttonPrimaryText: STAGE.black,
  overlay: 'rgba(0,0,0,0.62)',
  accentGold: STAGE.text,
  accentGoldSoft: STAGE.raised,
  goldHairline: 'rgba(242,240,235,0.14)',
  goldTransparent: 'rgba(8,8,10,0)',
  goldFrom: STAGE.text,
  goldTo: STAGE.text,
  textOnGold: STAGE.black,
  danger: STAGE.text,
  dangerSoft: STAGE.raised,
  heroFrom: STAGE.black,
  heroTo: STAGE.black,
  skeleton: STAGE.raised,
  stage: '#EDECE8',
  tally: STAGE.tally,
  raised: STAGE.raised,
  hairline: 'rgba(242,240,235,0.14)',
  faint: STAGE.textFaint
};

export type ThemeColors = typeof lightColors;

// Обратная совместимость: статичный импорт COLORS остаётся валидным (студия).
export const COLORS = lightColors;

// --- Дизайн-константы ---

// Older names of the display face, kept for callers: Inter Tight now.
export const LABEL_FACE = FONTS.display;
export const SERIF = FONTS.textSemibold;
export const SERIF_BOLD = FONTS.textSemibold;
export const DISPLAY = FONTS.display;

// Squared: buttons, frames and prints 2, a sheet's top 10. `pill` is kept as a name and is squared too.
export const RADII = { print: 2, sm: 2, md: 2, lg: 4, xl: 6, sheet: 10, pill: 2 } as const;

// Базовая шкала отступов.
export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

// Hard, short shadows (a flash or a key light), only under subjects and floating slips.
export const SHADOWS: Record<'card' | 'floating' | 'button', ViewStyle> = {
  card: { shadowColor: '#000000', shadowOpacity: 0, shadowRadius: 0, shadowOffset: { width: 0, height: 0 }, elevation: 0 },
  floating: { shadowColor: '#000000', shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  button: { shadowColor: '#000000', shadowOpacity: 0, shadowRadius: 0, shadowOffset: { width: 0, height: 0 }, elevation: 0 }
};

/**
 * Typography. Colour is set where used, from the theme. Display lines are capitals with tight tracking; their
 * line height never goes under the face's own box (see StageTitle), so Й and Ё are never cut on iOS.
 */
export const TYPE: Record<'display' | 'title' | 'eyebrow' | 'body' | 'caption' | 'screenTitle' | 'itemTitle' | 'sectionTitle' | 'price' | 'note', TextStyle> = {
  // A screen's title: one calm line, Inter Tight 800, sentence case (StageTitle sets it).
  screenTitle: { fontFamily: FONTS.displayHeavy, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  // A garment's or a look's name: Golos 600.
  itemTitle: { fontFamily: FONTS.textSemibold, fontSize: 23, lineHeight: 28, letterSpacing: -0.3 },
  sectionTitle: { fontFamily: FONTS.textSemibold, fontSize: 19, lineHeight: 24, letterSpacing: -0.2 },
  price: { fontFamily: FONTS.textSemibold, fontSize: 20, lineHeight: 24, fontVariant: ['lining-nums'] },
  display: { fontFamily: FONTS.display, fontSize: 30, lineHeight: 36, letterSpacing: -1, textTransform: 'uppercase' },
  title: { fontFamily: FONTS.textSemibold, fontSize: 16, lineHeight: 22 },
  // A field's or a group's label: plain Golos, sentence case.
  eyebrow: { fontFamily: FONTS.textMedium, fontSize: 13, lineHeight: 18 },
  body: { fontFamily: FONTS.text, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: FONTS.text, fontSize: 12, lineHeight: 16 },
  // A show note: «ВЫХОД 07». At most once a screen, never for what the user must read to use it; never under 11 pt.
  note: { fontFamily: FONTS.monoMedium, fontSize: 11, lineHeight: 15, letterSpacing: 0.66, textTransform: 'uppercase' }
};
