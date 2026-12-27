# Image and font credits

All photos on the site are **AI-generated for illustration** on fal.ai (2026-11-08 to 2026-12-27). The woman in them is not a real person, and the garments are not real products or brands. No stock photos and no user photos are used, and only AI-made images or text prompts were sent to fal. Wherever she appears, an AI label is shown («Пример: фото создано ИИ», «Пример: фото и вещи созданы ИИ», or, under the app's screens, «Экраны приложения TryLook. Фото в них создано ИИ»). Do not present her as a user, a customer or a reviewer.

## Sources

| Source | Made with | What |
|---|---|---|
| `redesign-assets/looks/<look>.png`, `<look>-full.jpg` (base, emerald, red, blazer, cobalt) | Base photo: Seedream 5.0 Lite text-to-image (`fal-ai/bytedance/seedream/v5/lite/text-to-image`); the four looks: Seedream 5.0 Lite edit of the base photo with TryLook's pose-keeping try-on prompt, aligned and face-restored the way the app does; BiRefNet v2 cut-outs | The same model in the same pose in five outfits |
| `redesign-assets/garments/*.png` | Seedream 5.0 Flash text-to-image product shots on white, BiRefNet v2 cut-outs | Jacket, shirt, blazer, two dresses, blouse, skirt, jeans, bag, heels, sandals |
| `podium-assets/raw2/hero-B-l-nbp.jpg` (5504×3072), `hero-B-p-nbp2.jpg` (3072×5504) | Nano Banana Pro edit (`fal-ai/nano-banana-pro/edit`, 4K), 2026-11-16; references: `raw2/hero-B-p.jpg` (itself a Seedream 5.0 Lite edit of `looks/emerald-full.jpg`, 2304×4096), then `raw2/hero-B-l-nbp.jpg`, each together with `looks/emerald-full.jpg` for her face | The same woman on a black runway at night under one spotlight, in a brown leather trench coat over a cream knit dress, belted, with knee boots |
| `podium-assets/raw2/g-*.jpg` (2048×2560 or 2560×2048) | Seedream 5.0 Lite text-to-image, 2026-11-16 | Eleven garment and accessory product shots on white (below) |
| `podium-assets/garments2/*.png` | Cut out of `raw2/g-*.jpg`: the bag with BiRefNet v2 on fal; the other ten locally (`podium-assets/tools-site2/matte_local.py`: U²-Net on the CPU for the object, the distance from the white backdrop for the edge), after fal stopped taking requests | The cut-outs the line-up is composed from |
| `podium-assets/looks3/<look>__seedream-5-lite2.jpg` (evening, office, weekend, meeting) | Seedream 5.0 Lite edit of the same base photo with TryLook's try-on prompt, aligned and face-restored the way the app does, 2026-12-27 | The same woman in the four outfits of the site and of the app's screens |
| `podium-assets/looks3/` skirt-silver, fur-choco, boots-burgundy, coat-camel, trousers-wide `.png` | Product shots by Seedream 5.0 Lite text-to-image (the coat and the trousers are `raw2/g-*.jpg`), cut out with BiRefNet v2 | The garments added on 2026-12-27 |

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

| File | Used for | How |
|---|---|---|
| `src/assets/night/hero-l.jpg` (2880×1620), `hero-p.jpg` (1620×2880) | «Скоро в App Store» | Crops of `hero-B-l-nbp.jpg` and `hero-B-p-nbp2.jpg`; everything around her pressed into the dark; no retouching of the face |
| `src/assets/looks/before.jpg`, `look-evening.jpg`, `look-office.jpg`, `look-weekend.jpg` (900×1200) | The first screen, the steps, «До / После» | `before.jpg` from `redesign-assets/looks/base-full.jpg`, the looks from `looks3/<look>__seedream-5-lite2.jpg`, aligned to it (`looks3/align.py`, `site_files.py`) |
| `src/assets/looks/*.webp` | The garments of the three outfits | `redesign-assets/garments/`, `podium-assets/garments2/` and `podium-assets/looks3/`, tidied with the server's `cutout_tidy.tidy_cutout`; every outfit lists only garments its photo wears |
| `src/assets/app/*.png` (780×1688) | «Образ дня», «Приложение» | Screenshots of the app itself with a demo wardrobe and a mocked API, unchanged |
| `public/og.jpg` | Link previews | `scripts/make-og.mjs` |
| `public/favicon.svg`, `public/apple-touch-icon.png`, the app's `assets/icon.png`, `adaptive-icon.png`, `splash-icon.png` | Icons | `scripts/make-icons.mjs` from `design/icon.svg` |

The scripts that made the photographs' crops (`scripts/podium/`) are in the git history before 2026-12-24.

## Fonts

Self-hosted in `src/assets/fonts/` (Cyrillic and Latin subsets from Fontsource), under the SIL Open Font License 1.1 (license texts beside the files):

- Geologica (variable): titles and the wordmark;
- Golos Text (variable): text; its extended Latin file is used only for the ruble sign.
