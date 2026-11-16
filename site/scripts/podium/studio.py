"""Relight approved AI cut-outs into a studio / runway photograph.

python studio.py <job> [<job> ...]  -> mock/img/<job>.jpg
Every job places one or more cut-outs on a black (show) or white (studio) cyclorama with a key light,
a glossy-floor reflection, a contact shadow, light falloff on the figure and film grain on the photo.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

LOOKS = Path('/root/ai-stylist-keep/redesign-assets/looks')
GARM = Path('/root/ai-stylist-keep/redesign-assets/garments')
OUT = Path('/var/tmp/podium-site/img')  # unused by prep.py (it writes to site/src/assets/podium)
OUT.mkdir(parents=True, exist_ok=True)
RNG = np.random.default_rng(7)


GARM2 = Path('/root/ai-stylist-keep/podium-assets/garments2')  # the site2 pass's garments (2026-11-16)


def load(src):
    p = next(d / f'{src}.png' for d in (LOOKS, GARM2, GARM) if (d / f'{src}.png').exists())
    im = Image.open(p).convert('RGBA')
    return im.crop(im.split()[-1].getbbox())


def clean_alpha(im, erode=1):
    r, g, b, a = im.split()
    if erode:
        a = a.filter(ImageFilter.MinFilter(erode * 2 + 1))
    a = a.filter(ImageFilter.GaussianBlur(0.6))
    return Image.merge('RGBA', (r, g, b, a))


def relight(im, mode, key=(-0.35, -0.2), fall=0.55, rim=0.3, contrast=1.14, sat=0.9, rimlight=0.8):
    """Directional key light + form falloff near the silhouette + a contrast curve. key = light direction (x, y)."""
    arr = np.asarray(im, np.float32) / 255.0
    rgb, a = arr[..., :3], arr[..., 3]
    h, w = a.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    yn, xn = yy / h, xx / w - 0.5
    # brightest at the head and the lit side, falling toward the feet and the far side
    light = 1.08 - fall * yn ** 1.35 + key[0] * xn * 0.9
    light = np.clip(light, 0.35, 1.12)
    # volume: darken towards the silhouette (light wraps less at the edges)
    ab = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(max(4, w // 40))), np.float32) / 255
    vol = (1 - rim) + rim * np.clip(ab * 1.6 - 0.3, 0, 1)
    out = rgb * (light * vol)[..., None]
    if mode == 'dark' and rimlight:
        # thin back-light rim on both edges, stronger on the right
        A = Image.fromarray((a * 255).astype(np.uint8))
        d = max(3, w // 90)
        def shifted(dx):
            return np.asarray(A.transform(A.size, Image.AFFINE, (1, 0, dx, 0, 1, 0)), np.float32) / 255
        rr = np.clip(a - shifted(d), 0, 1)
        rl = np.clip(a - shifted(-d), 0, 1)
        rim_m = np.asarray(Image.fromarray(((rr * rimlight + rl * rimlight * 0.45) * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(d * 0.6)), np.float32) / 255
        rim_m *= np.clip(1.15 - yn, 0, 1)
        out = out + rim_m[..., None] * np.array([1.0, 0.97, 0.92]) * (1 - out)
    # cinematic curve
    if mode == 'dark':
        out = np.clip(out, 0, 1) ** contrast
        lum = (out * [0.299, 0.587, 0.114]).sum(-1, keepdims=True)
        out = lum + (out - lum) * sat
    else:
        out = np.clip(out, 0, 1) ** 1.02
    # de-fringe: edge pixels were matted on white
    edge = np.clip(1 - a, 0, 1)
    if mode == 'dark':
        out = out * (1 - 0.55 * edge[..., None] ** 0.5)
    return Image.fromarray(np.dstack([np.clip(out, 0, 1) * 255, a * 255]).astype(np.uint8), 'RGBA')


def radial(w, h, cx, cy, rx, ry, power=2.0):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    return np.clip(1 - d, 0, 1) ** power


def stage(W, H, mode, floor_y, spots, haze=True):
    """Background: cyclorama colour, key-light cones from above, light pools on the floor."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    if mode == 'dark':
        base = np.array([8, 8, 10], np.float32) / 255
        img = np.ones((H, W, 3), np.float32) * base
        for (cx, top_w, bot_w, strength) in spots:
            # a soft cone of light from above, widening to the floor
            t = np.clip(yy / max(floor_y, 1), 0, 1)
            half = top_w / 2 + (bot_w / 2 - top_w / 2) * t
            d = np.abs(xx - cx) / np.maximum(half, 1)
            cone = np.clip(1 - d, 0, 1) ** 1.6 * (0.35 + 0.65 * t) * np.clip(1 - (yy - floor_y) / 90, 0, 1)
            if haze:
                img += cone[..., None] * strength * np.array([0.9, 0.9, 0.92])
            # pool of light on the glossy floor
            pool = radial(W, H, cx, floor_y + bot_w * 0.03, bot_w * 0.75, bot_w * 0.14, 1.7)
            img += pool[..., None] * strength * 3.6
            # the hard edge of the spot on the floor
            d2 = np.sqrt(((xx - cx) / (bot_w * 0.62)) ** 2 + ((yy - floor_y - bot_w * 0.02) / (bot_w * 0.11)) ** 2)
            img += (np.clip((1 - d2) * 5, 0, 1) * (0.55 + 0.45 * np.clip(1 - d2, 0, 1)))[..., None] * strength * 1.3
            # the light also lifts the backdrop behind the subject
            halo = radial(W, H, cx, floor_y * 0.55, bot_w * 0.95, floor_y * 0.62, 1.9)
            img += halo[..., None] * strength * 0.9
        # floor slightly lifted, darkness toward the camera edge
        fl = (yy >= floor_y) * np.clip((yy - floor_y) / 40, 0, 1)
        img += fl[..., None] * 0.012
        vign = radial(W, H, W / 2, H * 0.45, W * 0.95, H * 0.95, 0.6)
        img *= (0.55 + 0.45 * vign)[..., None]
    else:
        # white cyclorama: wall darkens a touch to the top, the floor turns soft and brighter at the horizon
        top = np.array([226, 225, 221], np.float32) / 255
        mid = np.array([243, 242, 239], np.float32) / 255
        flo = np.array([236, 235, 231], np.float32) / 255
        t = np.clip(yy / floor_y, 0, 1)[..., None]
        wall = top + (mid - top) * t ** 0.7
        f = np.clip((yy - floor_y) / (H - floor_y + 1), 0, 1)[..., None]
        horizon = np.exp(-((yy - floor_y) / (H * 0.07)) ** 2)[..., None]
        floor = mid + (flo - mid) * f ** 0.8
        img = np.where((yy < floor_y)[..., None], wall, floor)
        img = img + horizon * 0.012
        for (cx, top_w, bot_w, strength) in spots:
            img += radial(W, H, cx, floor_y * 0.55, bot_w * 1.6, floor_y * 0.9, 1.5)[..., None] * strength * 0.25
        img = img * (0.9 + 0.1 * radial(W, H, W / 2, H * 0.5, W * 1.1, H * 1.0, 0.7))[..., None]
    return img


def place(img, fig, cx, feet_y, fig_h, mode, refl=0.3, shadow=0.7, refl_len=0.45, cast=None, paste=True):
    """Paste a figure (RGBA) standing on the floor line feet_y, with reflection and contact shadow."""
    H, W, _ = img.shape
    s = fig_h / fig.height
    f = fig.resize((max(1, int(fig.width * s)), int(fig_h)), Image.Resampling.LANCZOS)
    fw, fh = f.size
    x0, y0 = int(cx - fw / 2), int(feet_y - fh)
    fa = np.asarray(f, np.float32) / 255
    # contact shadow (soft ellipse at the feet) and, in the studio, a cast shadow
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    foot = radial(W, H, cx, feet_y - 2, fw * 0.42, max(6, fh * 0.018), 1.2)
    if mode == 'dark':
        img *= (1 - shadow * foot)[..., None]
    else:
        img *= (1 - shadow * 0.55 * foot)[..., None]
        img *= (1 - 0.18 * radial(W, H, cx, feet_y, fw * 0.75, fh * 0.05, 1.0))[..., None]
        if cast:
            # silhouette thrown back and to the side on the floor, very soft
            sil = Image.fromarray((fa[..., 3] * 255).astype(np.uint8))
            sh = sil.resize((fw, max(1, int(fh * cast[1]))))
            sh = sh.transform(sh.size, Image.AFFINE, (1, cast[0], -cast[0] * sh.height, 0, 1, 0), Image.Resampling.BILINEAR)
            sh = sh.transpose(Image.FLIP_TOP_BOTTOM).filter(ImageFilter.GaussianBlur(fw * 0.04))
            layer = Image.new('L', (W, H), 0)
            layer.paste(sh, (x0 - int(cast[0] * sh.height), feet_y - sh.height))
            img *= (1 - 0.10 * np.asarray(layer, np.float32)[..., None] / 255)
    # reflection on the glossy floor
    if refl > 0:
        r = f.transpose(Image.FLIP_TOP_BOTTOM)
        ra = np.asarray(r, np.float32) / 255
        L = int(fh * refl_len)
        ra = ra[:L]
        g = (1 - np.linspace(0, 1, L)) ** 1.8 * refl
        rimg = Image.fromarray((ra * 255).astype(np.uint8), 'RGBA').filter(ImageFilter.GaussianBlur(2.2))
        ra = np.asarray(rimg, np.float32) / 255
        alpha = ra[..., 3] * g[:, None]
        tint = 0.55 if mode == 'dark' else 1.0
        _blend(img, ra[..., :3] * tint, alpha, x0, feet_y - 1)
    if not paste:
        return img, (f, x0, y0)
    _blend(img, fa[..., :3], fa[..., 3], x0, y0)
    return img


def _blend(img, rgb, alpha, x0, y0):
    H, W, _ = img.shape
    h, w = alpha.shape
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if xa >= xb or ya >= yb:
        return
    sub_rgb = rgb[ya - y0:yb - y0, xa - x0:xb - x0]
    sub_a = alpha[ya - y0:yb - y0, xa - x0:xb - x0][..., None]
    img[ya:yb, xa:xb] = img[ya:yb, xa:xb] * (1 - sub_a) + sub_rgb * sub_a


def finish(img, mode, grain=0.022, bloom=0.0, flash=None):
    out = np.clip(img, 0, 1)
    if bloom:
        hi = np.clip((out - 0.62) / 0.38, 0, 1)
        b = Image.fromarray((hi * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(18))
        out = np.clip(out + np.asarray(b, np.float32) / 255 * bloom, 0, 1)
    if flash is not None:
        out = np.clip(out + flash[..., None] * (1 - out) * 0.92, 0, 1)
    H, W, _ = out.shape
    n = RNG.normal(0, 1, (H, W)).astype(np.float32)
    n = np.asarray(Image.fromarray(((n * 0.18 + 0.5).clip(0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.55)), np.float32) / 255 - 0.5
    lum_w = 1.0 if mode == 'dark' else 0.5
    out = np.clip(out + n[..., None] * grain * 5 * lum_w * (0.6 + 0.4 * (1 - out)), 0, 1)
    return Image.fromarray((out * 255).astype(np.uint8), 'RGB')


def figure(src, mode, **kw):
    im = clean_alpha(load(src), erode=1)
    return relight(im, mode, **kw)


def save(name, im, q=86):
    im.save(OUT / f'{name}.jpg', quality=q, optimize=True, progressive=True)
    print(name, im.size, flush=True)


# ---------------------------------------------------------------- jobs
PH_W, PH_H = 780, 1688   # phone @2x


def sprite(src, H, mode, refl=0.26, refl_len=0.34, gap=0.035, name=None, **kw):
    """A garment standing in the light: relit cut-out + faded floor reflection (dark) or contact shadow (light), one PNG."""
    g = clean_alpha(load(src), erode=1)
    g = relight(g, 'dark', fall=0.38, rim=0.25, rimlight=0.55, **kw) if mode == 'dark' else g
    s = H / g.height
    g = g.resize((max(1, int(g.width * s)), H), Image.Resampling.LANCZOS)
    w = g.width; gp = int(H * gap); L = int(H * refl_len)
    canvas = Image.new('RGBA', (w + 40, H + gp + L), (0, 0, 0, 0))
    if mode == 'dark':
        r = g.transpose(Image.FLIP_TOP_BOTTOM).crop((0, 0, w, L))
        ra = np.asarray(r, np.float32)
        fade = (1 - np.linspace(0, 1, L)) ** 1.7 * refl
        ra[..., 3] *= fade[:, None]
        ra[..., :3] *= 0.6
        r = Image.fromarray(ra.astype(np.uint8), 'RGBA').filter(ImageFilter.GaussianBlur(1.6))
        canvas.alpha_composite(r, (20, H + gp))
    else:
        # soft contact shadow on the white floor
        sh = np.zeros((L, w + 40), np.float32)
        sh_img = radial(w + 40, L, (w + 40) / 2, 6, w * 0.42, max(8, H * 0.02), 1.3)
        a = (sh_img * 0.34 * 255).astype(np.uint8)
        layer = Image.fromarray(np.dstack([np.full_like(a, 30), np.full_like(a, 28), np.full_like(a, 26), a]), 'RGBA').filter(ImageFilter.GaussianBlur(3))
        canvas.alpha_composite(layer, (0, H + gp - 4))
    canvas.alpha_composite(g, (20, 0))
    nm = name or f'{src}-{mode[0]}'
    (OUT / 'g').mkdir(exist_ok=True)
    canvas.save(OUT / 'g' / f'{nm}.png', optimize=True)
    print('sprite', nm, canvas.size, 'garment', (w, H), flush=True)


def job_sprites():
    for src, H in [('dress-emerald', 860), ('shirt-silk', 640), ('jacket-leather', 640)]:
        sprite(src, H, 'dark'); sprite(src, H, 'light')


def job_stages():
    # wardrobe stage: cone from above onto the floor line at 590pt
    fl = 1130
    img = stage(PH_W, PH_H, 'dark', fl, [(390, 150, 760, 0.075)])
    save('stage-dark', finish(img, 'dark', grain=0.012))
    img = stage(PH_W, PH_H, 'light', fl, [(390, 0, 520, 0.35)])
    save('stage-light', finish(img, 'light', grain=0.010))


def job_tryon():
    fl = 1200
    img = stage(PH_W, PH_H, 'dark', fl, [(390, 190, 720, 0.13)])
    fig = figure('base', 'dark', fall=0.6)
    img = place(img, fig, 392, fl, 1000, 'dark', refl=0.32, refl_len=0.25)
    save('tryon-photo', finish(img, 'dark', bloom=0.2))


def job_result():
    fl = 1390
    img = stage(PH_W, PH_H, 'dark', fl, [(400, 200, 820, 0.09)])
    fig = figure('emerald', 'dark', fall=0.45)
    img, (f, x0, y0) = place(img, fig, 402, fl, 1250, 'dark', refl=0.34, refl_len=0.22, paste=False)
    H, W, _ = img.shape
    save('result-bg', finish(img, 'dark'))
    f.save(OUT / 'result-fig.png', optimize=True)
    print('result-fig at', x0 / 2, y0 / 2, 'size', f.width / 2, f.height / 2)




def thumb(src, box=112, mode='dark'):
    g = clean_alpha(load(src), erode=1)
    if mode == 'dark':
        g = relight(g, 'dark', fall=0.3, rim=0.2, rimlight=0.4)
    g.thumbnail((box, box), Image.Resampling.LANCZOS)
    (OUT / 't').mkdir(exist_ok=True)
    g.save(OUT / 't' / f'{src}.png', optimize=True)


def job_thumbs():
    for s_ in ['dress-emerald', 'bag-black', 'heels-black', 'blazer-butter', 'jeans-blue', 'blouse-cobalt']:
        thumb(s_)
    print('thumbs ok')


# ---------------------------------------------------------------- more jobs




def job_result():
    """Try-on result in the instant after the flash: flash-lit backdrop, hard flash shadow, figure as separate layers."""
    W, H, fl = PH_W, PH_H, 1390
    img = stage(W, H, 'dark', fl, [(400, 200, 820, 0.05)])
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    flash = radial(W, H, 340, 620, 980, 1250, 1.25) * 0.30
    flash = flash * np.where(yy < fl, 1.0, 0.55)
    img = img + flash[..., None] * np.array([0.98, 0.98, 1.0])
    fig = figure('emerald', 'dark', fall=0.22, rim=0.18, contrast=1.06, rimlight=0.35)
    # flash: flat, slightly overexposed
    fa = np.asarray(fig, np.float32)
    fa[..., :3] = np.clip(fa[..., :3] * 1.1 + 6, 0, 255)
    fig = Image.fromarray(fa.astype(np.uint8), 'RGBA')
    img, (f, x0, y0) = place(img, fig, 402, fl, 1250, 'dark', refl=0.34, refl_len=0.2, paste=False)
    # hard shadow thrown on the backdrop by an on-camera flash (falls right and slightly up)
    a = f.split()[-1]
    sh = a.resize((int(a.width * 1.05), int(a.height * 1.05)), Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(5))
    layer = Image.new('L', (W, H), 0)
    layer.paste(sh, (x0 + 46, y0 - 30))
    sa = np.asarray(layer, np.float32) / 255 * (yy < fl - 4)
    sa = sa * np.clip((fl - yy) / 60, 0, 1)
    shadow = np.zeros((H, W, 4), np.uint8)
    shadow[..., 3] = (sa * 0.78 * 255 * np.clip(flash / 0.2, 0, 1)).astype(np.uint8)
    Image.fromarray(shadow, 'RGBA').crop((x0 + 20, max(0, y0 - 40), min(W, x0 + f.width + 120), fl)).save(OUT / 'result-shadow.png', optimize=True)
    print('shadow box', (x0 + 20) / 2, max(0, y0 - 40) / 2)
    save('result-bg', finish(img, 'dark', grain=0.016))
    f.save(OUT / 'result-fig.png', optimize=True)
    print('result-fig at', x0 / 2, y0 / 2, 'size', f.width / 2, f.height / 2)


OUTFITS = {
    # name: [(garment, top_rel, height_rel, x_shift_rel)], drawn in order (later on top)
    'o1': [('jeans-blue', 0.30, 0.64, 0.0), ('heels-black', 0.905, 0.095, 0.02), ('blazer-butter', 0.0, 0.42, 0.0)],
    'o2': [('skirt-white', 0.32, 0.46, 0.0), ('sandals-gold', 0.905, 0.095, 0.0), ('blouse-cobalt', 0.0, 0.40, 0.0)],
    'o3': [('skirt-white', 0.33, 0.45, 0.0), ('heels-black', 0.905, 0.095, 0.02), ('jacket-leather', 0.0, 0.37, 0.0)],
    'o4': [('jeans-blue', 0.30, 0.64, 0.0), ('heels-black', 0.905, 0.095, 0.02), ('shirt-silk', 0.0, 0.40, 0.0)],
}


def outfit(name, Hc=720, mode='dark', refl=0.22, refl_len=0.18):
    parts = []
    for src, top, hr, xs in OUTFITS[name]:
        g = clean_alpha(load(src), erode=1)
        if mode == 'dark':
            g = relight(g, 'dark', fall=0.3, rim=0.22, rimlight=0.45)
        h = int(Hc * hr)
        g = g.resize((max(1, int(g.width * h / g.height)), h), Image.Resampling.LANCZOS)
        parts.append((g, int(Hc * top), xs))
    Wc = max(p[0].width for p in parts) + 20
    L = int(Hc * refl_len)
    col = Image.new('RGBA', (Wc, Hc), (0, 0, 0, 0))
    for g, top, xs in parts:
        col.alpha_composite(g, (int((Wc - g.width) / 2 + xs * Hc), top))
    bb = col.split()[-1].getbbox()
    col = col.crop((0, 0, Wc, bb[3]))
    canvas = Image.new('RGBA', (Wc, col.height + L), (0, 0, 0, 0))
    if mode == 'dark':
        r = col.transpose(Image.FLIP_TOP_BOTTOM).crop((0, 0, Wc, L))
        ra = np.asarray(r, np.float32)
        ra[..., 3] *= ((1 - np.linspace(0, 1, L)) ** 1.6 * refl)[:, None]
        ra[..., :3] *= 0.6
        canvas.alpha_composite(Image.fromarray(ra.astype(np.uint8), 'RGBA').filter(ImageFilter.GaussianBlur(1.4)), (0, col.height + 4))
    canvas.alpha_composite(col, (0, 0))
    (OUT / 'g').mkdir(exist_ok=True)
    canvas.save(OUT / 'g' / f'{name}.png', optimize=True)
    print('outfit', name, canvas.size, 'column h', col.height)


def job_outfits():
    for n in OUTFITS:
        outfit(n)


def job_ideas_stage():
    W, H, fl = PH_W, PH_H, 1084
    img = stage(W, H, 'dark', fl, [(364, 110, 290, 0.12)])
    save('stage-ideas', finish(img, 'dark', grain=0.012))


def frame(src, mode, W=320, H=428, fig_h=None, feet=None, cx=None, name=None, q=84):
    fig_h = fig_h or H * 0.86
    feet = feet or H * 0.93
    cx = cx or W / 2
    fl = int(min(feet, H * 0.95)) if feet <= H else H + 260
    img = stage(W, H, mode, fl, [(cx, W * 0.18, W * 0.85, 0.11 if mode == 'dark' else 0.35)])
    fig = figure(src, mode)
    img = place(img, fig, cx, int(feet), fig_h, mode, refl=0.28 if mode == 'dark' else 0.0, refl_len=0.2)
    (OUT / 'f').mkdir(exist_ok=True)
    nm = name or f'{src}-{mode[0]}'
    finish(img, mode, grain=0.02).save(OUT / 'f' / f'{nm}.jpg', quality=q, optimize=True, progressive=True)
    print('frame', nm)


def job_frames():
    for s_ in ['base', 'emerald', 'red', 'blazer', 'cobalt']:
        frame(s_, 'dark')
    for s_ in ['blazer', 'emerald']:
        frame(s_, 'light')
    # fashion crops: from the knees up
    frame('cobalt', 'dark', fig_h=640, feet=680, name='cobalt-crop')
    # the enlarged frame on the sheet (358x400pt @2x), knees-up crop
    frame('red', 'dark', W=716, H=800, fig_h=1060, feet=1120, cx=392, name='red-big', q=86)


def job_portrait():
    frame('base', 'dark', W=232, H=290, fig_h=900, feet=960, cx=118, name='pass-portrait', q=86)
    frame('emerald', 'dark', W=232, H=290, fig_h=900, feet=960, cx=118, name='pass-portrait-e', q=86)


def job_login_stage():
    W, H, fl = PH_W, PH_H, 640
    img = stage(W, H, 'dark', fl, [(390, 70, 820, 0.16)])
    save('stage-login', finish(img, 'dark', grain=0.012))


def job_runway():
    """«Как это работает»: three exits walking toward the camera down one runway."""
    W, H = 1440, 900
    VP = np.array([420.0, 320.0])
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    img = np.ones((H, W, 3), np.float32) * np.array([8, 8, 10]) / 255

    def along(t):  # centre line point at depth t (0 = vanishing point, 1 = bottom edge)
        return VP + (np.array([1010.0, 900.0]) - VP) * t

    # runway strip: between two edges converging on VP
    L1, R1 = np.array([560.0, 900.0]), np.array([1440.0, 780.0])
    def side(p, a, b):
        return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    P = np.stack([xx, yy])
    sl = side(P, VP, L1); sr = side(P, VP, R1)
    inside = ((sl < 0) & (sr > 0) & (yy > VP[1])).astype(np.float32)
    depth = np.clip((yy - VP[1]) / (H - VP[1]), 0, 1)
    img += (inside * (0.010 + 0.022 * depth))[..., None]
    # edge light lines (LED strips along the runway), fading into the far dark
    for E in (L1, R1):
        d = np.abs(side(P, VP, E)) / np.linalg.norm(E - VP)
        line = np.exp(-(d / 1.1) ** 2) * 0.55 + np.exp(-(d / 7) ** 2) * 0.06
        img += (line * np.clip(depth * 1.3, 0, 1) ** 1.4 * (yy > VP[1]))[..., None] * np.array([0.95, 0.95, 1.0])
    # three spots on the runway at three depths
    exits = [(0.30, 'base', 250, 'fig'), (0.56, 'dress-emerald', 300, 'garment'), (0.97, 'emerald', 790, 'fig')]
    for t, src, h, kind in exits:
        c = along(t)
        rx = 70 + 300 * t
        pool = radial(W, H, c[0], c[1], rx, rx * 0.2, 1.6)
        img += pool[..., None] * 0.20 * inside[..., None]
        cone_w = rx * 1.1
        cone = np.clip(1 - np.abs(xx - c[0]) / (cone_w * (0.25 + 0.75 * np.clip((yy) / c[1], 0, 1))), 0, 1) ** 2 * (yy < c[1]) * 0.035
        img += cone[..., None]
    img *= (0.6 + 0.4 * radial(W, H, 760, 520, 1100, 800, 0.7))[..., None]
    for t, src, h, kind in exits:
        c = along(t)
        if kind == 'fig':
            fig = figure(src, 'dark', fall=0.5)
            img = place(img, fig, c[0], int(c[1]), h, 'dark', refl=0.28, refl_len=0.25)
        else:
            g = clean_alpha(load(src), erode=1)
            g = relight(g, 'dark', fall=0.38, rim=0.25, rimlight=0.55)
            img = place(img, g, c[0], int(c[1]) - 22, h, 'dark', refl=0.22, refl_len=0.25, shadow=0.0)
        print('exit', src, 'feet at', c.round(), 'h', h)
    save('runway-desk', finish(img, 'dark', bloom=0.15), q=86)
