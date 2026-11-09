# TryLook «Обложка» redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the TryLook site and app one colourful fashion-magazine design language («Обложка») and ship both.

**Architecture:** Shared design decisions (papers, fonts, wordmark, grain, imagery) are produced once (Task 1 assets, Task 2 app tokens, Task 3 site tokens) and every screen/section task builds on them. Work lands on the integration branch `redesign`; the controller merges reviewed task branches into it, then into `main` (served by Metro to the owner's Expo link) and deploys the site build.

**Tech Stack:** Expo SDK 58 / React Native 0.88 (Expo Go only: expo-linear-gradient, expo-blur, expo-haptics, react-native-svg, Skia already installed; no reanimated), Astro 5 static site, Python 3 (PIL/cv2/numpy in `/opt/wardrobe/ai-server/.venv`), fal.ai for AI images, Playwright headless shell for screenshots.

**Spec:** `docs/superpowers/specs/2026-11-09-trylook-redesign-design.md` (read it fully before your task).

## Global Constraints

- Do not touch `ai-server/`, `services/*`, `TryOnJobsContext.tsx`, `tryOnStatus.ts`, `GenerationDock.tsx`, `GenerationStage.tsx`, `studio/GenerationView.tsx`, `studio/DotMatrix.tsx`, `studio/DevelopingImage.tsx`, `studio/dotField.ts`, `studio/generationReveal.ts`, `studio/generationProgress.ts` (they pick up new colours and fonts only through the theme and `font()`).
- Expo Go SDK 58 only: no new native modules; new JS packages only if pure JS (fonts: `@expo-google-fonts/noto-serif-display`, `@expo-google-fonts/jost`, `@expo-google-fonts/bad-script`).
- Papers (hex, text on it): Пион `#F2A7C3`/ink, Масло `#F4E1A1`/ink, Сирень `#C9B8EC`/ink, Фисташка `#C3D69E`/ink, Небо `#A9CDEB`/ink, Мандарин `#F27A3A`/ink, Кобальт `#2340C8`/white, Вишня `#8E1630`/white, Шоколад `#4B2A1E`/white. Ink `#000000`, white `#FFFFFF`, stage `#F2F2F2`, secondary on white `#5C5C5C`; dark base `#000000`, raised `#161616`, dark secondary `#A3A3A3`.
- Fonts: Noto Serif Display 300/300 italic/400/500 (display, prices with lining figures), Jost 400/500/600 (UI), Bad Script (≤1 short handwritten remark per screen, never on a control), wordmark = SVG from Task 1.
- Shapes: pills for buttons and chips; paper tiles and covers radius 6; sheets top radius 28; shadows only under floating garments, the tab bar and lifted tiles.
- Banned: ALL-CAPS eyebrow labels, middle-dot meta strings, sparkles/✨, emoji, arrows in button text, gradient washes other than the paper sweep, glass on content cards, tinted near-black (#0B0B0B/#111/#121417) as black.
- Copy: Russian «ты», plain verbs, sentence case; every new app string has RU/EN/ZH entries (Task 2 owns the dictionaries; screen tasks list their new keys in the report and Task 9 adds EN/ZH).
- Photos: only AI-generated or our own images. Never send a real person's photo to fal. fal spend cap for the whole plan: $2.00, logged to `/root/ai-stylist-keep/redesign-assets/spend.jsonl`; never print FAL_KEY.
- Machine: 1 CPU, 1.9 GB RAM, shared with production. Wrap every heavy command (tsc, `npm test`, `expo export`, `astro build`, Chromium, Python image work) as `flock /root/.heavy.lock nice -n 10 <cmd>`. Node: `export PATH=/opt/node22/bin:$PATH`.
- Worktrees: symlink `node_modules` from `/root/ai-stylist-mobile/node_modules` (app) and `/root/ai-stylist-mobile/.claude/worktrees/site/site/node_modules` (site) — never `npm ci`. Only the font packages named in Tasks 2 and 3 may be added: install them into the shared `node_modules` with `npm install --no-save --no-audit --no-fund <pkgs>` run in the directory that owns that `node_modules` (app: `/root/ai-stylist-mobile`; site: `/root/ai-stylist-mobile/.claude/worktrees/site/site`), then record them in your branch with `npm install --package-lock-only --no-audit --no-fund <pkgs>` inside your worktree. Any other package: ask in your report first.
- Never rotate or touch the Expo link/QR, nginx, certbot, systemd or `/opt`. Never deploy; the controller deploys.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- Long strings at 320 px (RU/EN/ZH): big serif titles and pills must wrap or shrink, never clip or overflow. Shot at W=320 for every changed screen.
- Text on papers in the dark theme: text over a paper uses the paper's own ink (`onPaper`), not the theme text colour (white on butter is unreadable).
- Garments that are not cut-outs (JPEG with a ground) and items with unknown colours: shown as a print with a thin white border on their paper, paper picked by hash; never a crash or a grey void.
- Reduced motion: the site cover and the app auth cover do not auto-cycle; colour wipes become instant; touches still answer.
- Weight: the landing ships ≤ 60 KB gz JS and lazy images below the fold; the app uses no blur per tile and one grain overlay per paper surface (an `Image` with `resizeMode="repeat"`).

---

### Task 1: Assets (imagery, wordmark, grain)

**Files:**
- Create: `/root/ai-stylist-keep/redesign-assets/` (outside git): `wordmark.svg`, `wordmark.json`, `grain-256.png`, `garments/*.png`, `looks/*.png`, `looks/*-full.jpg`, `looks/manifest.json`, `CREDITS.md`, `spend.jsonl`, `tools/*.py`, `contact-sheet-*.jpg`.

**Interfaces:**
- Consumes: AI images in `/root/ai-stylist-keep/site-gen/` (`before-1.png` model in white tee + jeans, `z-after-final-look.jpg`/site `look-after.jpg` emerald look, garments `dress-1 bag-1 heels-1 jacket-1 jeans-1 shirt-1 .png`, prompts `prompt-*.txt`, `after1-prompt.txt` = the production pose-keeping try-on prompt), `/root/ai-stylist-mobile/site/src/assets/images/look-before.jpg` and `look-after.jpg` (aligned pair, 1536×2048), the parsing model via `footwear_guard.parse()` (`AI_PARSING_MODEL=/opt/wardrobe/ai-server/models/parsing/clothes.onnx`).
- Produces (exact names the other tasks code against):
  - `wordmark.svg`: «TryLook» outlined from Playfair (opsz 1200, wdth 87.5, wght 500), tight viewBox, `fill="currentColor"`, no `<text>`. `wordmark.json`: `{ "viewBox": "0 0 W H", "paths": ["d…"] }`.
  - `grain-256.png`: 256×256 RGBA, neutral grey noise, alpha so that multiply at 100 % darkens ≈ 10 %; tiles seamlessly.
  - `garments/`: `dress-emerald.png bag-black.png heels-black.png jacket-leather.png shirt-silk.png jeans-blue.png dress-red.png blazer-butter.png blouse-cobalt.png skirt-white.png sandals-gold.png bag-pink.png` — clean alpha cut-outs (no white halo, no leftover contact shadow, holes in handles/straps transparent), trimmed, longest side 1400 px.
  - `looks/`: `base emerald red blazer cobalt` × (`<id>.png` person cut-out RGBA, `<id>-full.jpg` the photo with its studio ground). All five share one canvas size and framing (the base photo's), the person in the same pose and position.
  - `looks/manifest.json`: `[{ "id": "base", "paper": "lilac", "pieces": ["…"], "alt": "…" }, …]` with papers: base lilac, emerald peony, red sky, blazer cobalt, cobalt butter (Task 3 may swap papers if a pair looks wrong; record it).

- [ ] **Step 1: Wordmark and grain.** Install fontTools in a throwaway venv under the scratchpad (`python3 -m venv`, `pip install fonttools brotli`), download Playfair variable TTF from `https://github.com/google/fonts/raw/main/ofl/playfair/Playfair%5Bopsz%2Cwdth%2Cwght%5D.ttf`, instance it (`fontTools.varLib.instancer`) at opsz 1200, wdth 87.5, wght 500, draw «TryLook» glyph paths with kerning into `wordmark.svg`/`wordmark.json`. Make `grain-256.png` with numpy (seamless: generate on a torus by wrapping a Gaussian-blurred noise). Render both to a PNG check image and look at it.
- [ ] **Step 2: Clean cut-outs of the existing images.** Prefer fal `fal-ai/birefnet` (or the current BiRefNet endpoint; check its price on its fal page first and log each call) for the 6 garments and the two aligned looks; fall back to the local method in `scratchpad/spike/cut.py` (parsing mask + background-distance matting) if BiRefNet fails. Remove leftover contact shadows under garments (alpha only where the garment is). Verify on a contact sheet over peony, cobalt and black: no halos, transparent handle holes.
- [ ] **Step 3: SendMessage to `main`:** «assets batch 1 ready» with the file list (the site and app tasks swap in the real files).
- [ ] **Step 4: New garments.** Generate the 6 new garments with the same model and prompt style as `prompt-dress.txt` (ghost-mannequin product shot on pure white, front view, no text/logos), then cut them out as in Step 2. Look at each; regenerate at most once if malformed.
- [ ] **Step 5: New looks.** From the base photo (`look-before.jpg`), make `red` (red dress + gold sandals), `blazer` (butter blazer over a white tee + the same jeans + black heels), `cobalt` (cobalt blouse + white pleated skirt + gold sandals) with `fal-ai/bytedance/seedream/v5/lite/edit` and the production prompt text (adapt the slot sentences from `after1-prompt.txt`). Check pose/face/framing against the base: overlay at 50 % and reject drift (regenerate at most twice per look). Align each to the base canvas (same size; shift/scale so the faces coincide, as the existing aligned pair is). Cut out each person.
- [ ] **Step 6: Manifest, credits, contact sheets.** Write `manifest.json`, append to `CREDITS.md` (AI-generated, model/garments not real), produce `contact-sheet-garments.jpg` and `contact-sheet-looks.jpg` (each look on its paper). Total spend in the report.

### Task 2: App foundation (tokens, fonts, paper, wordmark, tab bar, shared components)

**Files:**
- Create: `src/components/studio/paper.ts`, `src/components/studio/PaperBackdrop.tsx`, `src/components/studio/Wordmark.tsx`, `src/components/studio/Grain.tsx`, `src/components/ui/PillButton.tsx`, `assets/redesign/grain.png`, `tests/paper.cjs`
- Modify: `src/constants/theme.ts`, `src/components/studio/studio.ts`, `src/components/studio/StudioBackdrop.tsx`, `src/components/studio/Glass.tsx`, `src/components/studio/StudioSheet.tsx`, `src/components/studio/SheetHandle.tsx`, `src/components/AppPressable.tsx`, `src/components/AppDialog.tsx`, `src/components/Chip.tsx`, `src/components/ui/*`, `App.tsx` (fonts, tab bar, toasts, chrome), `package.json` (+ fonts), `src/constants/translations*.ts` (only if a shared string changes), `.claude/skills/stylist-design/SKILL.md`, `package.json` `test` script (+ `node tests/paper.cjs`)

**Interfaces:**
- Produces:
  - `theme.ts`: `export type PaperName = 'peony'|'butter'|'lilac'|'pistachio'|'sky'|'mandarin'|'cobalt'|'cherry'|'chocolate'`; `export const PAPERS: Record<PaperName, { hex: string; ink: string; soft: string; shade: string }>` (`soft` = secondary text on it, `shade` = contact-shadow colour); `export const FONTS = { display: 'NotoSerifDisplay_300Light', displayItalic: 'NotoSerifDisplay_300Light_Italic', displayRegular: 'NotoSerifDisplay_400Regular', displayMedium: 'NotoSerifDisplay_500Medium', text: 'Jost_400Regular', textMedium: 'Jost_500Medium', textSemibold: 'Jost_600SemiBold', hand: 'BadScript_400Regular' }`; `lightColors`/`darkColors` keep every existing key (values follow the spec neutrals); `TYPE` gains `screenTitle`, `itemTitle`, `sectionTitle`, `price` styles.
  - `studio.ts`: `font(weight: 'regular'|'medium'|'semibold'|'bold')` now maps to Jost (bold → 600); new `serif(style: 'light'|'lightItalic'|'regular'|'medium'): TextStyle`; `INK = '#000000'`; `studioTint` kept for callers but returns the paper hex via `paperFor`.
  - `paper.ts` (no React Native imports): `colourFamily(name?: string, hex?: string): ColourFamily | null`; `paperFor(item?: { id: string; color?: string; profile?: { hex?: string } } | null): PaperName`; `paperForLook(items: Array<{ id: string; section?: string; color?: string; profile?: { hex?: string } }>): PaperName`; `onPaper(name: PaperName): { ink: string; soft: string; isDark: boolean }`.
  - `<PaperBackdrop paper={PaperName | null} style? children />`: full-bleed paper + sweep (expo-linear-gradient) + `<Grain/>`; cross-fades 600 ms (opacity, native driver) when `paper` changes; instant under reduced motion; `null` = white (dark: black). `StudioBackdrop` keeps its props and renders `PaperBackdrop` with `paperFor(focusItem)` so current callers keep working.
  - `<Wordmark width: number; color?: string />` from `wordmark.json` (react-native-svg).
  - `<Grain opacity?: number />`: absolute-fill repeating `assets/redesign/grain.png`.
  - `<PillButton label icon? variant: 'primary'|'secondary'|'glass' paper?: PaperName onPress disabled? busy? />`: primary = ink pill (white pill with ink text when `paper` is dark), secondary = 1.5 px outline in the text colour; press scale 0.97 + `Haptics.selectionAsync()` (not on web).
  - Tab bar (App.tsx): floating ink capsule (dark theme: white capsule); active tab = white (dark: ink) pill with icon + label that slides between tabs (250 ms spring, measured layouts); «Идеи» icon is not Sparkles (use `Sun` or `Lightbulb`).

- [ ] **Step 1: Write `tests/paper.cjs` (fails: module missing).** Assertions: `paperFor({ id: 'a', color: 'Черный' })` ∈ `['butter','peony','lilac','sky','pistachio']`; `paperFor({ id: 'a', color: 'Белый' })` ∈ `['cobalt','cherry','chocolate','sky']`; `paperFor({ id: 'x', color: 'Зеленый' })` ∈ `['peony','lilac','butter']`; `paperFor({ id: 'x', profile: { hex: '#1E3A8A' } })` ∈ blue list; same input → same output twice; unknown colour → a valid `PaperName`; `paperFor(null)` → a valid name; `onPaper('cobalt').isDark === true`, `onPaper('butter').ink === '#000000'`; `paperForLook` picks the paper of the top/one-piece item (`section` 'Верх' or 'Платья').
- [ ] **Step 2: Run it.** `flock /root/.heavy.lock node tests/paper.cjs` → FAIL (cannot find module).
- [ ] **Step 3: Implement `paper.ts` and the theme tokens** per Interfaces; add fonts (`npm install @expo-google-fonts/noto-serif-display @expo-google-fonts/jost @expo-google-fonts/bad-script --prefix /root/ai-stylist-mobile --no-audit --no-fund` in the main checkout so Metro has them, and the same entries in your branch's `package.json`/lockfile), load them in `App.tsx` `useFonts`.
- [ ] **Step 4: Run `tests/paper.cjs`** → PASS; add it to the `test` script.
- [ ] **Step 5: Build `PaperBackdrop`, `Grain`, `Wordmark`, `PillButton`, restyle `Glass`, sheets, dialog, chips, ui/*, tab bar, toasts** per the spec; rewrite `.claude/skills/stylist-design/SKILL.md` to the «Обложка» rules (tokens, the one memorable thing, patterns, banned list, copy, motion, the screenshot check with `/root/ai-stylist-keep/qa-tools/app-shots.cjs`).
- [ ] **Step 6: Verify.** `flock /root/.heavy.lock nice -n 10 npx tsc --noEmit` (no new errors vs `main`), `flock /root/.heavy.lock nice -n 10 npm test` → all pass; export web and shoot: `flock /root/.heavy.lock nice -n 10 npx expo export -p web --output-dir <scratch>/web && flock /root/.heavy.lock node /root/ai-stylist-keep/qa-tools/app-shots.cjs <scratch>/web <scratch>/shots t2` and `W=320 THEMES=light` once more. Look at every shot: fonts render (Cyrillic), tab bar per spec, papers behind the wardrobe stage, no red errors.
- [ ] **Step 7: Commit** on branch `redesign-t2-foundation`.

### Task 3: Site foundation and the cover

**Files:**
- Modify: `site/package.json` (fonts: `@fontsource-variable/noto-serif-display`, `@fontsource-variable/jost`, `@fontsource/bad-script`; drop Manrope/Onest/Tenor), `site/src/styles/tokens.css`, `site/src/styles/global.css`, `site/src/layouts/Base.astro`, `site/src/components/Header.astro`, `site/src/components/Footer.astro`, `site/src/components/landing/Hero.astro` (→ the cover), `site/src/pages/index.astro` (paper background system)
- Create: `site/src/components/Wordmark.astro`, `site/src/data/papers.ts`, `site/src/data/looks.ts`, `site/src/assets/cover/*` (from Task 1), `site/public/grain.png`

**Interfaces:**
- Consumes: Task 1 files (until «batch 1 ready», use `/tmp/claude-0/-root/6094b43c-07b7-4694-91b7-5951b3c5be38/scratchpad/spike/p-*.png` and `g-*.png` as placeholders; the final build must use Task 1 files).
- Produces: CSS custom properties `--paper-<name>`, `--on-<name>`, `--ink`, `--white`, `--font-display`, `--font-text`, `--font-hand`; `papers.ts` `export const PAPERS: Record<PaperName, { hex: string; ink: string }>`; section contract: `<section data-paper="peony">` sets the page background while it is in the middle of the viewport (script in `index.astro`, 600 ms transition, white default); `Wordmark.astro` props `{ class?: string; title?: string }` (inline SVG, `currentColor`); `looks.ts` `export const COVER_LOOKS: Array<{ id: string; paper: PaperName; person: ImageMetadata; chip: ImageMetadata; alt: string }>`.

- [ ] **Step 1: Tokens, fonts, Base, Header, Footer, Wordmark** per the spec (header transparent over the cover and white after 40 px of scroll; mobile menu = full-screen paper sheet with serif links; footer = giant wordmark + links).
- [ ] **Step 2: The cover.** Masthead behind the head, model cut-out in front with a paper-tinted contact shadow, cover lines, CTA row («Оплатить подписку» → `/pricing`, «Скачать» → `#download`), look chips (buttons with `aria-pressed`, keyboard), handwritten «тебе идёт», «пример» label. Auto re-dress every 3.5 s: next paper wipes in from the right (clip-path, 700 ms), person cross-fades, masthead colour follows `--on-*`; pause on hover, focus within, `document.hidden`, and `prefers-reduced-motion`. Preload the first look only; other looks `loading="lazy"` after first paint. Mobile layout per spec (no text over the legs).
- [ ] **Step 3: Paper background system** in `index.astro` (IntersectionObserver on `[data-paper]`, `rootMargin: '-45% 0px -45% 0px'`), remove the old reveal-on-every-section behaviour (one orchestrated moment: the cover).
- [ ] **Step 4: Verify.** `cd site && flock /root/.heavy.lock nice -n 10 npm run build && npm run check` pass; shoot 390×844 and 1440×900 (`/tmp/claude-0/-root/6094b43c-07b7-4694-91b7-5951b3c5be38/scratchpad/pw/site-now.cjs <out> <url>` against `npx astro preview --port 4330`), each cover look (click chips), and with reduced motion; no horizontal scroll at 360; check text contrast on every cover paper.
- [ ] **Step 5: Commit** on branch `redesign-t3-site-cover`.

### Task 4: Site sections and pages

**Files:**
- Modify: `site/src/components/landing/{How,BeforeAfter,Showcase,Ideas,Privacy,PricingPreview,Faq,Download}.astro`, `site/src/components/WardrobeImage.astro`, `site/src/components/PageHead.astro`, `site/src/pages/{pricing,privacy,terms,support,404}.astro`, `site/src/assets/images/index.ts` (+ new garment cut-outs from Task 1), `site/CREDITS.md`
- Create: `site/src/components/PriceTag.astro`, `site/src/components/PaperTile.astro`

**Interfaces:**
- Consumes: Task 3 tokens, `data-paper` contract, `Wordmark.astro`, `PAPERS`; Task 1 garments; `site/src/data/pricing.ts` (unchanged prices).
- Produces: `PaperTile.astro` `{ paper: PaperName; image: ImageMetadata; title: string; kind: string; }`; `PriceTag.astro` `{ plan: Plan; paper: PaperName; period: 'month'|'year'; tilt: number }`.

- [ ] **Step 1: Sections** per spec items 3–11 (How with Didone numerals 1–3 on lilac/butter/peony sheets; before/after slider as the fitting curtain, same aligned pair; showcase grid of 9–12 paper tiles, feminine pieces first, hover/focus lift; ideas weather card; privacy white; price tags with string and hover swing; FAQ with serif questions; final cover; footer).
- [ ] **Step 2: Pages** (`/pricing` full-size tags + monthly/annual toggle + payment note + App Store note; legal pages white reading layout with serif headings, text unchanged; support; 404 small cover).
- [ ] **Step 3: Verify** as Task 3 Step 4 for every page; keyboard pass through the slider, chips, toggle, FAQ.
- [ ] **Step 4: Commit** on branch `redesign-t4-site-sections` (based on Task 3).

### Task 5: App — Гардероб

**Files:**
- Modify: `src/screens/WardrobeScreen.tsx`, `src/components/studio/WardrobeStudio.tsx`, `src/components/studio/AddQueueStrip.tsx`, `src/components/studio/Garment.tsx`, `src/components/GarmentTile.tsx`, `src/components/GarmentLabel.tsx`, `src/components/studio/railMotion.ts`, `tests/wardrobe-rail.cjs`, `tests/add-queue.cjs`

**Interfaces:**
- Consumes: Task 2 `PaperBackdrop`, `paperFor`, `onPaper`, `serif`, `font`, `PillButton`, `Grain`, `PAPERS`.

- [ ] **Step 1:** The stage screen is the focused garment's paper (full bleed, cross-fade on switch); garment floats with `PAPERS[p].shade` contact shadow; name `serif('light')` 30/34; meta in Jost; text colours from `onPaper`. Rail thumbnails on their own small papers (radius 6), the focused one lifted with an ink ring. «Все вещи» sheet: grid of paper tiles (garment, name in serif 17, no card-in-card). Card sheet: paper header with the garment; actions «Изменить / Новое фото / Удалить» as pills. Empty wardrobe: a small cover (wordmark-free) with one button. Non-cut-out photos: a print with a 6 px white border on the paper.
- [ ] **Step 2: Verify** typecheck, `npm test`, export + `app-shots.cjs` (light, dark, W=320); seed one JPEG (non-cut-out) item by adding `item('9','Фото платья','Платье','Платья','model','Красный')` to a local copy of the harness seed if needed.
- [ ] **Step 3: Commit** on branch `redesign-t5-wardrobe` (based on `redesign` after Task 2).

### Task 6: App — Примерка, результат, обложка для сторис

**Files:**
- Modify: `src/components/FittingRoom.tsx`, `src/screens/FittingScreen.tsx`, `src/components/ResultKit.tsx`, `src/components/SharePoster.tsx`, `src/components/SaveLook.tsx`, `src/components/TryOnOptions.tsx` (look only), `src/components/ReadyBanner.tsx`, `src/components/PhotoSourcePicker.tsx`, `src/components/studio/resultLayout.ts`, `tests/result-layout.cjs`

**Interfaces:**
- Consumes: Task 2 tokens/components; `paperForLook`.

- [ ] **Step 1:** The user's photo printed on a paper mat (paper of the first selected top, else lilac); picker grid of paper tiles with an ink check when chosen; «Примерить» primary pill; recent try-ons as small covers. Result: shown as a cover; the share poster (`SharePoster.tsx`, view-shot path unchanged) becomes a 9:16 magazine cover: wordmark masthead over the top of the photo in white with a soft top shade for contrast, the date, the pieces in Jost; action label «Сохранить обложку». `RESULT_ACTION_LABELS` width rule in `tests/result-layout.cjs` still holds.
- [ ] **Step 2: Verify** as Task 5 Step 2 (+ the result kit via the harness's history card if present; otherwise a temporary local harness page — do not commit it).
- [ ] **Step 3: Commit** on branch `redesign-t6-fitting`.

### Task 7: App — Идеи и Образы

**Files:**
- Modify: `src/screens/RecommendationsScreen.tsx`, `src/components/DailyLookHero.tsx`, `src/components/LookVote.tsx`, `src/components/MorningLookSettings.tsx`, `src/screens/FavoritesScreen.tsx`, `src/components/GenerationHistory.tsx`, `src/components/LookEditor.tsx`, `src/components/MatchSummary.tsx`, `tests/daily-look.cjs`, `tests/favorites.cjs`

**Interfaces:**
- Consumes: Task 2 tokens/components; `paperForLook`.

- [ ] **Step 1:** Look of the day as a cover: date and temperature big in `serif('light')` as two facts side by side, the outfit as a cut-out collage on the look's paper (pieces overlap like a flat-lay, not a 2×2 grid), one serif line, the row Примерить / ♡ / ✕ (heart pop + success haptic on save). Weather pill and sheet restyled. Occasion chips as pills. Образы: segment «Избранное | Все примерки»; grid of covers (look paper, try-on photo or collage, serif name); empty state as a small cover with one button.
- [ ] **Step 2: Verify** as Task 5 Step 2.
- [ ] **Step 3: Commit** on branch `redesign-t7-ideas-looks`.

### Task 8: App — Профиль, вход, первый запуск

**Files:**
- Modify: `src/screens/ProfileScreen.tsx`, `src/screens/AuthScreen.tsx`, `src/components/onboarding/FirstLook.tsx`, `src/components/PhotoGuide.tsx`, `src/components/PhotoAdvice.tsx`, `src/components/PhotoCropper.tsx` (chrome only), `src/components/SettingsRows.tsx`, `src/components/StylePreferencesFields.tsx`, `src/components/ProductHelp.tsx`, `tests/first-look.cjs`
- Create: `assets/redesign/cover-*.png` (2–3 looks from Task 1, ≤ 700 px tall, ≤ 350 KB each)

**Interfaces:**
- Consumes: Task 2 tokens/components; Task 1 `looks/*.png`.

- [ ] **Step 1:** Auth = cover: paper, wordmark masthead, the model cut-out re-dressing between the bundled looks (3.5 s, cross-fade + paper cross-fade; static under reduced motion), the form on a white sheet below, language pill kept. Profile: white page, lilac paper header with the user's photo as a small cover and the name in serif, settings rows in Jost with hairlines, theme switch kept. FirstLook steps restyled to the same language.
- [ ] **Step 2: Verify** as Task 5 Step 2 (the harness's `9-auth` shot).
- [ ] **Step 3: Commit** on branch `redesign-t8-profile-auth`.

### Task 9: Integration, translations, final review, ship

- [ ] **Step 1:** Merge task branches into `redesign`; add EN/ZH for every new key the screen tasks listed; `npm run typecheck`, `npm test`, site build/check.
- [ ] **Step 2:** Final whole-branch review by a fresh reviewer (spec compliance, banned list, generation untouched: `git diff main -- <generation files>` is empty).
- [ ] **Step 3:** Full screenshot pass (app light/dark/320, site 390/1440) and fix wave.
- [ ] **Step 4:** Ship: merge `redesign` into `main` (Metro serves it), build the site with `SITE_URL=https://trylook.62.60.238.183.nip.io` and deploy `dist/` to `/var/www/trylook/` (controller), verify both live.
