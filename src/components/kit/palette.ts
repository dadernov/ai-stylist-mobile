import { useTheme } from '../../constants/ThemeContext';
import { Palette, PALETTES } from '../../constants/theme';

/** A theme's colours by role (design/tokens.ts), with which theme it is. */
export type AppPalette = Palette & { isDark: boolean };

const DARK: AppPalette = { ...PALETTES.dark, isDark: true };
const LIGHT: AppPalette = { ...PALETTES.light, isDark: false };

/** The colours of one theme, for what is always dark or always light (over a photograph, in the share card). */
export const paletteFor = (isDark: boolean) => (isDark ? DARK : LIGHT);

/** The colours of the theme now, or of the `tone` a component is told to take. */
export function usePalette(tone?: 'dark' | 'light'): AppPalette {
  const { isDark } = useTheme();
  return paletteFor(tone ? tone === 'dark' : isDark);
}

/** A hex colour with alpha: a gradient fades to its own colour at 0, never to transparent black. */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
