# Image and font credits

All photos on the site are **AI-generated for illustration** on fal.ai (2026-11-08 to 2026-11-16). The woman in them is not a real person, and the garments are not real products or brands. No stock photos and no user photos are used, and only AI-made images or text prompts were sent to fal. Wherever she appears, the label «Пример: модель и одежда созданы ИИ» is shown. Do not present her as a user, a customer or a reviewer.

## Sources

| Source | Made with | What |
|---|---|---|
| `redesign-assets/looks/<look>.png`, `<look>-full.jpg` (base, emerald, red, blazer, cobalt) | Base photo: Seedream 5.0 Lite text-to-image (`fal-ai/bytedance/seedream/v5/lite/text-to-image`); the four looks: Seedream 5.0 Lite edit of the base photo with TryLook's pose-keeping try-on prompt, aligned and face-restored the way the app does; BiRefNet v2 cut-outs | The same model in the same pose in five outfits |
| `redesign-assets/garments/*.png` | Seedream 5.0 Flash text-to-image product shots on white, BiRefNet v2 cut-outs | Jacket, shirt, blazer, two dresses, blouse, skirt, jeans, bag, heels, sandals |
| `podium-assets/raw2/hero-B-l-nbp.jpg` (5504×3072), `hero-B-p-nbp2.jpg` (3072×5504) | Nano Banana Pro edit (`fal-ai/nano-banana-pro/edit`, 4K), 2026-11-16; references: `raw2/hero-B-p.jpg` (itself a Seedream 5.0 Lite edit of `looks/emerald-full.jpg`, 2304×4096), then `raw2/hero-B-l-nbp.jpg`, each together with `looks/emerald-full.jpg` for her face | The same woman on a black runway at night under one spotlight, in a brown leather trench coat over a cream knit dress, belted, with knee boots |
| `podium-assets/raw2/g-*.jpg` (2048×2560 or 2560×2048) | Seedream 5.0 Lite text-to-image, 2026-11-16 | Eleven garment and accessory product shots on white (below) |
| `podium-assets/garments2/*.png` | Cut out of `raw2/g-*.jpg`: the bag with BiRefNet v2 on fal; the other ten locally (`podium-assets/tools-site2/matte_local.py`: U²-Net on the CPU for the object, the distance from the white backdrop for the edge), after fal stopped taking requests | The cut-outs the line-up is composed from |

Paths are under `/root/ai-stylist-keep/`. Every prompt is stored word for word beside its image (`raw2/<id>.txt`), and every call with its price is in `podium-assets/spend.jsonl` (purposes starting `site2`). Earlier runway photographs (`raw/site-hero-*.jpg`, 2026-11-10) are no longer used; the other candidates of 2026-11-16 (`raw2/hero-A-*`, `hero-B-l`, `hero-B-l2`, `hero-B-l3`, `hero-B-p`, `hero-B-p2`, `hero-B-p3`, `hero-A-l-nbp`, `hero-B-p-nbp`) were generated and not used; `raw2/cmp-old-hero-p-seedvr2x.jpg` is a SeedVR2 upscale of the old photograph, made only to compare sharpness.

### The opening photographs, prompts word for word

`hero-B-p.jpg` (Seedream 5.0 Lite edit, 2304×4096, reference `looks/emerald-full.jpg`; used only as a reference):

> Use the woman from the reference photo: exactly the same face and features, the same light hazel eyes, the same long auburn hair; she must be clearly recognisable as the same person. Give her a new outfit and a new photograph. Outfit: a long chocolate-brown leather trench coat with a wide collar, worn open and falling to mid-calf, over a fitted cream ribbed-knit midi dress, a wide brown leather belt with a gold buckle cinched at her waist over the dress, polished knee-high dark brown leather boots with a slim heel, a fine gold chain necklace and small gold hoop earrings, both hands relaxed at her sides. Hair: a glossy sleek blowout with soft loose waves falling past her shoulders. Makeup: polished editorial runway makeup, luminous dewy skin, groomed brows, softly defined eyes with a touch of bronze, nude-rose lips; a calm confident expression, lips closed. New photograph: a vertical shot from the top of her head down to her knees, she walks toward the camera mid-stride on a black runway at a fashion show at night, centred, her face in the upper quarter of the frame; one hard white spotlight from above and slightly in front, her face lit, crisp and in perfect focus, the fabric moving with her stride, deep black background with a few small soft out-of-focus camera flashes in the dark audience. 85mm lens at f/2.8. Authentic fashion week runway photograph by a professional photographer, real skin texture with fine pores, sharp clear symmetrical eyes, natural hands with five fingers, both shoes a matching pair, true colours, subtle fine film grain, very high detail. No text, no logos, no watermark.

`hero-B-l-nbp.jpg` (wide screens; references `raw2/hero-B-p.jpg`, `looks/emerald-full.jpg`):

> Two reference photos show the same woman: keep her face exactly as in both. Use the woman from the reference photo and her exact outfit: exactly the same face and features, the same light hazel eyes, the same long auburn hair, the same chocolate-brown leather trench coat worn open, the same cream ribbed-knit midi dress, the same wide brown leather belt with a gold buckle, the same knee-high brown leather boots, the same gold chain necklace and small gold hoop earrings. New photograph. A horizontal shot from the top of her head down to just below her knees, she walks toward the camera mid-stride on a black runway at a fashion show at night; she is in the right half of the frame, her body centred at about 62 percent of the width, and the left 45 percent of the frame is dark empty space; her head near the top with a little room above it. One hard white spotlight from above and slightly in front, her face lit, crisp and in perfect focus, the coat swinging with her stride, deep black background with a few small soft out-of-focus camera flashes in the dark audience. 85mm lens at f/2.8. Both hands relaxed at her sides with natural fingers. Hair: a glossy sleek blowout with soft loose waves falling past her shoulders. Makeup: polished editorial runway makeup, luminous dewy skin, groomed brows, softly defined eyes with a touch of bronze, nude-rose lips; a calm confident expression, lips closed. Authentic fashion week runway photograph by a professional photographer, real skin texture with fine pores, sharp clear symmetrical eyes, natural hands with five fingers, both shoes a matching pair, true colours, subtle fine film grain, very high detail. No text, no logos, no watermark.

`hero-B-p-nbp2.jpg` (phones; references `raw2/hero-B-l-nbp.jpg`, `looks/emerald-full.jpg`):

> Two reference photos show the same woman: keep her face exactly as in both. Use the woman from the reference photo and her exact outfit: exactly the same face and features, the same light hazel eyes, the same long auburn hair, the same chocolate-brown leather trench coat worn open, the same cream ribbed-knit midi dress, the same wide brown leather belt with a gold buckle, the same knee-high brown leather boots, the same gold chain necklace and small gold hoop earrings. New photograph. A vertical photograph, 9:16: she walks toward the camera mid-stride on a black runway at a fashion show at night, framed from the top of her head down to her boots, centred, with a little room above her head; one hard white spotlight from above and slightly in front, her face lit, crisp and in perfect focus, the open coat swinging with her stride, deep black background with a few small soft out-of-focus camera flashes in the dark audience. 85mm lens at f/2.8. Both hands relaxed at her sides with natural fingers. Hair: a glossy sleek blowout with soft loose waves falling past her shoulders. Makeup: polished editorial runway makeup, luminous dewy skin, groomed brows, softly defined eyes with a touch of bronze, nude-rose lips; a calm confident expression, lips closed. Authentic fashion week runway photograph by a professional photographer, real skin texture with fine pores, sharp clear symmetrical eyes, natural hands with five fingers, both shoes a matching pair, true colours, subtle fine film grain, very high detail. No text, no logos, no watermark.

### The garments of 2026-11-16, prompts word for word

[ghost] ends with: «Ghost mannequin (invisible mannequin) product photograph, front view, the garment shown with its natural 3D shape as if worn, hollow where the body would be, no mannequin and no person visible. Isolated alone on a pure seamless white background (#FFFFFF), centred with generous white margin on all sides, soft even studio light, crisp sharp detail of the fabric, true colours, photorealistic. No text, no logos, no labels, no hanger, no watermark.»
[white] ends with: «Isolated alone on a pure seamless white background (#FFFFFF), centred with generous white margin on all sides, professional product photograph, soft even studio light, crisp sharp detail, true colours, photorealistic. No text, no logos, no watermark.»
`knit-red` is the flat-lay prompt as written (a first ghost-mannequin version, `raw2/g-knit-red.jpg`, showed the mannequin and was not used).

| File | Prompt |
|---|---|
| `garments2/trench-black.png` | A long black leather trench coat, worn open, double-breasted with horn buttons, wide notch lapels, shoulder epaulettes, a matching leather belt hanging loose from the belt loops, falling to mid-calf, supple glossy leather with soft natural creases. [ghost] |
| `garments2/coat-camel.png` | A long tailored camel wool double-breasted overcoat, worn open, wide peak lapels, falling below the knee, soft brushed wool texture. [ghost] |
| `garments2/knit-red.png` | A chunky oversized hand-knit cable sweater in bright cherry red, crew neck, dropped shoulders, thick cables and bobble texture down the front, ribbed cuffs and a ribbed hem, slightly cropped, laid perfectly flat and symmetrical, sleeves straight down at the sides, seen from directly above. Flat lay product photograph on a pure seamless white background (#FFFFFF), centred with generous white margin on all sides, soft even shadowless studio light, crisp sharp detail of the knit, true colours, photorealistic. Nothing inside the sweater, no mannequin, no person, no hanger, no text, no logos, no watermark.  |
| `garments2/skirt-cobalt.png` | A high-waisted knife-pleated midi skirt in vivid cobalt blue silky satin, crisp sharp pleats, the hem swinging slightly, falling to mid-calf. [ghost] |
| `garments2/blouse-print.png` | A fluid silk blouse with a soft pussy-bow at the neck and long blouson sleeves with buttoned cuffs, ivory background with a bold black and tomato-red abstract brushstroke print. [ghost] |
| `garments2/vest-pinstripe.png` | A tailored V-neck waistcoat in charcoal grey wool with a fine chalk pinstripe, single-breasted with four covered buttons, two welt pockets, a sharp pointed hem. [ghost] |
| `garments2/trousers-wide.png` | High-waisted wide-leg tailored trousers in charcoal grey wool with sharp front creases and a full length that skims the floor. [ghost] |
| `garments2/boots-chunky.png` | A pair of chunky black leather Chelsea ankle boots with thick lug soles and elastic side panels, standing side by side, three-quarter front view. [white] |
| `garments2/bag-burgundy.png` | A structured top-handle handbag in deep burgundy smooth leather with a rigid trapezoid shape, a short rounded top handle, a polished gold clasp and a detachable thin shoulder strap, front view. [white] |
| `garments2/belt-gold.png` | A wide black leather waist belt with a large sculptural polished gold buckle, laid out in a gentle S curve, seen from above. [white] |
| `garments2/scarf-check.png` | A long soft wool scarf in a large camel, navy and red tartan check with fringed ends, loosely folded and draped, seen from the front. [white] |

## What the site shows, and how each file was made

All files in `src/assets/podium/` (except `board/`, see its row) are local edits made by `scripts/podium/prep.py` (Pillow and NumPy, with the spike's relighting tools `scripts/podium/studio.py`); no fal calls.

| File | Used for | How |
|---|---|---|
| `hero/hero-l.jpg` (2880×1620), `hero/hero-p.jpg` (1620×2880) | The opening | Wide: the right part of `hero-B-l-nbp.jpg` (head to mid-thigh); tall: 2000×3556 around her from `hero-B-p-nbp2.jpg`. The purple haze taken out of the near-blacks, graded (soft toe, slight warmth, fine grain). No retouching of the face: the eyes came out clean at 4K |
| `how/stage-d.jpg`, `how/stage-m.jpg` | «Как это работает» | A black stage drawn locally: a runway in perspective, light pools at the three marks |
| `how/you.png`, `how/dress.png`, `how/look.png` | The three exits | The base look, the emerald dress and the emerald look, relit for the stage with a floor reflection |
| `frames/before.jpg`, `frames/after.jpg` | «Та же ты» | The base and emerald looks lit by a flash on grey, with the flash's hard shadow |
| `board/*.webp` (14 files, ≤720 px) | «3 образа на сегодня» | One garment per cell of a board, as in the app (no figures): trimmed and resized from `podium-assets/garments2/*.png` (blouse, waistcoat, cobalt skirt, burgundy bag, camel coat, red knit, wide trousers, chunky boots, tartan scarf, black trench, gold belt) and `redesign-assets/garments/*.png` (red satin dress, black heels, black bag) with sharp, saved as WebP q90; no fal calls. 01 meeting, 02 office, 03 evening |
| `finale/finale-l.jpg`, `finale/finale-p.jpg` | The finale | Three looks (red, emerald, cobalt) in the white studio with contact and cast shadows |
| `stage/empty.jpg` | 404 | The empty lit stage |
| `public/og.jpg` | Link previews | `scripts/make-og.mjs`: the opening photo with the headline, in the site's fonts |
| `public/favicon.svg`, `public/apple-touch-icon.png` | Icons | `scripts/make-icons.mjs`: a heavy «T» from two bars and the tally light |

## Fonts

Self-hosted in `src/assets/fonts/` (Cyrillic and Latin subsets from Fontsource), all under the SIL Open Font License 1.1 (license texts beside the files):

- Inter Tight (variable): display type and the wordmark;
- Golos Text (variable): text; its extended Latin file is used only for the ruble sign;
- IBM Plex Mono 500: show notes.
