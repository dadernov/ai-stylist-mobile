---
name: stylist-design
description: TryLook's own design rules («Примерочная», React Native). Load before changing any screen, component, copy or style in src/ or App.tsx, alongside frontend-design.
---

# TryLook design — «Примерочная»

**TryLook is your private fitting room.** Not lists: a room with an arched mirror, an oxblood velvet curtain, a brass rail
of clothes on walnut hangers, a bench, light. **Every screen is one object of that room; no two share a layout.** Light
theme = the room by day (sun on limewash plaster), dark = the evening (lamps, deep shadow). Depth comes from photographs
and light, never from colour fields. Spec: docs/superpowers/specs/2026-11-10-trylook-room-design.md (binding, incl. «Decisions after the spike»).

## Objects (one per screen)
Гардероб = the rail (`WardrobeRail`) · Примерка = the photographed mirror (`ROOM_IMAGES.room*` + `ROOM_MIRROR`, user photo in the
arch, cover fit; garments on a tray) · Идеи = the bench (linen flat-lay, `useRoomScene({ material: 'linen' })`) · Образы =
prints taped to the wall · Профиль = the woven label in a collar, a quiet list below · Вход = the closed `Curtain`.

## Tokens (src/constants/theme.ts — never invent values)
- `ROOM`: plaster #EFE9DF, linen #E3DACB, travertine #CFC3B2, ivory #F3ECE0, espresso #1E1915 (ink), espressoSoft #6F655B;
  evening wall #15110F, raised #211B18, lampPlaster #3A2F29, ivorySoft #A99C8D; velvet #5A1622 (fold #3A0D16, high #7C2632),
  brass #B08A4F (rail, hooks, dots, focus rings; never text on light). `lightColors`/`darkColors` keep every old key;
  `useRoomColors()` → `{ evening, ink, soft, faint, ground, raised, line, edge, brass, velvet, primaryFill, primaryInk, dim }`.
- Type: `serif('regular'|'lightItalic'|'medium')` Playfair Display (titles, names; no ₽ glyph: prices in `font()`);
  `font('regular'|'medium'|'semibold')` Golos Text; `hand()` = Playfair italic (pencil caption). Titles 34/40 (30/36 <360),
  item names 27/32, sheet titles 24/29, body 15/22, buttons 16 medium. Sentence case.
- Shapes: squared. Buttons and prints radius 2–3, sheets 14 at the top. `RADII.pill` is 3 too. `PAPERS` are neutral prints.

## Components (src/components/room, `import … from '../room'`)
- `RoomBackdrop { children, material?: 'plaster'|'linen', floor?: number|null, still? }` — the wall in the current light,
  day window light drifting, evening lamp + vignette, 700 ms cross-fade on theme switch, still under reduced motion. The App
  draws one behind every screen; a screen asks it with `useRoomScene({ material, floor })`.
- `RoomButton { label, onPress, variant: 'primary'|'secondary'|'link', icon?, size: 'md'|'sm', busy?, disabled?, light?, danger?, compact? }`
  primary = velvet/ivory text by day, ivory/espresso by evening. `RoomIconButton { icon, label, onPress, primary?, size? }`.
- `RoomTitle { title, right?, subtitle?, color? }`; `RoomEmpty { title, hint?, actionLabel?, onAction?, object: 'hanger'|'icon'|'none', icon? }`;
  `RoomToast { message, tone, progress }`; `RoomSheet` (= StudioSheet: plaster panel, brass handle, Playfair title; props
  `visible, onClose, title?, subtitle?, height?, scroll?, dismissOnBackdrop?`).
- `Rail { width, height? }` brass rod + wall shadow. `Hanger { width, garmentHeight, uri?, aspect?, mount: 'hanger'|'hook',
  empty: 'bare'|'add', dim?, shadow? }` — cut-out on the hanger, a photo as a print card clipped on, bags/shoes on an S-hook.
- `Arch { width, height, edge?, glass?, children }` (clips to the arch, brass edge). `Curtain { open, children?, duration?,
  gather?, fadeWhenOpen?, onSettled?, progress? }` (two velvet panels, transform/opacity only).
- `ROOM_IMAGES` (each `{ source, width, height }`), `ROOM_MIRROR.day|evening` (glass box as shares), `HANGER_GEOMETRY`,
  `coverRect(image, w, h)` (draw with resizeMode "stretch"; "cover" is banned by tests/generation-reveal).
- Legacy shims still compile: `PillButton`, `Pill`, `Glass`, `ChoicePill`, `Chip`, `ScreenHeader`, `EmptyState`,
  `StudioBackdrop`, `PaperBackdrop`/`PaperSurface`/`useGround` (neutral), `useStudioPaper` (no-op). New code uses room/.

## Banned
Coloured fields or papers; gradient washes (only the floor fade and shades behind text over photos); a grain tile; pills
and capsules; glass on content; tracked caps / eyebrow labels; middle-dot meta strings; sparkles/✨ (Идеи's tab is a
sunrise); emoji; arrows in labels; kitsch skeuomorphism (stitches, cartoon wood); text over a busy photo without a shade;
grey shadows (shadows are warm); brass text on a light ground.

## Copy
Russian «ты», plain verbs: the button says what happens («Примерить», «С чем носить», «Добавить вещь»). Errors say what
happened and how to fix it. No exclamation marks, no «умный», «магия», «AI-стилист». Every new t() string gets RU, EN and
ZH (`src/constants/translations*.ts`); `node tests/i18n-coverage.cjs` must pass.

## Motion
One room-scale motion per screen plus answers to touch: light drift (26 s), lamp breath (9 s), theme cross-fade 700 ms,
rail spring + sway on settle, curtain 1.1 s, press 0.97 + selection haptic. Native driver for transform and opacity only.
`useReducedMotion()`: no drift, sway, swing or curtain travel; touches still answer.

## iPhone pitfalls (the web shots lie)
- Never `adjustsFontSizeToFit` with more than one line: use `fitLines(text, lines)` from studio.ts.
- No `flex: 1`/`flexGrow` children inside ScrollView content unless the parent has a fixed height.
- Give every image an explicit width and height (`ROOM_IMAGES` has the sizes; absolute fill counts).
- Perspective first in the transform array: `[{ perspective }, { translateX }, …, { rotateY }]`; pivot about a hook with
  `translateY(-h/2) … translateY(h/2)`. Rotated siblings each sit in a flat clipping view (see FLAT_PLANE in WardrobeRail).
- Safe-area insets top (Dynamic Island) and bottom; no `overflow: visible` shadows on Android; shadow needs a fill on iOS.
- Read every layout as Yoga would lay it out before trusting a render.

## Check before committing
1. `flock /root/.heavy.lock nice -n 10 npx tsc --noEmit` and `… npm test`.
2. `/root/ai-stylist-keep/qa-tools/export-worktree.sh <worktree> <scratch>/web` (a plain export bundles main).
3. `cd /root/ai-stylist-keep/qa-tools && flock /root/.heavy.lock node app-shots.cjs <scratch>/web <scratch>/shots <prefix>`
   (THEMES, W=320). Read every PNG, both lights, 320 pt, RU/EN/ZH. Delete the export after. Generation files: tokens only.
