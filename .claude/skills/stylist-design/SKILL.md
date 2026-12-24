---
name: stylist-design
description: TryLook's own design rules, for the app (React Native) and the site (Astro). Load before changing any screen, component, copy or style in src/, App.tsx or site/, alongside frontend-design.
---

# TryLook: one system for the app and the site

**A photo studio's neutral paper.** Greys carry no tint, so the only colour on a screen is the clothes and the photos. One
accent, lipstick, marks what is chosen, on or needs attention. Titles are Geologica 600, text is Golos Text. The app is
for an ordinary person with a wardrobe: no fashion-show or model vocabulary, «образ», never «выход».

## What the owner has rejected (do not come back to it)
Colour washes over old layouts; velvet, brass, hangers, serif; the runway (cones of light, exit numbers, mono captions,
a red dot as a status); figures assembled from cut-outs («пугала»); choosing a design in settings; crowded screens
(«нагромождено всё, нужен интуитивный интерфейс»); on the site: pinned or sliding sections driven by the scroll, and step
objects of different heights.

## Tokens
`design/tokens.ts` is the only source: PALETTES (light, dark), RADIUS, SPACE, SIZE, SHADOW, MOTION. The app takes them
through `src/constants/theme.ts` and `usePalette()`; the site writes them out as CSS variables in `site/src/layouts/Base.astro`.
`tests/design-tokens.cjs` fails on a raw colour, a capsule, a face typed in a screen, and on weak text contrast.
- `ground` page, `surface` cards and sheets, `raised`/`fill` quiet controls, `tile` the two stops behind a garment, `ink`,
  `soft` (secondary text), `faint` (placeholders only), `line`, `edge`, `accent`, `primary`/`onPrimary`.
- The accent never fills a large area and is never body text. Errors are the alert icon in the accent plus words.
- Corners grow with the thing: mark 6, tile 12, control 14, card 20, sheet 28. No capsules.
- Depth is a fill first, then the layered `shadow(isDark, 'card' | 'lift')`. Outlines only for what is chosen.

## App components (`src/components/kit`)
Button (primary, secondary, link), IconButton, Segmented (two or three views of one thing), ChoiceRow (one of many),
TextField, SearchField, Notice, Tile, Sheet, MoreSheet, ConfirmTryOn, Toast, EmptyState, Skeleton, ScreenTitle, Wordmark,
Spot, PieceStrip, PhotoShade, Scrubber (the wardrobe's «крутилка», the owner likes it; nowhere else), FadeInView.
Look here before drawing anything. Icons: lucide, stroke 1.75.

## Layout
- 20 pt gutters. One hero and one filled primary per screen. «Поддержка» stands at the top right of every tab.
- A photo is shown whole (never cropped), full-bleed or on a card; words over it stand on `PhotoShade`.
- An outfit without a photo is a board of equal tiles (`board/Board`), read in the body's order.
- Every list has its empty, loading (skeleton in the shape of what comes) and error state, each with the way on.
- A small phone (320 × 568) shows the main action without scrolling.

## Words
Russian «ты», sentence case, plain verbs, no labels above headings, no « · » between facts (a comma or a full stop), no
invented numbers. Every new `t()` string goes into both dictionaries (`node tests/i18n-coverage.cjs`).

## Motion
Transform and opacity only, native driver, `MOTION` durations. Motion answers a touch or shows a result arriving;
nothing moves for decoration. `useReducedMotion()` / `prefers-reduced-motion` leaves fades at most.

## iPhone pitfalls (web shots lie)
Never `adjustsFontSizeToFit` with more than one line (`fitLines`). `flexShrink: 1` on text in rows. Line height at least
the face's box (Geologica 1.25 em), else iOS cuts Й. Images get explicit sizes. Touch targets 44 pt. Expo Go only: no
native modules, no runtime blur, no reanimated.

## The site
Same tokens, both themes (system, with a switch). Each section has its own composition; no eyebrow labels, no numbered
decoration. Prices only from `site/src/data/pricing.ts`. AI pictures are labelled «Пример: … созданы ИИ». noindex until
SITE_INDEX=1. The legal text of /privacy and /terms is not edited here.

## Before committing
`npm run typecheck`, `npm test`; in `site/`: `npm run check`. Shots: `/root/ai-stylist-keep/qa-tools/export-worktree.sh`,
both themes, 390 and 320 wide; look at every picture.
