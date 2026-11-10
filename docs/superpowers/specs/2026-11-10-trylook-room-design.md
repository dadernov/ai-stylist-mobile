# TryLook «Примерочная»: a new design from scratch (site + app)

Date: 2026-11-10. Replaces «Обложка» (2026-11-09), which the owner rejected.

## Why

Owner, verbatim: «мне пиздец как не нравится дизайн. ты просто добавил цвета… не бери за макет то, что есть сейчас. выбери
новый дизайн, современный, красивый, глубокий. чтобы в нем было видно идею. все страницы сделай так, чтобы не было ничего
дублирующегося… чтобы когда я вернулся — я сказал просто ВАУ».

What he loved before: the NYFW prototype — a dark cinematic full-bleed fashion photograph, a high-contrast serif, ivory
pages, atmosphere. What failed in «Обложка»: the same screens and blocks, recoloured; flat cut-outs on colour fields; no
atmosphere, no photography, no idea you can feel.

## The idea

**TryLook is your private fitting room.** Not an app with lists: a room. In it: a tall **arched mirror**, a heavy
**velvet curtain**, a **brass rail** with your clothes on wooden hangers, a bench with today's outfit laid out, light.
Every screen is one object of that room, so no two screens share a layout. The room lives through the day: the light
theme is the room **by day** (sun through a window, soft shadows on limewashed plaster), the dark theme is the room **in
the evening** (warm lamps, deep shadows, the mirror glowing). Switching the theme is switching the light.

Depth is literal: real photographed (AI-generated) scenes and materials, layers that move at different speeds, light and
shadow. Flat colour fields with cut-outs are gone.

### Materials and palette

- Day: limewash plaster `#EFE9DF`, linen `#E3DACB`, travertine `#CFC3B2`, espresso ink `#1E1915`, secondary `#6F655B`.
- Evening: wall `#15110F`, raised `#211B18`, lamp-lit plaster `#3A2F29`, ivory text `#F3ECE0`, secondary `#A99C8D`.
- The curtain: oxblood velvet `#5A1622` (deep fold `#3A0D16`, highlight `#7C2632`). The single accent; also the primary
  button colour on day surfaces (ivory text). On evening surfaces the primary button is ivory with espresso text.
- Brass `#B08A4F` (rail, hooks, hairline details, focus rings). Never as text on light.
- Images carry the richness: scenes, fabrics, shadows. No gradient washes, no coloured papers, no grain overlay tile.

### Type

- Display: **Playfair Display** 400, 400 italic, 500 (Cyrillic). Big, cinematic, tight leading. The wordmark SVG stays
  (it is Playfair).
- Text/UI: **Golos Text** 400/500/600 (if its Expo font package is missing, Onest). Sentence case. No tracked caps.
- No handwriting font.

### Signature devices (each used where it belongs, not everywhere)

- **The arch**: the mirror's shape (a tall rectangle with a semicircular top). Only things that show *you* sit in the
  arch: your photo, a try-on result, the model on the site.
- **The curtain**: it parts to reveal (site entrance, starting/finishing a try-on wraps the existing generation view —
  the generation code itself is untouched), and closes for private things (consent, sign-in).
- **The rail**: garments hang from hangers on a brass rod and sway a little when scrolled.
- **The light**: a soft window-shadow that drifts very slowly by day; a warm lamp vignette by evening. Static under
  reduced motion.

## App: each tab is one object of the room

Navigation keeps the five destinations and all flows. The tab bar becomes a quiet strip at the bottom: five small icons
with the active one named in serif and marked by a brass dot — no capsule.

1. **Гардероб — the rail.** A brass rod across the upper part of the screen; garments hang on wooden hangers in
   perspective along it (the centre one large, neighbours receding and dimmer). Horizontal swipe moves along the rail
   with inertia and a slight sway. Under the focused garment: its name (serif), facts, «Примерить» (curtain colour) and
   «С чем носить». Section filter = small brass-ringed labels along the rod. «Все вещи» = the whole wardrobe seen from
   afar: rows of small hangers on rods (a closet view), not a grid of tiles. Adding = an empty hanger at the end of the rod.
   Non-cut-out photos hang as a printed card clipped to a hanger.
2. **Примерка — the mirror.** A tall arched mirror on the wall with your photo in it; chosen garments hang on a brass
   hook beside the mirror (small); the picker is a shelf drawer that slides up from the bench. «Примерить» draws the
   curtain across the mirror; the existing generation view plays inside the arch; the curtain opens on the result. Result
   actions sit on a small shelf under the mirror.
3. **Идеи — the bench.** Today's outfit laid out flat on linen (cut-outs arranged as a real flat-lay with soft shadows on
   a linen texture), a small card beside it with the date, weather and one line from the stylist. Swipe the laid-out
   outfit away to see the next one. Occasion = small pressed labels.
4. **Образы — the wall of prints.** Saved looks and try-ons as photo prints pinned/taped to the plaster wall in a loose
   masonry (slight rotations, different sizes, try-on prints tall, collages square), with a pencil caption under each.
   «Избранное / Все примерки» = two walls you slide between.
5. **Профиль — the sewn-in label.** A woven garment label carries the name; under it settings as a care-label list
   (thin rows with small line pictograms), the try-on photo as a small arched mirror, the light switch (theme) drawn as a
   switch.
6. **Вход — the door curtain.** The closed curtain fills the screen with the wordmark embroidered/placed on it; the form
   on a plaster panel; signing in parts the curtain into the room. First run: the same room, one object at a time.

## Site: a walk through the room, evening to morning

One long page; the scene changes as you scroll (the page background goes from the evening palette at the top to the day
palette at the bottom). No section reuses another's layout.

1. **Entrance.** Full-viewport evening scene: the fitting room with the arched mirror; the model stands in the mirror and
   re-dresses (the five aligned looks) with a light sweep across the glass; curtains at the sides part on load. Wordmark,
   one big serif line, «Оплатить подписку» visible at the top on every width, «Скачать».
2. **The rail (как это работает).** A pinned, scroll-driven horizontal rail: hangers with garments slide along a brass rod
   as you scroll; three stops explain the three steps.
3. **The mirror (та же ты).** Before/after inside a large arch; the divider is the curtain's edge.
4. **Morning (что надеть сегодня).** The page has become day: a flat-lay on linen with a weather card.
5. **The key (приватность).** Three promises, short (the current copy), next to a brass key on its hook.
6. **Membership (тарифы).** Three embossed cards on travertine; prices only from `pricing.ts`; App Store note.
7. **Вопросы.** Plain, quiet.
8. **The door (скачать).** Daylight door/curtain scene, «Скоро в App Store».

Pricing, legal, support and 404 pages follow the same materials, each with its own small scene; legal text unchanged.

## Imagery

AI-generated (the owner approved AI photos; nothing real, no stock people): the room in the evening and by day (same
framing, mirror plane empty and frontal so the aligned model cut-outs composite into it), velvet curtain panels, brass rail
and hook, wooden hanger (cut-out), linen and plaster textures, travertine, brass key, woven label. Existing aligned model
looks and garment cut-outs in `/root/ai-stylist-keep/redesign-assets/` are reused. fal spend cap for this redesign: $4,
logged; never print the key; only AI images go to fal.

## Constraints (unchanged)

Generation code, `services/*`, `ai-server/` untouched. Expo Go SDK 58, no new native modules, no reanimated. RU/EN/ZH for
every string, «ты». Honest «пример»/AI credits on the site, prices from `pricing.ts`, legal text unchanged, noindex.
iPhone first: verify layout assumptions against iOS behaviour (never `adjustsFontSizeToFit` on multi-line text — use
`fitLines`). 1 CPU / 1.9 GB box: heavy commands through `flock /root/.heavy.lock nice -n 10`; scratch in `/var/tmp`, not
`/tmp`. At most three agents at once.

## Anti-goals

Recolouring the current screens. Cut-outs on flat colour. Kitsch skeuomorphism (cartoon wood, fake stitches everywhere):
materials are photographic and few. Text over busy photo areas without a shade. Anything that slows scrolling on an iPhone.

## Decisions after the spike (2026-11-10)

The spike (`/root/ai-stylist-keep/room-assets/spike/`: `mock/*.html`, `shots/*.png`, `contact-sheet.jpg`, `REPORT.md`) is the
visual target for the build. Assets: `/root/ai-stylist-keep/room-assets/` (`scenes/`, `cut/`, `raw/`, `tools/geo.json`).

- Примерка uses the photographed room (mockup `04b-tryon-room`): the real mirror in the day/evening scene with the photo
  composited into its arch, chosen garments on a tray under it. The CSS-arch variant (`04`) is dropped.
- Профиль: the woven label is sewn into the collar of a photographed garment at the top; below it a quiet plain list (no
  care-label pictograms).
- Гардероб section filters are a text line above the rail.
- Buttons are squared (radius 2–3), not pills: primary oxblood with ivory text by day, ivory with espresso text by evening.
- Day and evening scenes differ slightly in mirror geometry (`geo.json` has both); a theme switch cross-fades the scenes.
- Prices use Golos for the ₽ sign (Playfair has no glyph). No sparkle icon anywhere (the tab strip uses a neutral one).
- Users' own photos are not studio cut-outs: in the mirror they show as they are inside the arch (cover fit); garments that
  are not cut-outs hang as a printed card clipped to a hanger.
