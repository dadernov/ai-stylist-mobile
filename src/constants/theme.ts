// Светлая и тёмная палитры. Ключи в обеих палитрах ОБЯЗАНЫ совпадать.
// Тематизируем только структурные поверхности (фон/карточки/текст/границы/таб-бар/тосты).
// Цвет в приложение приносят бумаги (PAPERS): у каждой вещи и каждого образа своя.

import type { TextStyle, ViewStyle } from 'react-native';

// --- «Обложка»: цветная студийная бумага ---

export type PaperName = 'peony' | 'butter' | 'lilac' | 'pistachio' | 'sky' | 'mandarin' | 'cobalt' | 'cherry' | 'chocolate';

/**
 * The seamless studio papers garments and looks are shown on. `ink` is the text on the paper, `soft` the secondary text
 * (AA on the paper), `shade` the contact shadow under a garment standing on it: a deeper tone of the paper, never grey.
 * Papers keep their hex in both themes.
 */
export const PAPERS: Record<PaperName, { hex: string; ink: string; soft: string; shade: string }> = {
  peony: { hex: '#F2A7C3', ink: '#000000', soft: '#5C3F4A', shade: '#991345' },
  butter: { hex: '#F4E1A1', ink: '#000000', soft: '#665F44', shade: '#9C7B0E' },
  lilac: { hex: '#C9B8EC', ink: '#000000', soft: '#4E485C', shade: '#46238E' },
  pistachio: { hex: '#C3D69E', ink: '#000000', soft: '#4E563F', shade: '#596F2D' },
  sky: { hex: '#A9CDEB', ink: '#000000', soft: '#44525E', shade: '#1D5A8C' },
  mandarin: { hex: '#F27A3A', ink: '#000000', soft: '#4B2612', shade: '#792D05' },
  cobalt: { hex: '#2340C8', ink: '#FFFFFF', soft: '#BFC8EF', shade: '#0F1F66' },
  cherry: { hex: '#8E1630', ink: '#FFFFFF', soft: '#DBB4BD', shade: '#490917' },
  chocolate: { hex: '#4B2A1E', ink: '#FFFFFF', soft: '#AC9D98', shade: '#26150E' }
};

/** Every paper, in the spec's order: the order the hash picks from for a garment of unknown colour. */
export const PAPER_NAMES = Object.keys(PAPERS) as PaperName[];

/**
 * The faces, by family name (custom fonts ignore fontWeight). Display: Noto Serif Display (titles, names, big numbers,
 * prices); text and UI: Jost; the stylist's hand: Bad Script (one short remark a screen, never on a control).
 */
export const FONTS = {
  display: 'NotoSerifDisplay_300Light',
  displayItalic: 'NotoSerifDisplay_300Light_Italic',
  displayRegular: 'NotoSerifDisplay_400Regular',
  displayMedium: 'NotoSerifDisplay_500Medium',
  text: 'Jost_400Regular',
  textMedium: 'Jost_500Medium',
  textSemibold: 'Jost_600SemiBold',
  hand: 'BadScript_400Regular'
} as const;

export const lightColors = {
  // Chrome is white and true black; colour comes from the papers.
  background: '#FFFFFF',
  card: '#FFFFFF',
  surface: 'rgba(0,0,0,0.05)',
  chip: '#F2F2F2',
  accent: '#E6E6E6',
  border: 'rgba(0,0,0,0.10)',
  text: '#000000',
  muted: '#5C5C5C',
  success: '#2E7D32',
  tabActiveBg: '#FFFFFF',
  tabBarBorder: 'rgba(0,0,0,0.10)',
  toastBg: '#000000',
  toastText: '#FFFFFF',
  buttonPrimaryBg: '#000000',
  buttonPrimaryText: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.4)',
  // Legacy token names keep existing screens on the shared accent palette.
  accentGold: '#000000',
  accentGoldSoft: '#F2F2F2',
  goldHairline: 'rgba(0,0,0,0.10)',
  goldTransparent: 'rgba(255,255,255,0)',
  goldFrom: '#000000',
  goldTo: '#000000',
  textOnGold: '#FFFFFF',
  danger: '#C62828',
  dangerSoft: '#FDECEE',
  heroFrom: '#FFFFFF',
  heroTo: '#FFFFFF',
  skeleton: '#EDEDED',
  // The light stage garment photos stand on, in both themes: black jeans vanish on a dark one.
  stage: '#F2F2F2'
};

export const darkColors: typeof lightColors = {
  background: '#000000',
  card: '#161616',
  surface: 'rgba(255,255,255,0.08)',
  chip: '#161616',
  accent: '#2A2A2A',
  border: 'rgba(255,255,255,0.12)',
  text: '#FFFFFF',
  muted: '#A3A3A3',
  success: '#6FBF73',
  tabActiveBg: '#000000',
  tabBarBorder: 'rgba(255,255,255,0.12)',
  toastBg: '#FFFFFF',
  toastText: '#000000',
  buttonPrimaryBg: '#FFFFFF',
  buttonPrimaryText: '#000000',
  overlay: 'rgba(0,0,0,0.6)',
  accentGold: '#FFFFFF',
  accentGoldSoft: '#161616',
  goldHairline: 'rgba(255,255,255,0.12)',
  goldTransparent: 'rgba(0,0,0,0)',
  goldFrom: '#FFFFFF',
  goldTo: '#FFFFFF',
  textOnGold: '#000000',
  danger: '#FF5A5F',
  dangerSoft: '#2A1213',
  heroFrom: '#000000',
  heroTo: '#000000',
  skeleton: '#1F1F1F',
  stage: '#F2F2F2'
};

export type ThemeColors = typeof lightColors;

// Обратная совместимость: статичный импорт COLORS остаётся валидным (светлая палитра).
export const COLORS = lightColors;

// --- Дизайн-константы ---

// Older names of the display face, kept for callers: all are Noto Serif Display now.
export const LABEL_FACE = FONTS.display;
export const SERIF = FONTS.display;
export const SERIF_BOLD = FONTS.displayMedium;
export const DISPLAY = FONTS.display;

// Paper tiles and covers are prints (6); sheets round their top (28); buttons and chips are pills.
export const RADII = { print: 6, sm: 12, md: 18, lg: 24, xl: 30, sheet: 28, pill: 999 } as const;

// Базовая шкала отступов.
export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

// Shadows only under floating garments, the floating tab bar and lifted tiles: everything else is flat.
export const SHADOWS: Record<'card' | 'floating' | 'button', ViewStyle> = {
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0
  },
  floating: {
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6
  },
  button: {
    shadowColor: '#000000',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0
  }
};

// Типографика. Цвет задаётся на месте использования из токенов темы (или onPaper на бумаге).
export const TYPE: Record<'display' | 'title' | 'eyebrow' | 'body' | 'caption' | 'screenTitle' | 'itemTitle' | 'sectionTitle' | 'price', TextStyle> = {
  // Screen title: the Didone light, large, tight.
  screenTitle: { fontFamily: FONTS.display, fontSize: 40, lineHeight: 44, letterSpacing: -0.5 },
  // A garment's or a look's name.
  itemTitle: { fontFamily: FONTS.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.3 },
  // A section inside a screen or a sheet.
  sectionTitle: { fontFamily: FONTS.displayRegular, fontSize: 22, lineHeight: 26, letterSpacing: -0.2 },
  // Prices and big numbers: always lining figures.
  price: { fontFamily: FONTS.displayRegular, fontSize: 22, lineHeight: 26, fontVariant: ['lining-nums'] },
  display: { fontFamily: FONTS.display, fontSize: 30, lineHeight: 36, letterSpacing: -0.3 },
  title: { fontFamily: FONTS.textSemibold, fontSize: 16, lineHeight: 22 },
  // A field's or a group's label: small, sentence case, never capitals.
  eyebrow: { fontFamily: FONTS.textMedium, fontSize: 13, lineHeight: 18 },
  body: { fontFamily: FONTS.text, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: FONTS.text, fontSize: 12, lineHeight: 16 }
};
