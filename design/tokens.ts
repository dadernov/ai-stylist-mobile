// TryLook's design tokens: the one source for the app (src/constants/theme.ts) and the site (site/src/layouts/Base.astro
// writes them out as CSS variables). Plain values only, so both can import it. Change a value here and both change.
//
// The idea: a photo studio's neutral paper. Greys carry no tint, so the only colour on a screen is the clothes and the
// photographs. One accent, lipstick, marks what is chosen, on or needs attention; it never covers a large area.

export type Palette = {
  /** The page. */ ground: string;
  /** Cards, sheets, fields: lifted off the page. */ surface: string;
  /** What lies on a surface: a tile, a track, a secondary button. */ raised: string;
  /** The chosen or pressed state of a raised thing. */ high: string;
  /** A quiet control on any of them (a secondary button, a track): translucent, so it shows on the page and on a card alike. */ fill: string;
  /** The light behind a garment: a tile runs from the first to the second, so black and white clothes both stand out. */ tile: readonly [string, string];
  /** Text and icons. */ ink: string;
  /** Secondary text (AA on every surface). */ soft: string;
  /** Placeholders, idle marks (3:1). */ faint: string;
  /** A hairline between rows. */ line: string;
  /** The outline of a field or a control. */ edge: string;
  /** Lipstick: chosen, on, attention. */ accent: string;
  /** On the accent. */ onAccent: string;
  /** The main button. */ primary: string;
  onPrimary: string;
  /** Behind a sheet. */ dim: string;
  /** A translucent control over a photograph. */ veil: string;
};

export const PALETTES: { light: Palette; dark: Palette } = {
  light: {
    ground: '#F0F0EE', surface: '#FFFFFF', raised: '#E7E7E5', high: '#DADAD7', fill: 'rgba(21,21,22,0.07)', tile: ['#FFFFFF', '#F3F3F1'],
    ink: '#151516', soft: '#5E5E61', faint: '#87878A',
    line: 'rgba(21,21,22,0.09)', edge: 'rgba(21,21,22,0.18)',
    accent: '#CC2448', onAccent: '#FFFFFF', primary: '#151516', onPrimary: '#FFFFFF',
    dim: 'rgba(21,21,22,0.38)', veil: 'rgba(255,255,255,0.86)'
  },
  dark: {
    ground: '#101011', surface: '#1A1A1C', raised: '#262629', high: '#333337', fill: 'rgba(255,255,255,0.1)', tile: ['#57575D', '#3B3B40'],
    ink: '#F5F5F4', soft: '#A6A6A9', faint: '#77777B',
    line: 'rgba(255,255,255,0.08)', edge: 'rgba(255,255,255,0.18)',
    accent: '#F2506F', onAccent: '#FFFFFF', primary: '#F5F5F4', onPrimary: '#101011',
    dim: 'rgba(0,0,0,0.6)', veil: 'rgba(26,26,28,0.82)'
  }
};

/** Corners grow with the thing: a mark, a tile in a grid, a control, a card, a sheet. Never a capsule. */
export const RADIUS = { mark: 6, tile: 12, control: 14, card: 20, sheet: 28 } as const;

/** One spacing scale. */
export const SPACE = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 28, xxl: 40 } as const;

/** The app's type sizes with their line heights. Display sizes are set in Geologica, the rest in Golos Text. */
export const SIZE = {
  tab: { size: 11, line: 14 },
  caption: { size: 13, line: 18 },
  body: { size: 15, line: 22 },
  control: { size: 16, line: 21 },
  heading: { size: 18, line: 24 },
  title: { size: 22, line: 28 },
  screen: { size: 30, line: 38 },
  hero: { size: 40, line: 46 }
} as const;

/** Shadows in layers: a tight one where the thing touches, a wide soft one for its height. Same string on iOS and the web. */
export const SHADOW = {
  light: {
    card: '0px 1px 2px rgba(21,21,22,0.05), 0px 8px 24px -10px rgba(21,21,22,0.12)',
    lift: '0px 2px 4px rgba(21,21,22,0.06), 0px 18px 44px -14px rgba(21,21,22,0.24)'
  },
  dark: {
    card: '0px 1px 2px rgba(0,0,0,0.3)',
    lift: '0px 2px 6px rgba(0,0,0,0.36), 0px 22px 48px -14px rgba(0,0,0,0.66)'
  }
} as const;

/** Motion: how long a thing takes to answer, to change and to arrive (ms). Only transform and opacity move. */
export const MOTION = { answer: 140, change: 240, arrive: 420 } as const;
