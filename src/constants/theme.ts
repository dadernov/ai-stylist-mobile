// «Примерочная»: the room by day (light theme) and in the evening (dark theme). The keys of both palettes MUST match.
// Colour comes from materials and photographs (plaster, linen, velvet, brass, the clothes), never from flat fields.

import type { TextStyle, ViewStyle } from 'react-native';

/**
 * The room's materials, by name. Day: limewash plaster, linen, travertine, espresso ink. Evening: the dark wall, a raised
 * surface, lamp-lit plaster, ivory text. The curtain's oxblood velvet is the single accent (the primary button by day);
 * brass is for the rail, hooks, hairlines, the active dot and focus rings, never for text on a light ground.
 */
export const ROOM = {
  plaster: '#EFE9DF',
  linen: '#E3DACB',
  travertine: '#CFC3B2',
  ivory: '#F3ECE0',
  espresso: '#1E1915',
  espressoSoft: '#6F655B',
  wall: '#15110F',
  raised: '#211B18',
  lampPlaster: '#3A2F29',
  ivorySoft: '#A99C8D',
  velvet: '#5A1622',
  velvetFold: '#3A0D16',
  velvetHigh: '#7C2632',
  brass: '#B08A4F',
  brassDeep: '#8A6A3A'
};

// --- Legacy «Обложка» paper names, kept so old callers compile. Every paper is now a neutral print of the room. ---

export type PaperName = 'peony' | 'butter' | 'lilac' | 'pistachio' | 'sky' | 'mandarin' | 'cobalt' | 'cherry' | 'chocolate';

const IVORY_PRINT = { hex: ROOM.ivory, ink: ROOM.espresso, soft: '#6F655B', shade: '#5B4532' };
const LINEN_PRINT = { hex: ROOM.linen, ink: ROOM.espresso, soft: '#5F564D', shade: '#5B4532' };

/**
 * What used to be coloured studio papers: every name is now an ivory or a linen print (no coloured field renders anywhere),
 * with espresso ink, secondary text that keeps AA on it, and a warm brown contact shade. Same values in both themes: a
 * print is a print on the evening wall too.
 */
export const PAPERS: Record<PaperName, { hex: string; ink: string; soft: string; shade: string }> = {
  peony: IVORY_PRINT,
  butter: IVORY_PRINT,
  lilac: IVORY_PRINT,
  pistachio: IVORY_PRINT,
  sky: IVORY_PRINT,
  mandarin: IVORY_PRINT,
  cobalt: LINEN_PRINT,
  cherry: LINEN_PRINT,
  chocolate: LINEN_PRINT
};

/** Every paper name, in the old spec's order (paperFor still hashes over it). */
export const PAPER_NAMES = Object.keys(PAPERS) as PaperName[];

/**
 * The faces, by family name (custom fonts ignore fontWeight). Display: Playfair Display 400 / 400 italic / 500 (titles,
 * names, big numbers); text and UI: Golos Text 400/500/600. There is no handwriting face: `hand` is the Playfair italic
 * (a pencil caption). Prices set the ₽ sign in Golos: Playfair has no glyph for it.
 */
export const FONTS = {
  display: 'PlayfairDisplay_400Regular',
  displayItalic: 'PlayfairDisplay_400Regular_Italic',
  displayRegular: 'PlayfairDisplay_400Regular',
  displayMedium: 'PlayfairDisplay_500Medium',
  text: 'GolosText_400Regular',
  textMedium: 'GolosText_500Medium',
  textSemibold: 'GolosText_600SemiBold',
  hand: 'PlayfairDisplay_400Regular_Italic'
} as const;

/** The room by day. */
export const lightColors = {
  background: ROOM.plaster,
  card: ROOM.ivory,
  surface: 'rgba(30,25,21,0.05)',
  chip: ROOM.linen,
  accent: ROOM.travertine,
  border: 'rgba(30,25,21,0.16)',
  text: ROOM.espresso,
  muted: ROOM.espressoSoft,
  success: '#4E6B3C',
  tabActiveBg: ROOM.plaster,
  tabBarBorder: 'rgba(30,25,21,0.12)',
  toastBg: ROOM.espresso,
  toastText: ROOM.ivory,
  buttonPrimaryBg: ROOM.velvet,
  buttonPrimaryText: ROOM.ivory,
  overlay: 'rgba(30,25,21,0.40)',
  // Legacy names: the old «gold» accents are the room's ink now (brass is never text on a light ground).
  accentGold: ROOM.espresso,
  accentGoldSoft: ROOM.linen,
  goldHairline: 'rgba(30,25,21,0.16)',
  goldTransparent: 'rgba(239,233,223,0)',
  goldFrom: ROOM.espresso,
  goldTo: ROOM.espresso,
  textOnGold: ROOM.ivory,
  danger: '#9E2A22',
  dangerSoft: '#F1DCD5',
  heroFrom: ROOM.plaster,
  heroTo: ROOM.plaster,
  skeleton: ROOM.linen,
  // The light ground garment photos stand on, in both themes: black jeans vanish on a dark one.
  stage: ROOM.ivory,
  // «Примерочная» additions.
  brass: ROOM.brass,
  velvet: ROOM.velvet,
  raised: ROOM.ivory,
  hairline: 'rgba(30,25,21,0.14)'
};

/** The room in the evening. */
export const darkColors: typeof lightColors = {
  background: ROOM.wall,
  card: ROOM.raised,
  surface: 'rgba(243,236,224,0.07)',
  chip: ROOM.raised,
  accent: ROOM.lampPlaster,
  border: 'rgba(243,236,224,0.16)',
  text: ROOM.ivory,
  muted: ROOM.ivorySoft,
  success: '#9DBB84',
  tabActiveBg: ROOM.wall,
  tabBarBorder: 'rgba(243,236,224,0.12)',
  toastBg: ROOM.ivory,
  toastText: ROOM.espresso,
  buttonPrimaryBg: ROOM.ivory,
  buttonPrimaryText: ROOM.espresso,
  overlay: 'rgba(0,0,0,0.6)',
  accentGold: ROOM.ivory,
  accentGoldSoft: ROOM.raised,
  goldHairline: 'rgba(243,236,224,0.16)',
  goldTransparent: 'rgba(21,17,15,0)',
  goldFrom: ROOM.ivory,
  goldTo: ROOM.ivory,
  textOnGold: ROOM.espresso,
  danger: '#E58A7C',
  dangerSoft: '#3A1A17',
  heroFrom: ROOM.wall,
  heroTo: ROOM.wall,
  skeleton: ROOM.raised,
  stage: ROOM.ivory,
  brass: ROOM.brass,
  velvet: ROOM.velvet,
  raised: ROOM.raised,
  hairline: 'rgba(243,236,224,0.14)'
};

export type ThemeColors = typeof lightColors;

// Обратная совместимость: статичный импорт COLORS остаётся валидным (дневная палитра).
export const COLORS = lightColors;

// --- Дизайн-константы ---

// Older names of the display face, kept for callers: all are Playfair Display now.
export const LABEL_FACE = FONTS.display;
export const SERIF = FONTS.display;
export const SERIF_BOLD = FONTS.displayMedium;
export const DISPLAY = FONTS.display;

// Squared: prints and buttons 2–3, a sheet's top 14. `pill` is kept as a name and is squared too.
export const RADII = { print: 2, sm: 3, md: 4, lg: 6, xl: 8, sheet: 14, pill: 3 } as const;

// Базовая шкала отступов.
export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

// Shadows are warm and soft: under hanging garments, prints, the primary button and floating slips. Never grey cards.
export const SHADOWS: Record<'card' | 'floating' | 'button', ViewStyle> = {
  card: {
    shadowColor: '#3A2A1C',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0
  },
  floating: {
    shadowColor: '#2A1E14',
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6
  },
  button: {
    shadowColor: ROOM.velvetFold,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4
  }
};

// Типографика. Цвет задаётся на месте использования из токенов темы.
export const TYPE: Record<'display' | 'title' | 'eyebrow' | 'body' | 'caption' | 'screenTitle' | 'itemTitle' | 'sectionTitle' | 'price', TextStyle> = {
  // Screen title: Playfair, big and tight (30/36 under 360 pt: RoomTitle does it).
  screenTitle: { fontFamily: FONTS.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.4 },
  // A garment's or a look's name.
  itemTitle: { fontFamily: FONTS.display, fontSize: 27, lineHeight: 32, letterSpacing: -0.2 },
  // A section inside a screen or a sheet.
  sectionTitle: { fontFamily: FONTS.display, fontSize: 22, lineHeight: 27, letterSpacing: -0.1 },
  // Prices and sums: Golos (Playfair has no ₽), lining figures.
  price: { fontFamily: FONTS.textMedium, fontSize: 20, lineHeight: 24, fontVariant: ['lining-nums'] },
  display: { fontFamily: FONTS.display, fontSize: 30, lineHeight: 36, letterSpacing: -0.3 },
  title: { fontFamily: FONTS.textSemibold, fontSize: 16, lineHeight: 22 },
  // A field's or a group's label: small, sentence case, never capitals.
  eyebrow: { fontFamily: FONTS.textMedium, fontSize: 13, lineHeight: 18 },
  body: { fontFamily: FONTS.text, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: FONTS.text, fontSize: 12, lineHeight: 16 }
};
