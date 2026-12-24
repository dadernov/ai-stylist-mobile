/** design/tokens.ts (the app's tokens) as CSS variables: light by default, dark by the system or by the switch. */
import { PALETTES, RADIUS, SHADOW, type Palette } from '../../../design/tokens';

const theme = (name: 'light' | 'dark') => {
  const p: Palette = PALETTES[name];
  return [
    `color-scheme:${name}`, `--ground:${p.ground}`, `--surface:${p.surface}`, `--raised:${p.raised}`, `--high:${p.high}`, `--fill:${p.fill}`,
    `--tile-a:${p.tile[0]}`, `--tile-b:${p.tile[1]}`, `--ink:${p.ink}`, `--soft:${p.soft}`, `--faint:${p.faint}`, `--line:${p.line}`, `--edge:${p.edge}`,
    `--accent:${p.accent}`, `--on-accent:${p.onAccent}`, `--primary:${p.primary}`, `--on-primary:${p.onPrimary}`, `--dim:${p.dim}`, `--veil:${p.veil}`,
    `--sh-card:${SHADOW[name].card}`, `--sh-lift:${SHADOW[name].lift}`,
  ].join(';');
};
const radii = Object.entries(RADIUS).map(([name, value]) => `--r-${name}:${value}px`).join(';');

export const tokensCss = [
  `:root{${radii};${theme('light')}}`,
  `@media (prefers-color-scheme:dark){:root:not([data-theme='light']){${theme('dark')}}}`,
  `:root[data-theme='dark']{${theme('dark')}}`,
  // A panel that is dark in both themes.
  `.on-dark{${theme('dark')}}`,
].join('');

export const GROUND = { light: PALETTES.light.ground, dark: PALETTES.dark.ground };
