# Image credits

All photos on the site are **AI-generated for illustration** on fal.ai (2026-11-08 to 2026-11-10). The woman in them is not a real person, and the garments are not real products or brands. No stock photos and no user photos are used, and only these AI images were sent to fal. Wherever she appears, the «пример» label stays. Do not present the woman as a user, a customer or a reviewer.

The source files and their full history live in the redesign assets (`/root/ai-stylist-keep/redesign-assets/`, see its `CREDITS.md`, one line per fal call in `spend.jsonl`).

## Photos and cut-outs

| File | Made with | How | Used for |
|---|---|---|---|
| `src/assets/images/base-full.jpg` | ByteDance Seedream 5.0 Lite text-to-image (`fal-ai/bytedance/seedream/v5/lite/text-to-image`), 2026-11-08 | Young woman in a white T-shirt, light jeans and ballet flats, studio. Best of 4; one iris with colour noise retouched by a Seedream 5.0 Flash edit pasted back over the eyes only. 1536x2048 (3:4). It is the canvas for every look. | «Как это работает» step 1 (a print on lilac), the before/after slider («до») |
| `src/assets/images/emerald-full.jpg` | Seedream 5.0 Lite edit (`fal-ai/bytedance/seedream/v5/lite/edit`), 2026-11-10 | `base-full.jpg` dressed in the emerald dress, the black bag and the heels with the production pose-keeping try-on prompt, aligned by the eyes, the base photo's own head laid back in (the production face restore), so the pose and the face stay and only the clothes change | The before/after slider («после») |
| `src/assets/cover/looks/*.png` | Cut-outs of `base-full.jpg` and of the four looks made like `emerald-full.jpg` (emerald 2026-11-10; red, blazer, cobalt 2026-11-09) | See «Cover» below | The cover; `emerald.png` also stands on peony in «Как это работает», step 3 |
| `src/assets/garments/dress-emerald.png`, `bag-black.png`, `heels-black.png`, `jacket-leather.png`, `shirt-silk.png`, `jeans-blue.png` | Seedream 5.0 Flash text-to-image (`bytedance/seedream/v5/flash/text-to-image`), 2026-11-08 | Product shots on white, then cut out | The showcase, step 2 (dress, bag, heels), the weather card (jeans, heels, bag) |
| `src/assets/garments/dress-red.png`, `blazer-butter.png`, `blouse-cobalt.png`, `skirt-white.png`, `sandals-gold.png`, `bag-pink.png` | Seedream 5.0 Flash text-to-image, 2026-11-09 | Ghost-mannequin product shots on pure white, then cut out | The showcase; the blazer in the weather card |
| `public/og.png` | Composed by `scripts/make-og.mjs` (headless Chromium + sharp) | A mini cover: peony paper with its sweep and grain, the wordmark, `cover/looks/emerald.png`, the cover line in Noto Serif Display | Link previews |

Garment cut-outs are downscaled to 1000 px on the long side for the site (the largest use is the dress in step 2). Cut-outs: BiRefNet v2 matte on fal (`fal-ai/birefnet/v2`), edge colours cleaned locally so no white or grey fringe is left; bag-handle and strap gaps stay transparent.

## Cover («Обложка»)

Files in `src/assets/cover/` come from the same redesign assets.

| File | How it was made |
|---|---|
| looks/base.png | Cut-out of `base-full.jpg` |
| looks/emerald.png, looks/red.png, looks/blazer.png, looks/cobalt.png | Seedream 5.0 Lite edit (`fal-ai/bytedance/seedream/v5/lite/edit`) of `base-full.jpg` with the garment shots (emerald: the dress, bag and heels above, made again on 2026-11-10 so it matches the others' scale; the rest: the new shots) and the production pose-keeping try-on prompt, aligned to the same 1536x2048 canvas, the face restored from the base photo the way TryLook does for a user's photo, then cut out |
| looks/manifest.json | The looks, their paper and pieces (one entry per look; the cover is built from it) |
| garments/*.png | Each look's first piece, downscaled to 400 px for the round chips |
| ../wordmark.json | «TryLook» outlined from Playfair (SIL Open Font License 1.1), opsz 1200, wdth 87.5, wght 500; paths only, no font file |
| public/grain.png | Generated seamless noise tile, 256x256 |

## Notes

- Prompts asked for no text, logos or brand marks; the generated items were checked for legible marks (the bags' clasps are plain).
- Fonts are self-hosted from `@fontsource` (Noto Serif Display and Jost: SIL Open Font License 1.1; Bad Script: SIL Open Font License 1.1).
