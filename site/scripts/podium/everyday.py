"""Image sources for the site5 round (local work only, no fal calls): an everyday site, not a fashion show.

<python with Pillow, NumPy, SciPy, onnxruntime> everyday.py [hero frames today app]   (all when no argument)

hero    the two opening photographs, re-cropped tighter from podium-assets/raw2/hero-B-*-nbp*.jpg, the audience and
        the photographers' flashes pressed down into the dark (her figure, found by U^2-Net, is left alone)
frames  «До» and «После» (and the three looks of «3 образа на сегодня») from the pixel-aligned looks/*-full.jpg with
        ONE geometry and ONE treatment: the same crop box, the same scale, the same tone, the same grain
today   the garments of the three boards, tidied with the server's cutout_tidy (as the app's board does)
app     the app's own screenshots (390x844 @2x, app-shots-2026-12/v2), copied as they are

Writes into site/src/assets/.
"""
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

sys.path.insert(0, '/root/ai-stylist-mobile/ai-server')
from cutout_tidy import tidy_cutout  # noqa: E402

KEEP = Path('/root/ai-stylist-keep')
RAW2 = KEEP / 'podium-assets/raw2'
LOOKS = KEEP / 'redesign-assets/looks'
GARMENTS = KEEP / 'redesign-assets/garments'
SHOTS = KEEP / 'app-shots-2026-12'
OUT = Path(__file__).resolve().parents[2] / 'src/assets'
LANCZOS = Image.Resampling.LANCZOS


def save(im, rel, **kw):
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    im.save(p, **kw)
    print('wrote', rel, im.size, flush=True)


def grain(shape, amount, seed):
    rng = np.random.default_rng(seed)
    n = rng.normal(0, 1, shape).astype(np.float32)
    n = np.asarray(Image.fromarray(((n * 0.18 + 0.5).clip(0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.5)), np.float32) / 255 - 0.5
    return n * amount * 5


# ---------------------------------------------------------------- hero: tighter, the room pressed into the dark

_sess = None


def u2(im):
    """U^2-Net saliency (the person), 0..1, at the image's size."""
    global _sess
    if _sess is None:
        import onnxruntime as ort
        _sess = ort.InferenceSession('/root/.u2net/u2net.onnx', providers=['CPUExecutionProvider'])
    x = np.asarray(im.convert('RGB').resize((320, 320), LANCZOS), np.float32) / 255
    x = (x / max(x.max(), 1e-6) - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    out = _sess.run(None, {_sess.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0, 0]
    out = (out - out.min()) / max(out.max() - out.min(), 1e-6)
    return np.asarray(Image.fromarray((out * 255).astype(np.uint8)).resize(im.size, Image.Resampling.BILINEAR), np.float32) / 255


def neutral_shadows(a, k=0.85):
    lum = a.mean(-1)
    dark = lum < 0.12
    cast = a[dark].mean(0) - a[dark].mean()
    w = np.clip(1 - lum / 0.25, 0, 1)[..., None] * k
    return np.clip(a - cast * w, 0, 1)


def quiet_room(im, out_size, seed):
    """Her figure as it is; around her the audience and the flashes go down into a soft near-black."""
    a = np.asarray(im.convert('RGB'), np.float32) / 255
    a = neutral_shadows(a)
    small = im.resize((im.width // 4, im.height // 4), LANCZOS)
    m = u2(small)
    fig = m > 0.5
    lab, n = ndi.label(fig)
    if n:
        sizes = ndi.sum(np.ones_like(m), lab, range(1, n + 1))
        fig = lab == (int(np.argmax(sizes)) + 1)
    fig = ndi.binary_fill_holes(ndi.binary_dilation(fig, iterations=6))
    soft = ndi.gaussian_filter(fig.astype(np.float32), 5)
    keep = np.asarray(Image.fromarray((soft * 255).astype(np.uint8)).resize(im.size, Image.Resampling.BILINEAR), np.float32)[..., None] / 255
    # the room: small bright things (flashes, lit faces, phones) are opened away at a quarter of the size, then
    # everything brighter than a deep shadow is pressed toward it
    q = (im.width // 4, im.height // 4)
    lum_q = np.asarray(Image.fromarray((a.max(-1) * 255).astype(np.uint8)).resize(q, LANCZOS), np.float32) / 255
    opened = ndi.grey_opening(lum_q, size=(max(9, q[0] // 40),) * 2)
    opened = ndi.gaussian_filter(opened, 6)
    ratio = np.clip((opened + 0.004) / (ndi.gaussian_filter(lum_q, 1.5) + 0.004), 0, 1)
    ratio = np.asarray(Image.fromarray((ratio * 255).astype(np.uint8)).resize(im.size, Image.Resampling.BILINEAR), np.float32)[..., None] / 255
    room = a * ratio
    lum = room.max(-1, keepdims=True)
    t = 0.03
    room = room * np.where(lum > t, (t + (lum - t) * 0.1) / np.maximum(lum, 1e-4), 1.0) * 0.8
    a = a * keep + room * (1 - keep)
    # the warm grade of v4 (soft toe, slight warmth), the same fine grain
    a[..., 0] *= 1.03
    a[..., 2] *= 1 - 0.024
    a = np.clip(a, 0, 1)
    a = np.clip(a - 0.012 * np.exp(-a / 0.02), 0, 1) ** 1.03
    img = Image.fromarray((a * 255).astype(np.uint8)).resize(out_size, LANCZOS)
    b = np.asarray(img, np.float32) / 255
    b = np.clip(b + grain(b.shape[:2], 0.009, seed)[..., None], 0, 1)
    return Image.fromarray((b * 255).astype(np.uint8))


def hero():
    # wide: 5504x3072 -> 84 % of the width (11 %..95 %), from the top, 16:9: she is larger and stays at 69 % of
    # the width, clear of the headline
    L = Image.open(RAW2 / 'hero-B-l-nbp.jpg').convert('RGB')
    x0, x1 = int(L.width * 0.11), int(L.width * 0.95)
    L = L.crop((x0, 0, x1, round((x1 - x0) * 9 / 16)))
    save(quiet_room(L, (2880, 1620), 11), 'podium/hero/hero-l.jpg', quality=86, optimize=True, progressive=True)
    # tall: 1760x3129 around her (v4: 2000x3556), from a little below the top
    P = Image.open(RAW2 / 'hero-B-p-nbp2.jpg').convert('RGB')
    w = 1760
    h = round(w * 16 / 9)
    cx = 1597
    P = P.crop((cx - w // 2, 90, cx + w // 2, 90 + h))
    save(quiet_room(P, (1620, 2880), 12), 'podium/hero/hero-p.jpg', quality=86, optimize=True, progressive=True)


# ---------------------------------------------------------------- frames: one geometry, one treatment for every look

FRAME = (900, 1200)


def _backdrop_field(a, deg=4):
    """the backdrop's light, smooth over the whole frame: a degree-4 polynomial in x and y fitted (per channel) to
    the backdrop pixels; the person and her shadow are left out by their distance from the per-row backdrop colour"""
    H, W = a.shape[:2]
    bg = np.median(np.concatenate([a[:, :30], a[:, -30:]], 1), 1, keepdims=True)
    person = ndi.binary_dilation(np.abs(a - bg).max(-1) > 0.06, iterations=10)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    X, Y = xx / W - 0.5, yy / H - 0.5
    terms = [X ** i * Y ** j for i in range(deg + 1) for j in range(deg + 1 - i)]
    M = np.stack([t[~person][::7] for t in terms], 1)
    full = np.stack([t.ravel() for t in terms], 1)
    out = np.empty_like(a)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(M, a[..., c][~person][::7], rcond=None)
        out[..., c] = (full @ coef).reshape(H, W)
    return np.clip(out, 0.05, 1)


_REF = None


def look_frame(name):
    """looks/<name>-full.jpg (1536x2048, every look pixel-aligned with the base) -> 900x1200: the whole frame scaled
    by the same factor (no crop, no shift), the backdrop's light matched to the base photo's (a smooth gain field, so
    the grey does not change at the slider's line), the same soft vignette, the same grain (same seed)."""
    global _REF
    src = Image.open(LOOKS / f'{name}-full.jpg').convert('RGB')
    assert src.size == (1536, 2048), src.size
    a = np.asarray(src.resize(FRAME, LANCZOS), np.float32) / 255
    field = _backdrop_field(a)
    if _REF is None:
        _REF = field if name == 'base' else _backdrop_field(np.asarray(Image.open(LOOKS / 'base-full.jpg').convert('RGB').resize(FRAME, LANCZOS), np.float32) / 255)
    a = np.clip(a * (_REF / np.maximum(field, 1e-3)), 0, 1)
    H, W = a.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.sqrt(((xx - W * 0.5) / (W * 0.75)) ** 2 + ((yy - H * 0.42) / (H * 0.8)) ** 2)
    vig = 1 - 0.16 * np.clip(r - 0.35, 0, 1) ** 1.6
    a = a * vig[..., None]
    a = np.clip(a + grain((H, W), 0.006, 5)[..., None], 0, 1)
    return Image.fromarray((a * 255).astype(np.uint8))


def frames():
    for name, rel in [('base', 'podium/frames/before.jpg'), ('emerald', 'podium/frames/after.jpg'),
                      ('blazer', 'podium/today/look-blazer.jpg'), ('cobalt', 'podium/today/look-cobalt.jpg')]:
        save(look_frame(name), rel, quality=88, optimize=True, progressive=True)


# ---------------------------------------------------------------- today: the boards' garments, tidied as in the app

TODAY = {
    'blazer-butter': 'Верхняя одежда', 'jeans-blue': 'Низ', 'heels-black': 'Обувь',
    'blouse-cobalt': 'Верх', 'skirt-white': 'Низ', 'sandals-gold': 'Обувь',
    'dress-emerald': 'Платья', 'bag-black': 'Сумки',
}


def today():
    for name, section in TODAY.items():
        im = Image.open(GARMENTS / f'{name}.png').convert('RGBA')
        tidy, meta = tidy_cutout(im, section)
        tidy.thumbnail((720, 720), LANCZOS)
        save(tidy, f'podium/today/{name}.webp', quality=90, method=6)
        print('   ', name, meta)


# ---------------------------------------------------------------- app: the app's own screens, as they are

APP = {  # v2: one seeded account, every title, picture and thumbnail of the same look (app-shots-2026-12/v2/tools)
    'v2/01-home-obraz-dnya-emerald.png': 'home.png',     # «Образ дня»: the look already on her photo
    'v2/03-wardrobe-stage-blouse.png': 'wardrobe.png',
    'v2/05-tryon-result-emerald.png': 'result.png',
    'v2/06-looks-favourites.png': 'looks.png',
}


def app():
    for src, dst in APP.items():
        p = OUT / 'app' / dst
        p.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(SHOTS / src, p)
        print('copied', src, '->', f'app/{dst}', Image.open(p).size)


if __name__ == '__main__':
    for st in sys.argv[1:] or ['hero', 'frames', 'today', 'app']:
        globals()[st]()
