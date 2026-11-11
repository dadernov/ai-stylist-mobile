"""Tidying of a garment cut-out for the app's board («Разворот»): PIL/numpy (scipy only to label thin parts), no
models; 20-150 ms for a 1280 px cut-out.

A cut-out made at home is rarely tidy: wide empty margins, the garment lying askew on the floor, and a
ragged strip of floor or wall around it that the segmentation kept. tidy_cutout() fixes the three that can
be fixed without touching the garment's own pixels:

1. trim: the box of what can be seen (alpha > 32) with a 2% margin;
2. halo: the alpha is eroded by ~0.4% of the long side (2-6 px) and feathered inwards, and the soft edge
   takes the colour of the solid garment next to it: no tint of floor or wall, and no dark rim (rembg's
   naive_cutout premultiplies the soft edge by its alpha, which shows as a grey line on the light studio).
   Lumps of floor wider than the erosion keep their shape but take the garment's colour. Telling them from
   the garment by colour or by shape was tried on the spike's cut-outs and rejected: it broke a bag's
   handle and frayed sandal straps (by colour), or only shaved the lumps' tips (by smoothing the outline);
3. straighten, only clothes (tops, bottoms, outerwear, dresses) and only a lean between 3 and 30 degrees.
   Clothes laid flat are mirror-symmetric, so the angle that makes the mask most symmetric about a vertical
   line is the one to stand it on: on the spike's home cut-outs it is within 1-2 degrees of the truth where
   the principal axis is 1-5 degrees off (sleeves, perspective) and blind on near-square shapes. When the
   mask is not symmetric enough to trust it (a one-shoulder top, a folded sleeve), the principal axis of
   the mask (second central moments) is used instead, and only for a shape elongated enough for the axis to
   mean something.

Colour casts are left alone on purpose: correcting them changes the garment's colour.

Only the copy shown in the app is tidied: the try-on and recognition keep the untidied cut-out.
"""
import math

import numpy as np
from PIL import Image, ImageFilter

# What can be seen: fainter matting at the edge is not garment.
ALPHA_SEEN = 32
MARGIN = 0.02
# The halo eaten: a fraction of the garment's long side, within these bounds (px).
HALO_FRACTION = 0.004
HALO_MIN, HALO_MAX = 2, 6
# Feather (Gaussian radius, px), applied inwards only: no floor colour comes back at the edge.
FEATHER = 1.2
# Erosion never takes more than this share of the garment; a part thinner than the erosion and at least this
# long (fraction of the long side) is a strap or a heel and is kept whole.
HALO_KEEPS = 0.7
THIN_LONG = 0.04
# The garment's colour next to each edge pixel is read on a copy at most this large.
FIELD_SIDE = 640
# Straightened: these sections only; a lean in this range (degrees); a shape at least this elongated.
STRAIGHTEN_SECTIONS = frozenset({'Верх', 'Низ', 'Верхняя одежда', 'Платья'})
KEPT_AS_IS_SECTIONS = frozenset({'Обувь', 'Сумки', 'Аксессуары', 'Ремни', 'Украшения'})
MIN_LEAN, MAX_LEAN = 3.0, 30.0
MIN_ASPECT, MIN_EIGEN_RATIO = 1.25, 1.6
# The angle is read on a mask of at most this side: it is the shape that counts, not its pixels.
ANGLE_SIDE = 256
SYMMETRY_SIDE = 128
# Mirror symmetry (IoU of the mask and its mirror image) trusted from this score, when the turn gains this much.
SYMMETRIC = 0.85
SYMMETRY_GAIN = 0.03
# Smaller or emptier than this is not tidied.
MIN_SIDE = 16
MIN_PIXELS = 64

_SECTION_OF = None


def section_of(category: str) -> str:
    """The wardrobe section of a category name (clothing_analysis.CATEGORIES), or the section itself; '' if unknown."""
    global _SECTION_OF
    category = (category or '').strip()
    if not category:
        return ''
    if category in STRAIGHTEN_SECTIONS or category in KEPT_AS_IS_SECTIONS:
        return category
    if _SECTION_OF is None:
        try:
            from clothing_analysis import CATEGORIES
            _SECTION_OF = {name: section for name, section, _ in CATEGORIES}
        except Exception:
            return ''
    return _SECTION_OF.get(category, '')


def straightens(category: str) -> bool:
    return section_of(category) in STRAIGHTEN_SECTIONS


def _fill(alpha: Image.Image) -> float:
    """The garment's share of the picture: the mean opacity, so a soft edge counts for what it shows."""
    array = np.asarray(alpha, dtype=np.float32)
    return round(float(array.mean() / 255.0), 3) if array.size else 0.0


def _meta(image: Image.Image, rotated: float, tidied: bool) -> dict:
    try:
        fill = _fill(image.getchannel('A')) if 'A' in image.getbands() else 1.0
    except Exception:
        fill = 1.0
    return {'w': image.width, 'h': image.height, 'fill': fill, 'rotatedDeg': rotated, 'tidied': tidied}


def _untidied(image):
    try:
        return image, _meta(image, 0, False)
    except Exception:
        return image, {'w': 0, 'h': 0, 'fill': 0.0, 'rotatedDeg': 0, 'tidied': False}


def _seen(alpha: Image.Image) -> Image.Image:
    return alpha.point(lambda value: 255 if value > ALPHA_SEEN else 0)


def _with_margin(box):
    x0, y0, x1, y1 = box
    margin = max(1, round(max(x1 - x0, y1 - y0) * MARGIN))
    return x0 - margin, y0 - margin, x1 + margin, y1 + margin


def halo_radius(long_side: int) -> int:
    return int(min(HALO_MAX, max(HALO_MIN, round(long_side * HALO_FRACTION))))


def _morph(alpha: np.ndarray, radius: int, take=np.minimum) -> np.ndarray:
    """Grey erosion (np.minimum) or dilation (np.maximum) by a (2r+1) square, separably; the picture's own
    edge is not an edge of the garment."""
    padded = np.pad(alpha, radius, mode='edge')
    height, width = alpha.shape
    rows = padded[:, radius:radius + width].copy()
    for shift in range(-radius, radius + 1):
        if shift:
            take(rows, padded[:, radius + shift:radius + shift + width], out=rows)
    out = rows[radius:radius + height].copy()
    for shift in range(-radius, radius + 1):
        if shift:
            take(out, rows[radius + shift:radius + shift + height], out=out)
    return out


def _eat_halo(alpha: np.ndarray, radius: int) -> np.ndarray:
    seen = alpha > ALPHA_SEEN
    total = int(seen.sum())
    while radius >= 1:
        eroded = _morph(alpha, radius)
        if (eroded > ALPHA_SEEN).sum() >= total * HALO_KEEPS:
            break
        radius //= 2
    else:
        return alpha
    feathered = np.asarray(Image.fromarray(eroded).filter(ImageFilter.GaussianBlur(FEATHER)))
    # Inwards only: outside the eroded garment stays transparent, its floor-coloured pixels never come back.
    out = np.minimum(feathered, eroded)
    # Parts thinner than the erosion (a strap, a stiletto, a chain) would vanish whole: a long piece of what the
    # opening of the mask loses is kept as it was, with the edge of the garment under where it joins. Short
    # pieces are shreds of the halo and go.
    opened = _morph(((eroded > ALPHA_SEEN) * np.uint8(255)).astype(np.uint8), radius, np.maximum) > 0
    thin = seen & ~opened
    if thin.any():
        from scipy import ndimage
        labels, count = ndimage.label(thin, structure=np.ones((3, 3), bool))
        long_enough = max(THIN_LONG * max(alpha.shape), 6 * radius)
        keep = np.zeros(count + 1, bool)
        for index, piece in enumerate(ndimage.find_objects(labels), start=1):
            if piece is not None and max(piece[0].stop - piece[0].start, piece[1].stop - piece[1].start) >= long_enough:
                keep[index] = True
        if keep.any():
            kept = keep[labels]
            out = np.where((_morph(kept.view(np.uint8), radius + 1, np.maximum) > 0) & seen, alpha, out)
    return out


def _sample(field, scale, ys, xs):
    height, width = field.shape[:2]
    return field[np.minimum((ys * scale).astype(np.int32), height - 1), np.minimum((xs * scale).astype(np.int32), width - 1)]


def _clean_edge_colour(array: np.ndarray, radius: int):
    """Edge pixels of an RGBA array take the colour of the solid garment next to them (in place): no floor
    tint, and no dark rim where the cut-out was premultiplied (rembg's naive_cutout darkens the soft edge by
    its alpha). Transparent pixels turn black, which also makes the PNG smaller."""
    alpha = array[..., 3]
    solid = alpha == 255
    ys, xs = np.nonzero((alpha - np.uint8(1)) < 254)
    if ys.size and solid.any():
        # The mean colour of the solid garment around every point: premultiplied, shrunk, blurred and divided
        # back, all in PIL; the alpha of the result says how much solid garment was near.
        height, width = alpha.shape
        scale = min(1.0, FIELD_SIDE / max(height, width))
        field = Image.fromarray(array, 'RGBA')
        field.putalpha(Image.fromarray(solid.view(np.uint8) * np.uint8(255)))
        field = field.convert('RGBa')
        if scale < 1.0:
            field = field.resize((max(1, round(width * scale)), max(1, round(height * scale))), Image.Resampling.BOX)
        field = np.asarray(field.filter(ImageFilter.GaussianBlur(max(1.0, (radius + 4) * scale))).convert('RGBA'))
        near = _sample(field, scale, ys, xs)
        known = near[:, 3] > 4
        array[ys[known], xs[known], :3] = near[known, :3]
    # Whole pixels at once (as one 32-bit word each): far quicker than per channel.
    array.reshape(-1, 4).view(np.uint32)[(alpha == 0).reshape(-1)] = 0


def lean_of(alpha: Image.Image):
    """(degrees to turn counter-clockwise to stand the shape upright, eigenvalue ratio, bbox aspect) of a mask.

    The principal axis from the second central moments is brought to the nearest of vertical / horizontal,
    so a wide garment (shorts, a jacket with its sleeves spread) is levelled rather than stood on end.
    """
    mask = np.asarray(_small(alpha, ANGLE_SIDE)) > 127
    ys, xs = np.nonzero(mask)
    if xs.size < 32:
        return 0.0, 1.0, 1.0
    width, height = xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
    aspect = max(width, height) / max(1, min(width, height))
    dx, dy = xs - xs.mean(), ys - ys.mean()
    mu20, mu02, mu11 = float((dx * dx).mean()), float((dy * dy).mean()), float((dx * dy).mean())
    spread = math.hypot((mu20 - mu02) / 2, mu11)
    major, minor = (mu20 + mu02) / 2 + spread, (mu20 + mu02) / 2 - spread
    ratio = major / max(minor, 1e-6)
    # The major axis, in image coordinates (y down), from the x axis; on screen it leans the other way.
    theta = math.degrees(0.5 * math.atan2(2 * mu11, mu20 - mu02))
    # Its angle from the nearest axis, as seen on screen (counter-clockwise positive).
    lean = ((-theta + 45) % 90) - 45
    return -lean, ratio, aspect


def _small(alpha: Image.Image, side: int) -> Image.Image:
    if max(alpha.size) <= side:
        return alpha
    scale = side / max(alpha.size)
    return alpha.resize((max(1, round(alpha.width * scale)), max(1, round(alpha.height * scale))), Image.Resampling.BILINEAR)


def _mirror_score(small: Image.Image, angle: float) -> float:
    """IoU of the mask turned by `angle` (counter-clockwise) and its mirror image about its vertical centre line."""
    mask = np.asarray(small.rotate(angle, Image.Resampling.BILINEAR, expand=True)) > 127
    columns = mask.sum(axis=0)
    total = columns.sum()
    if not total:
        return 0.0
    width = mask.shape[1]
    shift = int(round(2 * float((columns * np.arange(width)).sum()) / total - (width - 1)))
    if abs(shift) >= width:
        return 0.0
    mirrored = np.zeros_like(mask)
    flipped = mask[:, ::-1]
    if shift >= 0:
        mirrored[:, shift:] = flipped[:, :width - shift]
    else:
        mirrored[:, :width + shift] = flipped[:, -shift:]
    return float((mask & mirrored).sum()) / max(1, int((mask | mirrored).sum()))


def symmetry_of(alpha: Image.Image):
    """(degrees to turn counter-clockwise for the most mirror-symmetric mask, its score, the score unturned).

    Searched a little past MAX_LEAN, so a garment leaning beyond it is not pulled back to the edge of the range.
    """
    small = _small(alpha, SYMMETRY_SIDE)
    reach = int(MAX_LEAN) + 4
    coarse = max((_mirror_score(small, angle), angle) for angle in range(-reach, reach + 1, 2))
    best = max((_mirror_score(small, coarse[1] + step / 4), coarse[1] + step / 4) for step in range(-8, 9))
    return best[1], best[0], _mirror_score(small, 0)


def straighten_angle(alpha: Image.Image) -> float:
    """Degrees to turn a garment's mask counter-clockwise to stand it upright; 0 to leave it as it is."""
    angle, score, unturned = symmetry_of(alpha)
    if score >= SYMMETRIC:
        if score - unturned < SYMMETRY_GAIN:
            return 0.0
    else:
        angle, ratio, aspect = lean_of(alpha)
        if aspect < MIN_ASPECT and ratio < MIN_EIGEN_RATIO:
            return 0.0
    return angle if MIN_LEAN <= abs(angle) <= MAX_LEAN else 0.0


def tidy_cutout(rgba: Image.Image, category: str = ''):
    """(tidied RGBA, meta) for a garment cut-out; on anything odd, (the input, meta with tidied False).

    meta: w, h (the returned picture), fill (mean opacity of the picture, 3 decimals), rotatedDeg (degrees the
    garment was turned counter-clockwise, 0 when not), tidied.
    """
    try:
        return _tidy(rgba, category)
    except Exception as exc:
        print(f"Cut-out not tidied: {type(exc).__name__}: {str(exc)[:120]}", flush=True)
        return _untidied(rgba)


def _tidy(rgba: Image.Image, category: str):
    if not isinstance(rgba, Image.Image) or min(rgba.size) < MIN_SIDE or 'A' not in rgba.getbands():
        return _untidied(rgba)
    image = rgba if rgba.mode == 'RGBA' else rgba.convert('RGBA')
    alpha = image.getchannel('A')
    low, _ = alpha.getextrema()
    if low > ALPHA_SEEN:
        # Nothing around it is transparent: not a cut-out.
        return _untidied(rgba)
    box = _seen(alpha).getbbox()
    if box is None:
        return _untidied(rgba)
    radius = halo_radius(max(box[2] - box[0], box[3] - box[1]))
    pad = radius + 2
    work = image.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(image.width, box[2] + pad), min(image.height, box[3] + pad)))
    array = np.array(work)
    if int((array[..., 3] > ALPHA_SEEN).sum()) < MIN_PIXELS:
        return _untidied(rgba)
    array[..., 3] = _eat_halo(array[..., 3], radius)
    _clean_edge_colour(array, radius)
    work = Image.fromarray(array, 'RGBA')

    rotated = 0.0
    if straightens(category):
        lean = straighten_angle(work.getchannel('A'))
        if lean:
            rotated = round(lean, 2)
            # Premultiplied, so the transparent fill does not darken the edge.
            work = work.convert('RGBa').rotate(lean, Image.Resampling.BICUBIC, expand=True).convert('RGBA')

    box = _seen(work.getchannel('A')).getbbox()
    if box is None:
        return _untidied(rgba)
    # Out of the picture's bounds the crop is transparent: the margin is the same on every side.
    tidied = work.crop(_with_margin(box))
    return tidied, _meta(tidied, rotated, True)
