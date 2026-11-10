# Image credits

All photos on the site are **AI-generated for illustration** on fal.ai (2026-11-08 to 2026-11-10). The woman in them is not a real person, the garments are not real products or brands, and the rooms, textures and objects do not exist. No stock photos and no user photos are used, and only these AI images were sent to fal. Wherever the woman appears, the «пример» label stays («Пример: девушка и одежда созданы ИИ»). Do not present her as a user, a customer or a reviewer.

No new image was generated for this build. Everything comes from two earlier sets of assets, each with its prompts and one log line per fal call:

- the room assets of the «Примерочная» concept: `/root/ai-stylist-keep/room-assets/` (prompts word for word in `raw/<id>.txt`, calls in `spend.jsonl`, how they were made in `spike/REPORT.md`);
- the redesign assets: `/root/ai-stylist-keep/redesign-assets/` (the five aligned looks of the same model, the twelve garment cut-outs and the wordmark; see its `CREDITS.md` and `spend.jsonl`).

The site's own files in `src/assets/room/` are local edits of those images, made by `scripts/prep-room-assets.py` (Pillow and NumPy; no fal calls): scaling, cropping, compositing, shadows and tints.

## Sources

| Source | Made with | Prompt in brief |
|---|---|---|
| `room-assets/raw/room-eve-l.jpg`, `room-eve-p.jpg` | Seedream 5.0 Lite text-to-image (`fal-ai/bytedance/seedream/v5/lite/text-to-image`) | A frontal boutique fitting room in the evening: an arched brass-framed floor mirror with an empty dark reflection on dark plaster, oxblood velvet curtains, a walnut bench, one sconce, no people |
| `room-assets/raw/room-day-l.jpg`, `room-day-p.jpg` | Seedream 5.0 Lite edit (`fal-ai/bytedance/seedream/v5/lite/edit`) of the evening rooms | The same room relit by day: only the light and the surface colours change |
| `room-assets/raw/curtain-closed.jpg`, `key-hook.jpg`, `linen-light.jpg`, `plaster-day.jpg`, `plaster-day-light.jpg`, `plaster-eve.jpg`, `travertine.jpg` | Seedream 5.0 Flash text-to-image (`bytedance/seedream/v5/flash/text-to-image`) | A closed velvet curtain; a brass key on an oxblood ribbon on a hook in sunlight; linen with window and leaf shadows; limewash plaster (flat and with a window shadow); dark plaster with a lamp pool; honed travertine with a window shadow |
| `room-assets/cut/curtain-panel.png`, `hanger.png`, `hook.png`, `label.png`, `rail.png` | Seedream 5.0 Flash text-to-image, then BiRefNet v2 (`fal-ai/birefnet/v2`) cut-outs | One gathered velvet panel; a walnut hanger with a brass hook; a brass wall hook; a blank woven label; a straight aged-brass tube |
| `redesign-assets/looks/<look>.png`, `<look>-full.jpg` (base, emerald, red, blazer, cobalt) | Base photo: Seedream 5.0 Lite text-to-image; the four looks: Seedream 5.0 Lite edit of the base photo with TryLook's pose-keeping try-on prompt, aligned and face-restored the way the app does; BiRefNet cut-outs | The same model in the same pose in five outfits |
| `redesign-assets/garments/*.png` | Seedream 5.0 Flash text-to-image product shots on white, BiRefNet cut-outs | Jacket, shirt, blazer, two dresses, blouse, skirt, jeans, bag, heels |
| `src/assets/wordmark.json` | «TryLook» outlined from Playfair Display (SIL Open Font License 1.1) | Paths only, no font file |

## What the site shows, and how each file was made

| File in `src/assets/room/` | Used for | From |
|---|---|---|
| `hero/scene-l.jpg` (2400×1500), `hero/scene-p.jpg` (1350×2400) | The entrance | The evening room scaled down, with the emerald look composited into the mirror as a reflection: a blurred, darkened closed curtain behind her, a strip of the room's own floor, the cut-out tinted to the lamp light, a contact shadow, haze, a diagonal sheen and a darker rim (after `room-assets/tools/compose.py`) |
| `hero/glass-<l\|p>-<look>.jpg` | The re-dressing mirror | The same composite for each of the five looks, cropped to the glass |
| `hero/swatch-<look>.jpg` | The look buttons | A square of fabric cropped from each look photo |
| `hero/curtain.png` | The curtains that part on load | The curtain panel cut-out, darkened and softened |
| `rail/*.png`, `rail/rod.png`, `rail/wall.jpg` | «Как это работает» | Hanger and garment cut-outs composited on one scale with a baked wall shadow; two prints of the look photos (base and red) on ivory paper with a brass clip; the brass tube; the dark plaster |
| `mirror/before.jpg`, `mirror/after.jpg` | «Та же ты» | The base and emerald cut-outs composited on a mirrored sunlit plaster wall with a parquet floor from the day room, a contact shadow and a glass sheen |
| `morning/flatlay.png`, `morning/linen-<l\|p>.jpg` | «Что надеть сегодня» | The blazer, jeans, bag and heels laid out with two baked shadows; the linen in window light (the landscape one turned 90°) |
| `key/key.jpg` | «Твой гардероб — только твой», /privacy | The key on its hook, unchanged |
| `plans/travertine.jpg`, `plans/paper.jpg`, `plans/velvet.jpg` | The membership cards, /pricing | Travertine, flat limewash (card paper), the closed curtain |
| `door/day-p.jpg`, `door/curtain.png` | The door | The day room with the cobalt look composited into the mirror the same way (day light); the curtain panel by day |
| `scenes/room-empty-p.jpg` | 404 | The evening room with its empty mirror |
| `scenes/plaster-day-light.jpg`, `scenes/hook.png`, `scenes/label.png` | The door, /support, /terms | Sunlit plaster; the brass hook; the woven label |
| `public/og.jpg` | Link previews | `scripts/make-og.mjs`: the entrance scene with the headline around the mirror, in the site's fonts |
| `public/favicon.svg`, `public/apple-touch-icon.png` | Icons | `scripts/make-icons.mjs`: the «T» of the wordmark in ivory on velvet |

## Fonts

Self-hosted from `@fontsource`: Playfair Display (`@fontsource/playfair-display`) and Golos Text (`@fontsource-variable/golos-text`), both SIL Open Font License 1.1. Only the Cyrillic and Latin subsets are served; the ruble sign comes from Golos (Playfair has none).
