/**
 * The studio papers of «Обложка»: seamless coloured paper rolls, one per garment, look or section.
 * `ink` is the text colour on that paper (AA on the flat colour and on its sweep).
 *
 * The same values live as CSS custom properties in `styles/tokens.css` (`--paper-<name>`,
 * `--on-<name>`); keep the two in step.
 */
export type PaperName =
  | 'peony'
  | 'butter'
  | 'lilac'
  | 'pistachio'
  | 'sky'
  | 'mandarin'
  | 'cobalt'
  | 'cherry'
  | 'chocolate';

export const PAPERS: Record<PaperName, { hex: string; ink: string }> = {
  peony: { hex: '#F2A7C3', ink: '#000000' },
  butter: { hex: '#F4E1A1', ink: '#000000' },
  lilac: { hex: '#C9B8EC', ink: '#000000' },
  pistachio: { hex: '#C3D69E', ink: '#000000' },
  sky: { hex: '#A9CDEB', ink: '#000000' },
  mandarin: { hex: '#F27A3A', ink: '#000000' },
  cobalt: { hex: '#2340C8', ink: '#FFFFFF' },
  cherry: { hex: '#8E1630', ink: '#FFFFFF' },
  chocolate: { hex: '#4B2A1E', ink: '#FFFFFF' },
};

export const PAPER_NAMES = Object.keys(PAPERS) as PaperName[];
