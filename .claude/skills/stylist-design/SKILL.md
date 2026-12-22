---
name: stylist-design
description: TryLook's own design rules («Подиум», React Native). Load before changing any screen, component, copy or style in src/ or App.tsx, alongside frontend-design.
---

# TryLook design — «Подиум»

**TryLook is your own show.** Your clothes are the collection, you are the model, every try-on is an exit. Dark theme =
**the show** (black, one hard light, a reflecting floor); light theme = **the studio** (white cyclorama, soft horizon,
contact shadows). Same layouts, different light. Spec (binding): docs/superpowers/specs/2026-11-10-trylook-podium-design.md;
visual target: /root/ai-stylist-keep/podium-assets/spike/. No props or decor: no hangers, curtains, brass, paper, serif.

**Second pass (2026-11-11), the owner: «интуитивный интерфейс, сейчас как-то нагромождено всё».** Calm and obvious wins:
one hero and one filled primary per screen, at most four elements between the hero and the tab bar, plain Golos words for
anything the user must read, familiar controls (a row of words as a filter, a segmented control, «2 из 5»), 20 pt
gutters. The exit number appears only behind the focused garment, on a finished try-on and on the opened look.

## One staging per tab (no two layouts alike)
Гардероб = the collection (`wardrobe/Collection`: title + count, category words, one garment in the light, its number
behind at the top left, the plain ruler under it, name / one plain line / two equal buttons; «Все вещи» = a grid sheet) ·
Примерка = the garment chooser (no photo of the person: the wardrobe as squares, three a row, a bar «Очистить» /
«Примерить · N вещи» over the tab bar; the result still lands here: generation view untouched; reveal = `Flash` then flash-grey) · Идеи = today's line-up (numbered exits, a figure on the floor) · Образы = the contact
sheet (`FilmFrame` strips, the chosen frame big) · Профиль = the backstage pass, «Показ / Студия» · Вход = house lights.

## Tokens (src/constants/theme.ts; never invent values)
- `STAGE`: show black #08080A, graphite #141416, raised #1C1C1F, hairline #2A2A2E, text #F2F0EB, textSoft #8E8C88,
  textFaint #5A5956; studio cyclorama #F3F2EF, white, studioHairline #DAD8D3, ink #0C0C0D, inkSoft #6B6966, inkFaint
  #A3A19C; tally #FF3B2F; flashGrey #3A3A3C. `lightColors` (studio) / `darkColors` (show) keep every old key (+ tally,
  raised, hairline, faint). `danger` is the ink: errors are words plus the tally dot.
- **Red is light only**: a dot, the scrubber's mark, a 1 px frame, a 3 px stripe. Never a fill, a button or body text.
- `useStageColors()` → `{ show, ground, surface, raised, ink, soft, faint, line, edge, tally, primaryFill, primaryInk, dim, neighbour }`.
- Type (studio.ts): `display(900|800)` Inter Tight (numbers, the wordmark, screen titles in 800); `font('regular'|'medium'|
  'semibold')` Golos Text (names 20–24 600, body 15/21, buttons 16 600); `mono(500|400)` IBM Plex Mono: at most once a
  screen, ≥ 11 pt, never for what must be read (`TYPE.note`). `fitLines(text, lines)` for anything that may be long.
- Shapes: radius 2 (buttons, frames), sheets 10 at the top; icon buttons squared, 36–40 pt drawn, 44 pt to touch.

## Components (src/components/stage, `import … from '../stage'`)
- `StageBackdrop { children, light?, floor? }` + `useStageScene({ light: 'spot'|'pool'|'none'|'flash', floor })`: prepared
  light images (cone, pool, vignette, studio horizon, flash-grey), 600 ms cross-fade on a theme switch. App draws one.
- `StageButton { label, onPress, variant: 'primary'|'secondary'|'link', icon?, size: 'md'|'sm', busy?, disabled?, light?:
  'show'|'studio', danger? (tally dot), compact? }`; `StageIconButton { icon, label, onPress, primary?, size?, light? }`.
- `StageTitle { title, subtitle?, eyebrow? (old name of subtitle), tally?, right?, size? (28; 26 < 360 pt), color? }`: one
  line, Inter Tight 800, sentence case, a plain Golos line under it. `ShowNote { children, tally?, tone, size? (≥ 11) }` +
  `noteJoin(...)` («Рубашка · молочный»).
- `ExitNumber { value, height, maxWidth, color?, outline?, roll?, opacity?, style }` (render first, behind the subject;
  `exitNumberMetrics`, `formatExit(n, total)`); `Scrubber { count, current, stops?, position?, marks?, onSeek?, onSeekEnd?,
  interactive?, width }` (44 pt, native mark).
- `Spot { uri|source, aspect?, width, height, framed?, reflection?, pool?, shadow?, light? }`: a subject standing on the
  box's bottom edge; leave ~16 % of room under it. Photos that are not cut-outs stand as a white-framed print.
- `FilmFrame { uri|source, aspect?, width, photoHeight, number, edge?, selected?, onPress? }` + `filmFrameHeight()`;
  `Flash { fire, onDone? }`; `StageEmpty { title, hint?, actionLabel?, onAction?, number?, icon? }`; `StageToast { message,
  tone, progress }`; `StageSheet` (= StudioSheet: graphite / white, Golos 600 18 pt title, squared ✕ 40, rows ≥ 52 pt);
  `Wordmark { width, color? }`. Tab bar (App.tsx): icon + Golos 12 label per tab, active = ink + heavier line + semibold (no dot: it reads as a badge), 58 pt + inset.
- `STAGE_IMAGES`, `coverRect(image, w, h)` (draw with resizeMode "stretch"; "cover" is banned by tests/generation-reveal).
- Legacy shims compile and render on the stage: PillButton, Pill, ChoicePill, Chip, Glass, ScreenHeader, EmptyState,
  AppDialog, PhotoSourcePicker, StudioSheet, StudioBackdrop/PaperBackdrop (= StageBackdrop), PaperSurface, useGround.

## Rules
- The exit number is the signature, used sparingly (see above); where it sits behind a subject it is smaller than the
  subject, inside the gutter, never cut into an unreadable shape by the edge and never against text.
- «Выход» only with its number (`t('Выход {n}')`): alone it reads as «sign out». The action is «Примерить».
- Only data that exists: no invented counts («надевала N раз» only if the app records it).
- User photos and try-ons are photographs: full-bleed or framed, the number laid over the photo's edge, never behind a
  figure cut out at run time.
- No mystery icons: icon-only only for ＋, ✕, share, heart, filter; destructive actions labelled. The wardrobe scrubber
  (`Scrubber plain`, the owner's «крутилка») is the one allowed ruler; nowhere else. No jargon or fake data (season codes, barcodes, film codes, «Вещь 02», «02 →»).
- Banned: pills/capsules, coloured fields, gradient washes, serif, red fills, emoji, sparkles, mono caps for information,
  runtime blur.

## Copy and motion
Russian «ты», plain verbs. Every new t() string gets RU/EN/ZH (`node tests/i18n-coverage.cjs`). Motion answers the
show: swipe with snap, the number rolls, the light comes up, the flash. Native driver for transform and opacity only;
`useReducedMotion()`: no roll, flash or fades, touches still answer.

## iPhone pitfalls (web shots lie)
Never `adjustsFontSizeToFit` with more than one line (`fitLines`). `flexShrink: 1` on text in rows. No `flex: 1` children
inside ScrollView content unless the parent has a fixed height. Every image explicit width/height. Safe areas top and
bottom, 44 pt targets. Display text: line height ≥ the face's box or padding (`titleBox`), else iOS cuts Й. Shadows need a
fill on iOS. `overflow: 'clip'` on the web only for stages that move (a scroll container shifts on click).

## Check before committing
`flock /root/.heavy.lock nice -n 10 npx tsc --noEmit` and `npm test`; export with
`/root/ai-stylist-keep/qa-tools/export-worktree.sh <worktree> <scratch>/web`; shoot with `app-shots.cjs` (THEMES, W=320);
read every PNG, both lights; delete the export. Generation files: tokens only.
