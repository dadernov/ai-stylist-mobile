# TryLook redesign: «Обложка» (app + site)

Date: 2026-11-09. Author: Claude (design lead), for the builders of this redesign.

## Intent

The owner, verbatim: «нужно сделать просто НЕВЪЕБЕННЫЙ дизайн. и приложения, и сайта… добавь цветов, добавь красоты,
эффектов… все сейчас выглядит немного скучно… сайт сейчас выглядит скучно, по деревенски… чтобы хотелось ходить по
этому сайту, чтобы хотелось ходить по приложению… переделай все кроме тех части — генерацию не трогай… не иишно и
невероятно красиво». He went to sleep and expects to be surprised in the morning.

What he liked: the NYFW Style prototype (`/root/nyfw-style`, luxury editorial: big fashion photos, a Didone, lots of air).
What he dislikes now: the monochrome «Студия» look (white/grey, Manrope, glass pills). It is tidy but has no character.

Success: he opens the site and the app in the morning and both feel like a fashion brand people want to explore. Every
screen has colour, one clear visual idea and motion that rewards touching things. Nothing reads as a generated
template.

## Goals

- One design language, «Обложка», shared by the site (Astro, `site/`) and the app (Expo, `src/`, `App.tsx`).
- Colour everywhere it means something: every garment and every look gets its own coloured paper backdrop.
- A memorable hero on the site: a fashion-magazine cover where the same woman changes outfits and the paper behind her
  changes colour with each look.
- Real effects with restraint: one orchestrated moment per page or screen, plus motion that answers touches.
- Ship: site deployed to the test address, app merged to `main` (Metro serves `main` to the owner's Expo link).

## Non-goals

- No change to try-on generation: nothing in `ai-server/`, and no change to how jobs start, run, charge, poll or
  reveal (`GenerationDock`, `GenerationStage` logic, `TryOnJobsContext`, `tryOnStatus`, `services/*`,
  `DotMatrix`/`DevelopingImage`/`dotField`/`generationReveal`/`generationProgress` behaviour). Their colours and fonts
  may follow the new tokens through the theme; their logic and timing stay.
- No new native modules: the app runs in Expo Go SDK 58. Only JS packages and the modules already installed
  (expo-blur, expo-linear-gradient, expo-haptics, react-native-svg, @shopify/react-native-skia, view-shot…).
  No reanimated (not installed; adding it needs a Babel plugin and risks the Metro bundle).
- No payments, no new backend, no analytics.
- No rewrite of flows that work. Structure may change where it makes the design better, but every current feature
  keeps working and every current test either passes or is updated for an intended change.

## Anti-goals (failure even if it works)

- The AI-default look: cream background with a serif and a terracotta accent; near-black with one acid accent; glass
  and gradient washes everywhere; identical rounded cards with the same grey shadow; ALL-CAPS eyebrows above headings;
  meta strings joined with middle dots; sparkles/✨; arrows in button text; emoji.
- Kids'-app colour: many saturated colours fighting on one screen. Colour is used as large calm fields, one per
  subject.
- Anything that slows the app on an iPhone: no blur on many small surfaces, no per-frame JS animations of layout.
- Breaking the owner's Expo link (`exps://58019781e7eae9e76485bd0dc07c799f.62.60.238.183.nip.io`), the test site, or
  the try-on.

## Constraints

- Language: Russian UI (the app also has EN/ZH dictionaries: every new string needs all three). «ты» form.
- Photos: only AI-generated or our own images; no real people's photos, no stock models. Garment and model images for
  the site and the app's own screens come from `/root/ai-stylist-keep/redesign-assets/` (Task «Assets»).
- The box has 1 CPU and 1.9 GB RAM shared with the production try-on server and the Metro dev server. Heavy commands
  (tsc, expo export, astro build, Chromium, Python image work) run one at a time through
  `flock /root/.heavy.lock <command>`, with `nice -n 10`.
- Disk: ~3 GB free. Never `npm ci` in a worktree; symlink `node_modules` from the main checkout. Delete build output
  you do not need.
- Fonts must have Cyrillic and be self-hosted: `@fontsource/*` (site), `@expo-google-fonts/*` (app).

## Approaches considered

1. **Colour studio + magazine cover («Обложка») — chosen.** Fashion photography's own vernacular: garments and people
   shot on seamless coloured paper rolls; every look is a magazine cover. Brings colour (the owner's ask) without
   gradients, keeps the luxury-editorial feel he liked in NYFW, and the colour comes from the user's own wardrobe, so
   the app looks different for every person.
2. Luxury editorial in ivory/black/champagne like NYFW. Rejected: still nearly monochrome (he asked for colour), and
   ivory + Didone is the most common generated look.
3. Y2K chrome/holographic gradients and glass. Rejected: reads as generated and cheap; heavy on the phone.

A spike (`scratchpad/spike/board.html`) confirmed approach 1: the cover with the masthead behind the model's head and
garments on paper tiles looked like a real magazine. It also showed what assets need: clean cut-outs (no white halos)
and lining numerals for prices.

## The language: «Обложка»

TryLook is a fashion magazine about you. Every garment is photographed alone on its own sheet of coloured studio
paper; every look you try on is a cover. The memorable thing is **colour that comes from your clothes**: the paper
behind a garment is chosen to flatter it, and screens take the colour of what is in focus.

### Papers (the palette)

| Name | Hex | Text on it |
|---|---|---|
| Пион (peony) | `#F2A7C3` | `#000000` (masthead may use `#7A0F2B`) |
| Масло (butter) | `#F4E1A1` | `#000000` |
| Сирень (lilac) | `#C9B8EC` | `#000000` |
| Фисташка (pistachio) | `#C3D69E` | `#000000` |
| Небо (sky) | `#A9CDEB` | `#000000` |
| Мандарин (mandarin) | `#F27A3A` | `#000000` |
| Кобальт (cobalt) | `#2340C8` | `#FFFFFF` |
| Вишня (cherry) | `#8E1630` | `#FFFFFF` |
| Шоколад (chocolate) | `#4B2A1E` | `#FFFFFF` |

Neutrals: ink `#000000` (true black, never a tinted near-black), white `#FFFFFF`, grey stage `#F2F2F2` for photos that
need a quiet ground, secondary text on white `#5C5C5C`, hairline on white `rgba(0,0,0,0.10)`. Danger `#C62828`.
Dark theme: base `#000000`, raised surfaces `#161616`, hairline `rgba(255,255,255,0.12)`, text `#FFFFFF`, secondary
`#A3A3A3`. Papers keep their hex in both themes.

**Choosing a paper for a garment** (one shared function, `paperFor(item)` in the app, a fixed mapping on the site):
read the garment's colour family from `item.profile.hex` (HSL) or its colour name, pick the list for that family,
then pick one by a stable hash of `item.id`:

- black, graphite, dark grey → butter, peony, lilac, sky, pistachio
- white, milk, cream, beige, sand → cobalt, cherry, chocolate, sky
- blue, denim, navy, light blue → mandarin, butter, peony
- green, olive, khaki, mint → peony, lilac, butter
- red, burgundy → sky, pistachio, butter
- pink, powder → pistachio, cobalt, sky
- yellow, mustard → cobalt, lilac, chocolate
- orange, caramel, brown → sky, cobalt, lilac
- purple, lavender → butter, pistachio
- turquoise → mandarin, peony
- silver, grey → cherry, cobalt, peony
- unknown → any paper by hash

A look takes the paper of its first top or one-piece garment.

**Paper surface:** the flat colour, a soft sweep (white 18 % at the top fading to clear by 55 %, then a 10 % black
shade at the floor), and a fine grain (a tiling noise PNG, multiply, 8–14 % opacity). Garments stand on it with a soft
contact shadow below them, never a frame.

**Restraint:** one paper fills a screen or a section at a time. Several papers side by side only where they represent
several garments or looks (the wardrobe grid, the looks grid, the price tags). Chrome (bars, sheets, lists) is white
or ink.

### Type

- **Display: Noto Serif Display** (300 Light, 300 Light Italic, 400 Regular, 500 Medium; Cyrillic). Screen titles,
  garment and look names, big numbers, prices (always lining figures). Light weights at large sizes, tight tracking.
- **Text and UI: Jost** (400, 500, 600; Cyrillic). The Didone + Futura pairing is the classic fashion-magazine pair.
  Sentence case. Buttons 16/20 medium, body 15/22, secondary 13/18, small 12/16.
- **Wordmark: «TryLook» as an SVG** drawn from Playfair (opsz 1200, wdth 87.5, wght 500). It is the masthead on covers
  and the logo in headers. One file, used by both the site and the app (react-native-svg).
- **Stylist's hand: Bad Script**, only for a short handwritten remark (≤ 4 words), at most one per screen, never on a
  control. Example: «тебе идёт» on the site's cover.

App scale: screen title 40/44 Light (-0.5 tracking); item/look title 28/32 Light; section title 22/26 Regular; prices
and big numbers Noto Serif Display 400. Site scale: masthead fills the width; h1 clamp(44px, 7vw, 104px) Light;
h2 clamp(36px, 5vw, 72px) Light; body 17–18/1.5 Jost; max line length 70 characters.

### Shapes, depth, texture

- Buttons and chips: pills (999). Primary: ink pill, white text (on cobalt/cherry/chocolate paper: white pill, ink
  text). Secondary: outline pill 1.5 px in the text colour, transparent fill. Over photos only: glass pill (blur).
- Paper tiles and covers: radius 6 (a print, not a card). Sheets: top radius 28. Photos of people: radius 6 or
  full-bleed.
- Shadows: under floating garments (contact shadow, tinted by the paper: darker paper colour, not grey), under the
  floating tab bar, under lifted tiles. Nowhere else.
- No gradient washes except the paper sweep. No glassmorphism on content cards.

### Motion

One orchestrated moment per screen or page, plus motion that answers a touch:

- Colour change: when the subject changes, the new paper wipes in (site: clip-path sweep 700 ms; app: cross-fade of
  two layers 600 ms, native driver opacity).
- Press: scale 0.97 + selection haptic on chips, tabs, tiles; success haptic when a look is saved or a try-on starts
  (expo-haptics; skip on web).
- Tab bar: the active pill slides between tabs (250 ms spring).
- Like: the heart pops 1 → 1.25 → 1 with a few paper-coloured dots.
- Lift: a tile or garment under the finger/pointer rises 4–6 px and its shadow grows.
- Reduced motion: no auto-cycling, no wipes (instant colour), no idle float; touches still respond with opacity.

### Copy

Same rules as before: plain verbs, active voice, the button says what happens («Примерить», «В гардероб»,
«Сохранить обложку»). Errors say what happened and how to fix it. No exclamation marks except the stylist's hand.
No «умный», «магия», «AI-стилист» as decoration. Ideas tab icon: not sparkles.

## Site («Обложка» for the web)

Base: Astro 5 static in `site/`, same pages and routes, same legal text, same prices (`site/src/data/pricing.ts`),
same noindex/robots behaviour. Replace tokens, fonts (drop Manrope/Onest/Tenor), components and sections.

**Page background follows the paper.** Each landing section declares `data-paper`; as a section crosses the middle
of the viewport the page background transitions to its paper (600 ms). Reading sections (privacy, FAQ, legal pages)
are white.

1. **Header:** wordmark SVG left, links (Как это работает, Тарифы, Вопросы), ink pill «Оплатить подписку» (leads to
   `/pricing`). Transparent over the cover, white once scrolled. Mobile: wordmark + menu button opening a full-screen
   paper sheet with big serif links.
2. **Cover (hero).** Full-viewport paper. The masthead (wordmark SVG, full width) sits *behind* the model's head; the
   model (cut-out PNG) stands in front, full length, with a contact shadow. Cover lines left and right in Noto Serif
   Display Light Italic: «Примерь платье до того, как купить», «Та же ты. Новый образ», with one Jost line each.
   CTA row: «Оплатить подписку» (ink pill), «Скачать» (outline). A row of round look chips (garment cut-outs on white
   circles) switches looks. **The orchestrated moment:** every ~3.5 s (paused on hover, focus, hidden tab and reduced
   motion) the cover re-dresses: the next paper wipes in from the right, the model cross-fades to the same pose in
   the next outfit, the masthead takes the paper's text colour. One handwritten «тебе идёт» near the model. Label
   «пример» stays (honesty). Looks: base (white tee + jeans, lilac), emerald dress + bag + heels (peony), red dress
   (sky), butter blazer outfit (cobalt), cobalt blouse + white skirt (butter): the exact set comes from the assets
   task. Mobile: masthead across the top, model below overlapping it, cover lines in a paper panel under the photo,
   chips under it; no text over the legs.
3. **Как это работает** (a real sequence, so Didone numerals 1–3 are right): three magazine-spread rows alternating
   left/right: your photo on a lilac sheet; garments fanned on a butter sheet; the result on a peony sheet with
   «≈ 30 секунд». Large serif numerals.
4. **Та же ты. Новый образ** (before/after): the slider stays (same pose, only clothes change), styled as a fitting
   curtain: the handle is a thin ink line with a round paper-coloured knob; labels «До»/«После»; keyboard accessible.
5. **Гардероб как витрина:** a grid (no horizontal scroll) of paper tiles, one garment each, each on its own paper
   (dress, bag, heels, leather jacket, silk shirt, jeans + the new colourful pieces); garment name in serif, kind in
   Jost. Hover/focus lifts the garment. Feminine pieces first.
6. **Что надеть сегодня:** an editorial weather card: big «+12°» in serif, the day's outfit as a small collage of
   cut-outs on one paper, one line why. Honest copy about location permission stays.
7. **Твои фото — твои:** white, calm, ink type; content unchanged.
8. **Тарифы:** three garment **price tags** (hang tags): paper colours (sky, peony, cherry), a punched hole with a
   thin string, slight rotation; they swing a few degrees on hover/focus. Lining numerals. Monthly/annual toggle on
   `/pricing`; preview on the landing links there. The App Store note stays.
9. **Вопросы:** serif questions, Jost answers, plus/minus that rotates.
10. **Final cover:** «TryLook для iPhone» with the wordmark spanning the width; App Store button «Скоро в App Store».
11. **Footer:** giant wordmark across the width, links, © 2026 TryLook.

Other pages (`/pricing`, `/privacy`, `/terms`, `/support`, `404`) use the same header/footer, white reading layout
with serif headings; `/pricing` has the price tags full size; `404` is a small cover («Такой страницы нет»).

Quality floor: no horizontal scroll from 360 px; LCP image preloaded; JS ≤ 60 KB gz on the landing; images AVIF/WebP
via `<Picture>`; contrast AA for text on every paper; visible focus; `prefers-reduced-motion` respected.

## App («Обложка» on the phone)

Keep the navigation (Гардероб, Примерка, Идеи, Образы, Профиль) and every flow. Redesign the look:

- **Foundation:** new tokens in `src/constants/theme.ts` and `src/components/studio/studio.ts` (papers, ink, fonts,
  `paperFor`, `onPaper`), fonts loaded in `App.tsx` (Noto Serif Display, Jost, Bad Script; drop Onest/Tenor/Manrope
  once unused), `PaperBackdrop` replacing `StudioBackdrop` (paper + sweep + grain PNG + cross-fade), a `Wordmark` SVG
  component, button/pill/chip components, `ScreenHeader`, sheets, dialogs, toasts, empty states, and the **tab bar**:
  a floating ink capsule; icons white; the active tab is a white pill with ink icon and label that slides.
- **Гардероб:** the screen *is* the paper of the garment in focus (full-bleed, cross-fade on switch). Garment floats
  with a paper-tinted contact shadow; its name in serif 28–34 Light; kind and season in Jost. The rail: each thumbnail
  on its own little paper square. «Все вещи» sheet: a grid of paper tiles (the colourful rack). Card sheet: big paper
  header with the garment, actions «Изменить / Новое фото / Удалить».
- **Примерка:** the user's photo printed on a paper mat (passe-partout) in the paper of the selected top; the picker
  grid as paper tiles with an ink check when chosen; «Примерить» ink pill.
- **Идеи:** the look of the day as a **cover**: date and weather big in serif («9 ноября · +12°» written as two facts
  side by side, not a dot string), the outfit as a cut-out collage on the look's paper, one serif line, the row
  «Примерить / ♡ / ✕». Occasion chips below.
- **Образы:** «Избранное | Все примерки» segment; looks as a grid of covers (each look on its paper, the try-on photo
  or the collage, the look name in serif). Empty state as a small cover with one button.
- **Результат примерки:** the result as a cover; «Сохранить обложку» renders the share poster as a magazine cover
  (wordmark masthead over the top of the photo, date, the pieces) using the existing view-shot path in
  `SharePoster.tsx`.
- **Профиль:** white page; a paper header (lilac) with the user's photo as a small cover and name in serif; settings
  rows in Jost with hairlines; theme switch stays.
- **Вход и первый запуск:** the auth screen is a cover: paper, wordmark masthead, the model cut-out (bundled asset)
  re-dressing between 2–3 looks like the site (paused under reduced motion), the form on a white sheet below.
  FirstLook steps follow the same style.

Everything else (dialogs, pickers, cropper chrome, help) adopts the tokens.

## Assets (built first)

In `/root/ai-stylist-keep/redesign-assets/` (and copied into `site/src/assets/` and `assets/` as each task needs):

- Clean cut-outs (alpha, no halos) of the existing AI model photos (before, emerald-dress after) and garments
  (dress, bag, heels, leather jacket, silk shirt, jeans).
- New AI garments in colour: cherry-red satin midi dress, butter-yellow blazer, cobalt silk blouse, white pleated midi
  skirt, gold strappy sandals, pink mini bag (ghost-mannequin product shots on white).
- New looks of the same model in the same pose (try-on edits of the base photo with the pose-keeping prompt):
  red dress + gold sandals; butter blazer + white tee + jeans; cobalt blouse + white pleated skirt + gold sandals.
  Each with a clean cut-out, same framing as the base.
- Wordmark SVG (Playfair opsz 1200, wdth 87.5, wght 500, «TryLook», outlined paths).
- Grain tile PNG (256×256, neutral noise with alpha) for the app and the site.
- Spend cap on fal: $2.00 total, logged per call. Only AI-generated images go to fal.

## Verification

- Site: `npm run build` and `npm run check` pass; screenshots at 390×844 and 1440×900 of every page and of the cover
  in each look; no horizontal scroll at 360; Lighthouse-minded.
- App: `npm run typecheck` and `npm test` pass; screens shot on web (expo export -p web + Playwright with the seeded
  wardrobe used by `scratchpad/pw/shots.js`) at 390×844, light and dark; no layout overflow in RU/EN/ZH at 320 px;
  no red screens; the try-on still starts and reveals.
- Every task gets an independent review (spec + code + screenshots) before merge.

## Left to the builders

Exact layouts, spacing, micro-copy within the rules, animation curves within the stated durations, which icons
(lucide) stand for what, and how components are split.
