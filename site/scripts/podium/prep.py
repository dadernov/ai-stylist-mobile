"""Image sources for the v4 «Подиум» site (local work only, no fal calls). Superseded in round site5 by everyday.py
for hero and frames; the how, lineup and stage404 outputs are no longer used. Kept for the record (finale still is).

<python with Pillow, NumPy> prep.py [hero how frames lineup finale stage404]   (all when no argument)

Writes into site/src/assets/podium/. Uses the spike's relighting tools (studio.py) on the approved AI-made looks and
garment cut-outs, and crops and grades the two runway photographs generated for the site on 2026-11-16
(podium-assets/raw2/hero-B-*-nbp*.jpg; no eye repair needed). eyes.py stays for the older photographs.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import studio
from studio import load, clean_alpha, relight, stage, place, finish, radial, figure
import eyes

RAW = Path('/root/ai-stylist-keep/podium-assets/raw')
RAW2 = Path('/root/ai-stylist-keep/podium-assets/raw2')
OUT = Path(__file__).resolve().parents[2] / 'src/assets/podium'
LANCZOS = Image.Resampling.LANCZOS
RNG = np.random.default_rng(11)


def save_jpg(im, rel, q=86):
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    im.convert('RGB').save(p, quality=q, optimize=True, progressive=True)
    print('wrote', rel, im.size, flush=True)


def save_png(im, rel):
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    im.save(p, optimize=True)
    print('wrote', rel, im.size, flush=True)


def grade(im, warm=0.04, grain=0.012):
    a = np.asarray(im.convert('RGB'), np.float32) / 255
    a[..., 0] *= 1.0 + warm
    a[..., 2] *= 1.0 - warm * 0.8
    # a soft toe instead of a black clip: the dark haze keeps its gradient (no contour where it meets black)
    a = np.clip(a, 0, 1)
    a = a - 0.012 * np.exp(-a / 0.02) ** 1.0
    a = np.clip(a, 0, 1) ** 1.03
    n = RNG.normal(0, 1, a.shape[:2]).astype(np.float32)
    n = np.asarray(Image.fromarray(((n * 0.18 + 0.5).clip(0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.5)), np.float32) / 255 - 0.5
    a = np.clip(a + n[..., None] * grain * 5, 0, 1)
    return Image.fromarray((a * 255).astype(np.uint8))


# ---------------------------------------------------------------- 1. the opening: the two runway photographs

def neutral_shadows(im, k=0.85):
    """Pull the colour cast out of the near-blacks (the runway's purple haze) and leave the lit figure alone."""
    a = np.asarray(im.convert('RGB'), np.float32) / 255
    lum = a.mean(-1)
    dark = lum < 0.12
    cast = a[dark].mean(0) - a[dark].mean()
    w = np.clip(1 - lum / 0.25, 0, 1)[..., None] * k
    return Image.fromarray((np.clip(a - cast * w, 0, 1) * 255).astype(np.uint8))


def hero():
    # wide: the whole 5504x3072 frame, head to knee; she stands at about 69 % of the width, right of the headline
    L = Image.open(RAW2 / 'hero-B-l-nbp.jpg').convert('RGB')
    save_jpg(grade(neutral_shadows(L).resize((2880, 1620), LANCZOS), 0.03, 0.009), 'hero/hero-l.jpg', 86)
    # tall: 2000x3556 around her from the 3072x5504 frame (head to below the knee)
    P = Image.open(RAW2 / 'hero-B-p-nbp2.jpg').convert('RGB').crop((597, 0, 2597, 3556))
    save_jpg(grade(neutral_shadows(P).resize((1620, 2880), LANCZOS), 0.03, 0.009), 'hero/hero-p.jpg', 86)


# ---------------------------------------------------------------- 2. how it works: a runway in perspective + three exits

def runway(W, H, vp, far_y, far_half, near_half, spots, lines=0.22):
    """Black stage, a glossy runway converging to vp, light pools at the given feet points (x, y, size)."""
    img = stage(W, H, 'dark', H, [], haze=False)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    t = np.clip((yy - far_y) / (H - far_y), 0, 1)
    half = far_half + (near_half - far_half) * t
    inside = (yy >= far_y) & (np.abs(xx - vp[0]) <= half)
    # the runway surface: a touch lighter, brighter toward the far end where the light falls
    fade = np.clip(t / 0.22, 0, 1) ** 1.5
    surf = (0.022 + 0.03 * (1 - t) ** 2) * fade
    img = np.where(inside[..., None], img + surf[..., None], img)
    # edge lines catching the light, fading into the distance
    for side in (-1, 1):
        ex = vp[0] + side * half
        d = np.abs(xx - ex)
        line = np.clip(1 - d / (0.9 + 1.6 * t), 0, 1) * (yy >= far_y) * (0.15 + 0.85 * t) * fade * lines
        img += line[..., None] * np.array([0.92, 0.92, 0.95])
    for (x, y, s) in spots:
        img += radial(W, H, x, y, s * 0.55, s * 0.09, 1.6)[..., None] * 0.55
        img += radial(W, H, x, y - s * 0.55, s * 0.9, s * 1.1, 2.2)[..., None] * 0.06
    # a faint cone of light from above onto the nearest exit
    x, y, s = spots[-1]
    tt = np.clip(yy / max(y, 1), 0, 1)
    halfc = s * 0.12 + (s * 0.55 - s * 0.12) * tt
    cone = np.clip(1 - np.abs(xx - x) / halfc, 0, 1) ** 1.8 * (0.25 + 0.75 * tt) * (yy < y)
    img += cone[..., None] * 0.07
    return finish(img, 'dark', grain=0.014)


def exit_sprite(src, H, garment=False, refl=0.28, refl_len=0.3):
    g = clean_alpha(load(src), erode=1)
    g = relight(g, 'dark', fall=0.38 if garment else 0.5, rim=0.25, rimlight=0.55 if garment else 0.7)
    s = H / g.height
    g = g.resize((max(1, int(g.width * s)), H), LANCZOS)
    w = g.width
    L = int(H * refl_len)
    pad = int(w * 0.25)
    canvas = Image.new('RGBA', (w + 2 * pad, H + L), (0, 0, 0, 0))
    r = g.transpose(Image.FLIP_TOP_BOTTOM).crop((0, 0, w, L))
    ra = np.asarray(r, np.float32)
    ra[..., 3] *= ((1 - np.linspace(0, 1, L)) ** 1.8 * refl)[:, None]
    ra[..., :3] *= 0.55
    canvas.alpha_composite(Image.fromarray(ra.astype(np.uint8), 'RGBA').filter(ImageFilter.GaussianBlur(2)), (pad, H))
    canvas.alpha_composite(g, (pad, 0))
    return canvas


def how():
    # desktop: 1440x900 design, drawn at 1.5x; mobile: 390x844 design, drawn at 2x
    k = 1.5
    D = {'vp': (780, 300), 'far_y': 300, 'far_half': 60, 'near_half': 600,
         'you': (640, 480, 236), 'dress': (770, 610, 300), 'look': (1010, 880, 800)}
    W, H = int(1440 * k), int(900 * k)
    spots = [(D[n][0] * k, D[n][1] * k, D[n][2] * k * 0.55) for n in ('you', 'dress', 'look')]
    save_jpg(runway(W, H, (D['vp'][0] * k, D['vp'][1] * k), D['far_y'] * k, D['far_half'] * k, D['near_half'] * k, spots), 'how/stage-d.jpg', 84)
    k = 2
    M = {'vp': (195, 120), 'far_y': 120, 'far_half': 20, 'near_half': 300,
         'you': (90, 300, 130), 'dress': (305, 380, 170), 'look': (205, 680, 470)}
    W, H = int(390 * k), int(700 * k)
    spots = [(M[n][0] * k, M[n][1] * k, M[n][2] * k * 0.55) for n in ('you', 'dress', 'look')]
    save_jpg(runway(W, H, (M['vp'][0] * k, M['vp'][1] * k), M['far_y'] * k, M['far_half'] * k, M['near_half'] * k, spots), 'how/stage-m.jpg', 84)
    for name, src, h, garment in (('you', 'base', 520, False), ('dress', 'dress-emerald', 560, True), ('look', 'emerald', 1300, False)):
        sp = exit_sprite(src, h, garment)
        save_png(sp, f'how/{name}.png')
        print('  ', name, 'figure height', h, 'canvas', sp.size, 'feet at', h / sp.height)


# ---------------------------------------------------------------- 3. the same you: two frames lit by the flash

def flash_frame(src, W=900, H=1200):
    fl = int(H * 0.93)
    img = stage(W, H, 'dark', fl, [(W * 0.5, W * 0.25, W * 1.05, 0.05)])
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    flash = radial(W, H, W * 0.44, H * 0.38, W * 1.25, H * 0.9, 1.25) * 0.34
    flash = flash * np.where(yy < fl, 1.0, 0.6)
    img = img + flash[..., None] * np.array([0.98, 0.98, 1.0])
    fig = figure(src, 'dark', fall=0.2, rim=0.16, contrast=1.05, rimlight=0.3)
    fa = np.asarray(fig, np.float32)
    fa[..., :3] = np.clip(fa[..., :3] * 1.08 + 6, 0, 255)
    fig = Image.fromarray(fa.astype(np.uint8), 'RGBA')
    fh = int(H * 0.84)
    img, (f, x0, y0) = place(img, fig, int(W * 0.5), fl, fh, 'dark', refl=0.26, refl_len=0.12, paste=False)
    # the hard shadow an on-camera flash throws on the backdrop (right and slightly up)
    a = f.split()[-1]
    sh = a.resize((int(a.width * 1.04), int(a.height * 1.04)), LANCZOS).filter(ImageFilter.GaussianBlur(4))
    layer = Image.new('L', (W, H), 0)
    layer.paste(sh, (x0 + int(W * 0.06), y0 - int(H * 0.02)))
    sa = np.asarray(layer, np.float32) / 255 * (yy < fl - 3) * np.clip((fl - yy) / 50, 0, 1)
    img = img * (1 - 0.72 * sa * np.clip(flash / 0.2, 0, 1))[..., None]
    fa = np.asarray(f, np.float32) / 255
    studio._blend(img, fa[..., :3], fa[..., 3], x0, y0)
    return finish(img, 'dark', grain=0.016)


def frames():
    save_jpg(flash_frame('base'), 'frames/before.jpg', 86)
    save_jpg(flash_frame('emerald'), 'frames/after.jpg', 86)


# ---------------------------------------------------------------- 4. today's line-up: outfits standing in their own light

# (piece, top, height, x shift, all as shares of the column height); drawn back to front
OUTFITS = {
    # 01: a printed silk blouse under a pinstripe waistcoat, a cobalt pleated skirt, black heels, the burgundy bag
    'meeting': [('skirt-cobalt', 0.35, 0.47, 0.0), ('blouse-print', 0.0, 0.40, 0.0), ('vest-pinstripe', 0.075, 0.30, 0.0),
                ('heels-black', 0.875, 0.095, 0.02), ('bag-burgundy', 0.55, 0.17, 0.2)],
    # 02: a camel overcoat open over a red cable knit and charcoal wide trousers, chunky boots, the tartan scarf
    'office': [('coat-camel', 0.0, 0.74, 0.0), ('trousers-wide', 0.255, 0.61, 0.0), ('knit-red', 0.075, 0.245, 0.0),
               ('boots-chunky', 0.855, 0.13, 0.0), ('scarf-check', 0.40, 0.2, -0.2)],
    # 03: a black leather trench with the red midi dress, the gold-buckle belt and black heels at its feet
    'evening': [('trench-black', 0.0, 0.76, -0.085), ('dress-red', 0.05, 0.72, 0.075), ('belt-gold', 0.81, 0.055, -0.13),
                ('heels-black', 0.875, 0.095, 0.1)],
}


def outfit_sprite(name, Hc=900, refl=0.22, refl_len=0.16):
    parts = []
    for src, top, hr, xs in OUTFITS[name]:
        g = clean_alpha(load(src), erode=1)
        g = relight(g, 'dark', fall=0.3, rim=0.22, rimlight=0.45)
        h = int(Hc * hr)
        g = g.resize((max(1, int(g.width * h / g.height)), h), LANCZOS)
        parts.append((g, int(Hc * top), xs))
    Wc = int(Hc * 0.66)  # one width for every outfit: the three stand at the same scale
    col = Image.new('RGBA', (Wc, Hc), (0, 0, 0, 0))
    for g, top, xs in parts:
        col.alpha_composite(g, (int((Wc - g.width) / 2 + xs * Hc), top))
    bb = col.split()[-1].getbbox()
    col = col.crop((0, 0, Wc, bb[3]))
    L = int(Hc * refl_len)
    canvas = Image.new('RGBA', (Wc, col.height + L), (0, 0, 0, 0))
    # the pool of light on the floor, drawn as light (an alpha ellipse of near-white)
    ph = int(Hc * 0.06)
    pool = radial(Wc, ph * 2, Wc / 2, ph, Wc * 0.46, ph * 0.9, 1.5)
    pa = (pool * 0.30 * 255).astype(np.uint8)
    pl = Image.fromarray(np.dstack([np.full_like(pa, 236), np.full_like(pa, 234), np.full_like(pa, 230), pa]), 'RGBA').filter(ImageFilter.GaussianBlur(3))
    canvas.alpha_composite(pl, (0, col.height - ph))
    r = col.transpose(Image.FLIP_TOP_BOTTOM).crop((0, 0, Wc, L))
    ra = np.asarray(r, np.float32)
    ra[..., 3] *= ((1 - np.linspace(0, 1, L)) ** 1.6 * refl)[:, None]
    ra[..., :3] *= 0.6
    canvas.alpha_composite(Image.fromarray(ra.astype(np.uint8), 'RGBA').filter(ImageFilter.GaussianBlur(1.4)), (0, col.height + 4))
    canvas.alpha_composite(col, (0, 0))
    return canvas


def lineup():
    for n in OUTFITS:
        sp = outfit_sprite(n)
        save_png(sp, f'lineup/{n}.png')


# ---------------------------------------------------------------- 8. the finale: everyone out in the white studio

def finale_image(W, H, order, fig_h_rel=0.78, floor_rel=0.86, spread=None):
    fl = int(H * floor_rel)
    spots = []
    n = len(order)
    xs = spread or [W * (0.5 + (i - (n - 1) / 2) * 0.17) for i in range(n)]
    for x in xs:
        spots.append((x, 0, W * 0.16, 0.3))
    img = stage(W, H, 'light', fl, spots)
    # the centre one a step ahead (bigger, lower)
    for i, (src, x) in enumerate(zip(order, xs)):
        ahead = 1.0 if i == n // 2 else 0.9
        fig = clean_alpha(load(src), erode=1)
        img = place(img, fig, int(x), int(fl + (H * 0.04 if ahead == 1.0 else 0)), int(H * fig_h_rel * ahead), 'light', refl=0.0, cast=(0.55, 0.32))
    return finish(img, 'light', grain=0.008)


def finale():
    W, H = 2400, 1200
    order = ['red', 'emerald', 'cobalt']
    save_jpg(finale_image(W, H, order, fig_h_rel=0.84, spread=[W * x for x in (0.31, 0.5, 0.69)]), 'finale/finale-l.jpg', 86)
    W, H = 1080, 1350
    save_jpg(finale_image(W, H, ['red', 'emerald', 'cobalt'], fig_h_rel=0.72, spread=[W * x for x in (0.2, 0.5, 0.8)]), 'finale/finale-p.jpg', 86)


# ---------------------------------------------------------------- 404: the stage with nobody on it

def stage404():
    W, H = 1600, 1200
    fl = int(H * 0.8)
    img = stage(W, H, 'dark', fl, [(W * 0.62, W * 0.08, W * 0.34, 0.11)])
    save_jpg(finish(img, 'dark', grain=0.014, bloom=0.15), 'stage/empty.jpg', 84)


if __name__ == '__main__':
    for st in sys.argv[1:] or ['hero', 'how', 'frames', 'lineup', 'finale', 'stage404']:
        globals()[st]()
