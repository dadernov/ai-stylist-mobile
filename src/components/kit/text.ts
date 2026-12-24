import { Platform, TextStyle } from 'react-native';
import { FONTS } from '../../constants/theme';
import { getActiveLang } from '../../constants/i18n';

const GOLOS = { regular: FONTS.text, medium: FONTS.textMedium, semibold: FONTS.textSemibold };

/** Text that is read: Golos Text by family name (custom fonts ignore fontWeight). */
export const font = (weight: keyof typeof GOLOS = 'regular'): TextStyle => ({ fontFamily: GOLOS[weight] });

/** Chinese, Japanese or Korean characters in a text (Geologica has none of them). */
export const isCJK = (text?: string | null) => Boolean(text && /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/.test(text));

/** The system face for Chinese titles: a glyph Geologica lacks would fall back to a thin one. */
const CJK_DISPLAY: TextStyle = Platform.select<TextStyle>({
  ios: { fontFamily: 'PingFang SC', fontWeight: '600' },
  android: { fontFamily: 'sans-serif', fontWeight: '600' },
  default: { fontFamily: 'system-ui, -apple-system, "PingFang SC", "Noto Sans CJK SC", "Noto Sans SC", sans-serif', fontWeight: '600' }
});

/**
 * Titles, names and numbers: Geologica 600, sentence case, tight tracking. Given the `text`, a line with Chinese
 * characters takes the system face; without it, the interface's language decides.
 */
export const display = (text?: string): TextStyle =>
  (text !== undefined ? isCJK(text) : getActiveLang() === 'zh') ? CJK_DISPLAY : { fontFamily: FONTS.display };

/**
 * The text box of a title of size F. Geologica's own box is 1.25 em (ascent 0.99, descent 0.26); a line set tighter gets
 * the difference back as padding, so iOS never cuts Й or a descender.
 */
export const titleBox = (F: number, text?: string): TextStyle => text !== undefined && isCJK(text)
  ? { fontSize: F, lineHeight: Math.round(F * 1.25), letterSpacing: 0, paddingVertical: 0 }
  : { fontSize: F, lineHeight: Math.round(F * 1.12), letterSpacing: -F * 0.03, paddingTop: Math.ceil(F * 0.08), paddingBottom: Math.ceil(F * 0.06) };

/**
 * How a label fits its line: a single word may shrink to fit one line; several words wrap (up to `lines`) at the full size.
 * iOS mis-measures `adjustsFontSizeToFit` with more than one line (the text box takes all the height it is offered, which
 * inside a ScrollView stretches a pill over the whole screen), so the shrink is only ever used on one line.
 */
export function fitLines(text: string | undefined | null, lines: number, minimumFontScale = 0.8) {
  return text && /\s/.test(text.trim()) ? { numberOfLines: lines } : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale };
}
