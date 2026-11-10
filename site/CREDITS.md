# Image and font credits

All photos on the site are **AI-generated for illustration** on fal.ai (2026-11-08 to 2026-11-10). The woman in them is not a real person, and the garments are not real products or brands. No stock photos and no user photos are used, and only AI-made images or text prompts were sent to fal. Wherever she appears, the label «Пример: модель и одежда созданы ИИ» is shown. Do not present her as a user, a customer or a reviewer.

## Sources

| Source | Made with | What |
|---|---|---|
| `redesign-assets/looks/<look>.png`, `<look>-full.jpg` (base, emerald, red, blazer, cobalt) | Base photo: Seedream 5.0 Lite text-to-image (`fal-ai/bytedance/seedream/v5/lite/text-to-image`); the four looks: Seedream 5.0 Lite edit of the base photo with TryLook's pose-keeping try-on prompt, aligned and face-restored the way the app does; BiRefNet v2 cut-outs | The same model in the same pose in five outfits |
| `redesign-assets/garments/*.png` | Seedream 5.0 Flash text-to-image product shots on white, BiRefNet v2 cut-outs | Jacket, shirt, blazer, two dresses, blouse, skirt, jeans, bag, heels, sandals |
| `podium-assets/raw/site-hero-l-a.jpg` (2560×1440), `site-hero-p-b.jpg` (1440×2560) | Seedream 5.0 Lite edit (`fal-ai/bytedance/seedream/v5/lite/edit`) of `looks/emerald-full.jpg`, 2026-11-10; prompts word for word in `raw/<id>.txt`, calls in `podium-assets/spend.jsonl` | She walks down a black runway at a fashion show at night under one spotlight |

Paths are under `/root/ai-stylist-keep/`. Two other runway candidates were generated and not used (`site-hero-l-b`, `site-hero-p-a`).

## What the site shows, and how each file was made

All files in `src/assets/podium/` are local edits made by `scripts/podium/prep.py` (Pillow and NumPy, with the spike's relighting tools `scripts/podium/studio.py`); no fal calls.

| File | Used for | How |
|---|---|---|
| `hero/hero-l.jpg`, `hero/hero-p.jpg` | The opening | The two runway photographs, graded (soft toe, slight warmth, fine grain). One eye in each came out with a colour fringe; its chroma (not its light) was copied from the mirrored other eye (`scripts/podium/eyes.py`) |
| `how/stage-d.jpg`, `how/stage-m.jpg` | «Как это работает» | A black stage drawn locally: a runway in perspective, light pools at the three marks |
| `how/you.png`, `how/dress.png`, `how/look.png` | The three exits | The base look, the emerald dress and the emerald look, relit for the stage with a floor reflection |
| `frames/before.jpg`, `frames/after.jpg` | «Та же ты» | The base and emerald looks lit by a flash on grey, with the flash's hard shadow |
| `lineup/*.png` | «3 выхода на сегодня» | Garment cut-outs composed into outfits standing in their own pool of light |
| `finale/finale-l.jpg`, `finale/finale-p.jpg` | The finale | Five (three on phones) looks in the white studio with contact and cast shadows |
| `stage/empty.jpg` | 404 | The empty lit stage |
| `public/og.jpg` | Link previews | `scripts/make-og.mjs`: the opening photo with the headline, in the site's fonts |
| `public/favicon.svg`, `public/apple-touch-icon.png` | Icons | `scripts/make-icons.mjs`: a heavy «T» from two bars and the tally light |

## Fonts

Self-hosted in `src/assets/fonts/` (Cyrillic and Latin subsets from Fontsource), all under the SIL Open Font License 1.1 (license texts beside the files):

- Inter Tight (variable): display type and the wordmark;
- Golos Text (variable): text; its extended Latin file is used only for the ruble sign;
- IBM Plex Mono 500: show notes.
