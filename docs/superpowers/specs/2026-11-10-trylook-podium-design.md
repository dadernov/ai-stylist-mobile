# TryLook «Подиум»: the show (site + app)

Date: 2026-11-10. Replaces «Примерочная» (same day) and «Обложка» (2026-11-09); the owner rejected both.

## Why

- «Обложка»: «ты просто добавил цвета… не бери за макет то, что есть сейчас… чтобы в нём было видно идею… чтобы не было
  ничего дублирующегося».
- «Примерочная»: «Старомодно. Выглядит как ИИ-картинка. Не нравится, как выглядят вещи на вешалках, плохой концепт. Я бы
  попросил сделать что-то похожее на подиум/студию». Direction chosen: «кино-глянец».
- The «Подиум» spike (`/root/ai-stylist-keep/podium-assets/spike/`: `contact-sheet.jpg`, `shots/*.png`, `mock/*.html`):
  «концепт неплохой. делай как видишь, мне нравится». The spike is the visual target.

## The idea

**TryLook is your own show.** Your clothes are the collection, you are the model, every try-on is an exit onto the runway.
The world is a fashion show at night and a photo studio by day: empty space, one hard light, a floor that reflects, the
flash of a camera, show notes and exit numbers. No furniture, hangers, curtains, brass, arches, paper or fabric textures,
no generated rooms, no old-fashioned serif.

### Light and colour

- Dark theme = **the show**: black `#08080A`, graphite `#141416`, raised `#1C1C1F`, hairline `#2A2A2E`, text `#F2F0EB`,
  secondary `#8E8C88`.
- Light theme = **the studio**: cyclorama `#F3F2EF`, raised `#FFFFFF`, hairline `#DAD8D3`, text `#0C0C0D`, secondary
  `#6B6966`. Same layouts, different light (a soft floor horizon and contact shadows instead of a spotlight cone).
- One accent, used only as light: tally red `#FF3B2F` (the "on air" dot, the active tab, the current mark on a scrubber,
  the frame of the selected shot, a 3px stripe). Never a fill, never a button, never body text.
- Primary button: off-white with black text in the show, black with off-white text in the studio. Squared (radius 2).
  Secondary: 1px hairline outline.
- Light itself is drawn with prepared images (spotlight cone, floor pool, vignette), not runtime blur.

### Type

- Display: **Inter Tight 800/900**, uppercase, tight tracking and leading, very large; may be cropped by the screen edge
  or overlapped by the subject. Exit numbers are the biggest thing on a screen.
- Text/UI: **Golos Text** 400/500/600, sentence case.
- Show notes: **IBM Plex Mono** 400/500, 10–11px, uppercase, wide tracking: «ВЫХОД 08 / SS26», dates, counters.
- No serif anywhere. The wordmark is set in Inter Tight (the Playfair wordmark SVG is retired).

### Signature devices

- **The exit number**: every garment has a stable number in the collection, every try-on is an exit; shown huge.
- **The spotlight**: the subject stands in a cone of light with a pool/reflection under it.
- **The flash**: a white frame-flash when a try-on result is revealed; the result sits on flash-grey with a hard shadow.
- **The line-up**: a horizontal run of looks. **The contact sheet**: film frames with frame numbers.
- **The scrubber**: a thin ruled scale with numbers instead of chips/filters where a set is browsed.
- Word rule: «Выход» alone also reads as "sign out"; use it only with a number («Выход 08»). The action is «Примерить».

## App: one staging per tab (no two layouts alike)

Five tabs and all existing flows stay. Tab bar: five words in Golos small, the active one bright with a red dot above it;
no capsule, no icons needed.

1. **Гардероб — the collection.** One garment large in the light, its giant number behind it, neighbours dimmed at both
   edges; horizontal swipe with snap. Under it: name, a mono note line, the scrubber (01…N, section marks), «Примерить» and
   «С чем носить». «Все вещи» = the line-up sheet: numbered rows grouped by section. Add = «+» top right and the last slot.
   Garments that are not cut-outs appear as a framed photograph standing in the light (thin white frame), not a tile.
2. **Примерка — the runway.** The user's photo full-bleed, fading into the black with a vignette, a pool of light at the
   feet; chosen garments as small lit thumbnails in a vertical strip at the right; a wide «Примерить» bar with the next
   exit number. The existing generation view plays untouched inside this stage (house lights down). Reveal: flash, then
   the result on flash-grey with the exit number huge behind/over the edge, one stylist line, actions.
3. **Идеи — today's line-up.** «N выходов на сегодня»: looks proposed for today as numbered exits; the focused exit is
   composed as a figure (top over bottom, shoes on the floor line, bag beside) standing on the floor with a shadow, not a
   floating column; weather and date as a show note; one stylist line; «Примерить выход 02».
4. **Образы — the contact sheet.** Saved looks and try-ons as film frames with frame numbers; the selected frame enlarged
   above with its caption and actions; «Избранное / Все примерки» as two rolls.
5. **Профиль — the backstage pass.** A real pass: lanyard slot, portrait, name in display type, role line, a big number of
   try-ons left, barcode strip, the red stripe. Below it a quiet list; the theme control is «Показ / Студия».
6. **Вход — house lights.** Black; the light comes on over the wordmark; one line; the form. Signing in = lights up.

User photos and try-on results are photographs, not cut-outs: they are shown full-bleed or in a frame, with the number
laid over the photo's edge (not behind the figure). No server-side matting is added (generation code and `ai-server/`
stay untouched).

## Site: the show, top to bottom

1. **Opening.** Full-bleed runway photograph, giant headline «Примерь до того, как купить», a show-notes column, header
   with the wordmark and a visible «Оплатить подписку» on every width, «Скачать для iPhone».
2. **Как это работает.** Three exits walking down the runway towards the viewer (scroll-driven on capable browsers,
   static otherwise).
3. **Та же ты.** Before/after as two frames of one contact sheet with a flash between them.
4. **Что надеть сегодня.** Today's line-up with a weather show note.
5. **Приватность.** «Закрытый показ»: three promises (the existing short copy), huge numerals, no imagery.
6. **Тарифы.** Three passes (prices only from `pricing.ts`; App Store note).
7. **Вопросы.** Plain. 8. **Финал.** The finale line and «Скоро в App Store».
Pricing, privacy, terms, support and 404 use the same language, each with its own staging; legal text unchanged.

## Imagery

The approved AI-made looks and garment cut-outs (`/root/ai-stylist-keep/redesign-assets/`), relit for the stage with the
spike's tools (`/root/ai-stylist-keep/podium-assets/tools/`). The site's runway photographs are AI-generated and always
carry «Пример: модель и одежда созданы ИИ»; an image with visible AI tells (eyes, hands, shoes, floor) is not used.
fal cap for «Подиум»: $3 total, logged in `/root/ai-stylist-keep/podium-assets/spend.jsonl` ($0.07 used by the spike);
only AI-made images or text prompts go to fal; the key is never printed.

## Constraints (unchanged)

Generation code (GenerationDock, GenerationStage, studio/GenerationView, DotMatrix, DevelopingImage, dotField,
generationReveal, generationProgress, TryOnJobsContext, tryOnStatus), `src/services/*`, `ai-server/` untouched. Expo Go
SDK 58: no new native modules, no reanimated. RU/EN/ZH for every string, «ты». Site: honest AI credits, prices from
`pricing.ts`, legal text unchanged, noindex unless `SITE_INDEX=1`. iPhone first (never `adjustsFontSizeToFit` on
multi-line text; use `fitLines`). 1 CPU / 1.9 GB: heavy commands through `flock /root/.heavy.lock nice -n 10`; scratch in
`/var/tmp`. At most three agents at once.

## Anti-goals

Anything from the two rejected designs. Props and decor. Serif. Grids of tiles. Giant type that makes real names or long
Russian words unreadable or clipped. Red used as a fill. Screens that only differ by content.
