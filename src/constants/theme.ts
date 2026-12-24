// The app's side of the design tokens (design/tokens.ts, shared with the site): the faces, the text styles and the shadows
// as React Native wants them. Screens take colours from usePalette(), never from here or from a hex.

import type { TextStyle, ViewStyle } from 'react-native';
import { PALETTES, SHADOW, SIZE } from '../../design/tokens';

export { MOTION, PALETTES, RADIUS, SIZE, SPACE } from '../../design/tokens';
export type { Palette } from '../../design/tokens';

/**
 * The faces, by family name (custom fonts ignore fontWeight). Geologica, drawn Cyrillic first, for titles, names and
 * numbers; Golos Text for everything that is read. The names are the keys App.tsx loads them under.
 */
export const FONTS = {
  display: 'Geologica_600SemiBold',
  text: 'GolosText_400Regular',
  textMedium: 'GolosText_500Medium',
  textSemibold: 'GolosText_600SemiBold'
} as const;

/** The light ground garment photos stand on in both themes: black jeans vanish on a dark one. */
export const PRINT = PALETTES.light.ground;

/** A layered shadow. It needs a filled view under it. */
export const shadow = (isDark: boolean, kind: 'card' | 'lift' = 'card'): ViewStyle => ({ boxShadow: SHADOW[isDark ? 'dark' : 'light'][kind] });

const set = (key: keyof typeof SIZE, fontFamily: string, letterSpacing = 0): TextStyle =>
  ({ fontFamily, fontSize: SIZE[key].size, lineHeight: SIZE[key].line, letterSpacing });

/** The text styles. Colour is set where they are used. Display text goes through display(), which knows Chinese. */
export const TYPE = {
  screen: set('screen', FONTS.display, -0.9),
  title: set('title', FONTS.display, -0.45),
  heading: set('heading', FONTS.display, -0.3),
  control: set('control', FONTS.textSemibold, -0.1),
  body: set('body', FONTS.text),
  bodyMedium: set('body', FONTS.textMedium),
  caption: set('caption', FONTS.text),
  captionMedium: set('caption', FONTS.textMedium),
  tab: set('tab', FONTS.textMedium)
} as const;
