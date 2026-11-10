---
name: stylist-design
description: TryLook's own design rules («Обложка», React Native). Load before changing any screen, component, copy or style in src/ or App.tsx, alongside frontend-design.
---

# TryLook design — «Обложка»

A fashion magazine about you. Every garment is shot alone on its own sheet of coloured studio paper; every look is a
cover. **The one memorable thing: colour that comes from your clothes.** The paper behind a piece is chosen to
flatter it, and a screen takes the paper of what is in focus. Do not add other bold devices next to it.
Spec: docs/superpowers/specs/2026-11-09-trylook-redesign-design.md.

## Tokens (src/constants/theme.ts, src/components/studio/*.ts — never invent values)
- Papers `PAPERS[name] = { hex, ink, soft, shade }`: peony #F2A7C3, butter #F4E1A1, lilac #C9B8EC, pistachio #C3D69E,
  sky #A9CDEB, mandarin #F27A3A (ink #000); cobalt #2340C8, cherry #8E1630, chocolate #4B2A1E (ink #FFF).
  `soft` = secondary text on it (AA), `shade` = its contact shadow. Papers keep their hex in the dark theme.
- Neutrals: ink #000000 (`INK`, never #0B0B0B/#111/#121417), white, stage #F2F2F2, secondary #5C5C5C, hairline
  rgba(0,0,0,.10), danger #C62828. Dark: base #000, raised #161616, secondary #A3A3A3. Theme keys via `useTheme()`.
- Type: `serif('light'|'lightItalic'|'regular'|'medium')` Noto Serif Display (titles, names, big numbers, prices: lining
  figures); `font('regular'|'medium'|'semibold')` Jost (UI; 'bold' = 600); `hand()` Bad Script. Scale: `TYPE.screenTitle`
  40/44 (34/38 under 360 pt; ScreenHeader does it), `itemTitle` 28/32 light, `sectionTitle` 22/26, `price`; buttons
  16/20 medium, body 15/22, secondary 13/18, small 12/16. Sentence case.
- Shapes: pills (999) for buttons and chips; paper tiles and covers `RADII.print` (6); sheets top 28. Shadows only under
  floating garments (`PAPERS[p].shade`), the tab bar and lifted tiles.

## Paper API
- `paperFor(item)` (colour family from profile hex or name, then a stable hash of the id), `paperForLook(items)` (first
  top/one-piece), `onPaper(p)` → `{ ink, soft, isDark }`, `DEFAULT_PAPER` (lilac), `colourFamily(name, hex)`.
- Whole screen: `useStudioPaper(paper)` (App backdrop, 600 ms cross-fade, null = white/black). A section:
  `<PaperBackdrop paper>`. A tile or cover: `<PaperSurface paper />` behind its content (flat + sweep + grain).
  `<Grain />` once per paper surface, never per small tile.
- Text over a paper takes the paper's ink: `onPaper(p)` or `useGround()` (white surfaces reset it via `GroundProvider`
  null: StudioSheet, AppDialog, Glass). White text on butter is unreadable: never the theme colour on a paper.
- `useStudioTint`/`studioTint` are legacy (show only papers the theme text can stand on); don't use them in new code.

## Components
- `PillButton label icon? variant('primary'|'secondary'|'glass') paper? busy? disabled? size?`: primary ink pill (white
  pill on a dark paper or black), secondary 1.5 px outline in the ground's text colour, glass only over photos. Selection
  haptic. Legacy `Pill` keeps its props (default = outline pill filled with the page colour); prefer PillButton.
- `ChoicePill`/`Chip` (ink when chosen), `ScreenHeader` (serif title in the ground's ink), `EmptyState` (a small cover
  on `paper`, default lilac), `StudioSheet` (white, serif title), `Wordmark width color?` (SVG masthead/logo),
  `Glass` = white chrome card with a hairline (`blur` only over a photo), `AppPressable haptics="selection"`.
- Tab bar (App.tsx): ink capsule, the active tab a white pill with icon + name sliding on native springs.

## Patterns
- One paper fills a screen or section; several papers side by side only for several garments/looks (grids, rails, tags).
  Chrome (bars, sheets, lists) is white or ink.
- Garments float on their paper with a soft contact shadow, no frame. A photo with a ground (not a cut-out,
  `isCutout`) is a print: thin white border on its paper. Unknown colour → paper by hash; never a grey void.
- One primary action per screen. Empty states: a small cover, one line, one button.
- Bad Script: at most one remark per screen, ≤ 4 words, never on a control.

## Banned (they read as generated)
ALL-CAPS eyebrows/labels above headings; middle-dot meta strings (two facts side by side instead); sparkles/✨ (Ideas uses
Lightbulb); emoji; arrows in button text; gradient washes other than the paper sweep; glass on content cards; identical
grey-shadowed cards; tinted near-black as black; many saturated colours fighting on one screen.

## Copy
Russian «ты», plain verbs, the button says what happens («Примерить», «В гардероб», «Сохранить обложку»). Errors say what
happened and how to fix it. No exclamation marks (except the hand), no «умный», «магия», «AI-стилист». Every new string
gets RU/EN/ZH (screen tasks list new keys; the dictionaries are merged in Task 9).

## Motion
One orchestrated moment per screen plus motion that answers touches: paper cross-fade 600 ms; press scale 0.97 + selection
haptic; success haptic (`successHaptic`) when a look is saved or a try-on starts; like pop 1 → 1.25 → 1; lift 4–6 px.
Native driver only, no per-frame layout animation, no blur per tile. `useReducedMotion()`: no auto-cycling, instant
colour, no idle float; touches still answer with opacity. Haptics never on web (services/haptics does it).

## Check before committing
1. `flock /root/.heavy.lock nice -n 10 npx tsc --noEmit` (no new errors) and `... npm test`.
2. Export YOUR worktree (a plain `expo export` there bundles main's App.tsx through the node_modules symlink):
   `/root/ai-stylist-keep/qa-tools/export-worktree.sh <worktree> <scratch>/web`; its log must list your assets.
3. `cd /root/ai-stylist-keep/qa-tools && flock /root/.heavy.lock node app-shots.cjs <scratch>/web <scratch>/shots <prefix>`,
   then `W=320` again. Read every PNG: Cyrillic fonts, papers, nothing clipped at 320 (RU/EN/ZH), dark theme ink on
   papers, no red errors. Delete the export when done. Generation files keep their logic: only tokens reach them.
