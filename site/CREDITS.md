# Image credits

All photos on the site are **AI-generated for illustration** on fal.ai on 2026-11-08. The woman in them is not a real person, and the garments are not real products or brands. No stock photos and no user photos are used. Files live in `src/assets/images/`, re-encoded as JPEG q85 at most 2400 px on the long side.

| File | Model (fal.ai endpoint) | How it was made | Used for |
|---|---|---|---|
| look-before.jpg | ByteDance Seedream 5.0 Lite text-to-image (`fal-ai/bytedance/seedream/v5/lite/text-to-image`) | Text prompt: young woman in a white T-shirt, light jeans and ballet flats, studio. Best of 4 candidates; one iris with colour noise was retouched by a Seedream 5.0 Flash edit pasted back over the eyes only. 1536x2048 (3:4) | "Before" of the pair: hero, before/after slider, «Как это работает» step 1 |
| look-after.jpg | TryLook's own try-on: Seedream 5.0 Lite edit (`fal-ai/bytedance/seedream/v5/lite/edit`) through `ai-server` (`app._run_fal_look`, `tryon_policy.look_prompt`), then the server's face restore (`app._face_restored_output_url`) | `look-before.jpg` dressed in garment-dress, garment-bag and garment-heels in one call. Then shifted 6 px right and 16 px down so the faces coincide, studio backdrop colour matched to the "before", one stray lock of hair at the shoulder cleaned up. 1536x2048 (3:4) | "After" of the pair: hero, slider, step 3 |
| mood-look.jpg | Seedream 5.0 Flash edit (`bytedance/seedream/v5/flash/edit`) | A new editorial shot generated from `look-after.jpg` | Mood shot in «Что надеть сегодня» |
| garment-dress.jpg | Seedream 5.0 Flash text-to-image (`bytedance/seedream/v5/flash/text-to-image`) | Product shot on white; near-white backdrop lifted to pure white | Showcase, step 2 collage, idea card |
| garment-bag.jpg | same | same | Showcase, step 2 collage |
| garment-heels.jpg | same | same, shrunk to 88% on white so the toe does not touch the card edge | Showcase, step 2 collage, idea card |
| garment-jacket.jpg | same | same | Showcase, idea card |
| garment-shirt.jpg | same | same | Showcase |
| garment-jeans.jpg | same | same | Showcase |

## Before/after pair

`look-after.jpg` is a real output of the product's try-on path on `look-before.jpg` (the same prompt and request the app sends for a dress, a bag and heels), so the slider shows what TryLook does, but the model and the garments are generated. The pair still needs the «пример» label wherever it appears. Both frames are 1536x2048, so they overlay in a slider with `object-fit: cover` and no extra alignment; the face matches to a few pixels, the body in the "after" is about 4% smaller and stands a little taller in heels.

## Cover («Обложка»)

Files in `src/assets/cover/` come from the redesign assets (`/root/ai-stylist-keep/redesign-assets/`, full credits in its `CREDITS.md`). Everything is AI-generated on fal.ai; the woman is not a real person and the garments are not real products. The cover keeps the «пример» label.

| File | How it was made |
|---|---|
| looks/base.png | Cut-out of `look-before.jpg` |
| looks/emerald.png, looks/red.png, looks/blazer.png, looks/cobalt.png | Seedream 5.0 Lite edit (`fal-ai/bytedance/seedream/v5/lite/edit`) of `look-before.jpg` with the garment shots (emerald: the dress, bag and heels above, made again on 2026-11-10 so it matches the others' scale; the rest: new shots) and the production pose-keeping try-on prompt, aligned to the same 1536x2048 canvas, the face restored from the base photo the way TryLook does for a user's photo, then cut out |
| looks/manifest.json | The looks, their paper and pieces (one entry per look; the cover is built from it) |
| garments/*.png | Each look's first piece, downscaled to 400 px for the round chips. dress-emerald and jeans-blue are the shots above; dress-red, blazer-butter and blouse-cobalt are new ghost-mannequin shots (Seedream 5.0 Flash text-to-image) |
| ../wordmark.json | «TryLook» outlined from Playfair (SIL Open Font License 1.1), opsz 1200, wdth 87.5, wght 500; paths only, no font file |
| public/grain.png | Generated seamless noise tile, 256x256 |

Cut-outs: BiRefNet v2 matte on fal (`fal-ai/birefnet/v2`), edge colours cleaned locally so no fringe is left.

## Notes

- Do not present the generated woman as a user, a customer or a reviewer.
- Prompts asked for no text, logos or brand marks; the generated items were checked for legible marks (the bag's turn-lock clasp is plain).
