"""Prepare the image sources for the «Примерочная» site from the room and redesign assets.

python scripts/prep-room-assets.py [hero rail mirror morning door misc swatch]   (all when no argument)

Writes into site/src/assets/room/ and prints the hero geometry (also saved as hero-geo.json).
Run with /root/.cache/stylist-work/venv/bin/python.
"""
import sys, json
import numpy as np
from pathlib import Path
from PIL import Image, ImageFilter, ImageDraw, ImageChops

RA = Path('/root/ai-stylist-keep/room-assets')
K = Path('/root/ai-stylist-keep/redesign-assets')
SITE = Path('/root/ai-stylist-mobile/.claude/worktrees/room-site/site')
OUT = SITE / 'src/assets/room'
GEO = json.load(open(RA / 'tools/geo.json'))  # glass rects at 2048 (landscape) / 1152 (portrait) wide
LOOKS = ['emerald', 'red', 'blazer', 'cobalt', 'base']
LANCZOS = Image.Resampling.LANCZOS


def save_jpg(im, rel, q=86):
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    im.convert('RGB').save(p, quality=q, subsampling=0 if q >= 90 else 2, optimize=True, progressive=True)
    print('wrote', rel, im.size)


def save_png(im, rel):
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    im.save(p, optimize=True)
    print('wrote', rel, im.size)


# ---------------------------------------------------------------- mirror compositing (after tools/compose.py)

def arch_mask(size, g, inset=0.0, blur=0.6, ss=2):
    x0, x1, yt, yb = [v * ss for v in g]
    i = inset * ss
    x0 += i; x1 -= i; yt += i; yb -= i
    r = (x1 - x0) / 2
    m = Image.new('L', (size[0] * ss, size[1] * ss), 0)
    d = ImageDraw.Draw(m)
    d.ellipse((x0, yt, x1, yt + 2 * r), fill=255)
    d.rectangle((x0, yt + r, x1, yb), fill=255)
    m = m.resize(size, LANCZOS)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m


def mul(im, rgb):
    a = np.asarray(im.convert('RGB'), np.float32) * np.array(rgb, np.float32)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def grade_person(p, tone, gain, side=(1.1, 0.78), foot=0.72, sat=0.92):
    a = np.asarray(p, np.float32)
    rgb, al = a[..., :3] / 255, a[..., 3:]
    h, w = al.shape[:2]
    g = rgb.mean(2, keepdims=True)
    rgb = g + (rgb - g) * sat
    cols = np.where(al[..., 0].sum(0) > 0)[0]
    xa, xb = cols.min(), cols.max()
    sx = np.interp(np.arange(w), [xa, xb], side)[None, :, None]
    sy = np.interp(np.arange(h), [0, h * 0.55, h], [1.0, 1.0, foot])[:, None, None]
    rgb = rgb * np.array(tone, np.float32) * gain * sx * sy
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 1) * 255, al[..., 0]]).astype(np.uint8), 'RGBA')


def person(look, height):
    p = Image.open(K / 'looks' / f'{look}.png').convert('RGBA')
    bb = p.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    p = p.crop(bb)
    w = int(p.width * height / p.height)
    return p.resize((w, height), LANCZOS)


def compose(room, g, look, mode, s):
    """room: RGB at target size; g: glass rect at that size; s: scale against the 2048 tuning."""
    size = room.size
    x0, x1, yt, yb = g
    X0, X1, YT, YB = int(round(x0)), int(round(x1)), int(round(yt)), int(round(yb))
    mw, mh = X1 - X0, YB - YT
    plate = Image.new('RGB', size, (0, 0, 0))
    floor_h = int(mh * 0.13)
    fy = YB - floor_h
    if mode == 'eve':
        cur = Image.open(RA / 'raw/curtain-closed.jpg').convert('RGB')
        cw = int(mw * 1.5); ch = int(cw * cur.height / cur.width)
        cur = cur.resize((cw, ch), LANCZOS)
        cur = cur.crop((0, int(ch * 0.22), cw, int(ch * 0.22) + mh)) if ch * 0.78 >= mh else cur.resize((cw, mh))
        cur = mul(cur, (0.50, 0.42, 0.42)).filter(ImageFilter.GaussianBlur(2.2 * s))
        plate.paste(cur, (X0 - (cw - mw) // 2, YT))
        fl_tint, tone, gain, side, foot = (0.8, 0.74, 0.7), (1.0, 0.86, 0.72), 0.80, (1.12, 0.74), 0.62
    else:
        wall = Image.open(RA / 'raw/plaster-day-light.jpg').convert('RGB').transpose(Image.FLIP_LEFT_RIGHT)
        ch = int(mh * 1.12); cw = int(ch * wall.width / wall.height)
        wall = wall.resize((cw, ch), LANCZOS).crop((0, int(ch * 0.06), cw, int(ch * 0.06) + mh))
        wall = mul(wall, (0.80, 0.78, 0.76)).filter(ImageFilter.GaussianBlur(2.0 * s))
        plate.paste(wall, (X0 - (cw - mw) // 2, YT))
        fl_tint, tone, gain, side, foot = (0.84, 0.82, 0.8), (1.0, 0.95, 0.86), 0.90, (1.10, 0.84), 0.86
    fy0 = min(YB + int(24 * s), size[1] - int(floor_h * 1.3) - 2)
    fl = room.crop((X0 - mw - int(60 * s), fy0, X0 - int(30 * s), fy0 + int(floor_h * 1.3))).resize((mw, floor_h), LANCZOS)
    fl = mul(fl, fl_tint).filter(ImageFilter.GaussianBlur(1.0 * s))
    # the reflected floor fades into the reflected wall instead of meeting it on a hard line
    fm = Image.linear_gradient('L').resize((mw, floor_h))
    fm = fm.point(lambda v: min(255, int(v * 3.2)))
    plate.paste(fl, (X0, fy), fm)
    sh = Image.new('L', size, 0)
    ImageDraw.Draw(sh).rectangle((X0, fy + int(floor_h * 0.18), X1, fy + int(floor_h * 0.3)), fill=110 if mode == 'eve' else 45)
    plate = Image.composite(Image.new('RGB', size, (8, 5, 4) if mode == 'eve' else (90, 78, 66)), plate,
                            sh.filter(ImageFilter.GaussianBlur(9 * s)))
    layer = plate.convert('RGBA')
    if look:
        ph = int(mh * 0.83)
        p = person(look, ph)
        pw = p.width
        p = grade_person(p, tone, gain, side, foot).filter(ImageFilter.GaussianBlur(0.55 * s))
        px = X0 + (mw - pw) // 2
        py = YB - int(mh * 0.045) - ph
        cs = Image.new('L', size, 0)
        ImageDraw.Draw(cs).ellipse((px + pw * 0.05, py + ph - 14 * s, px + pw * 0.95, py + ph + 16 * s), fill=200 if mode == 'eve' else 150)
        layer = Image.composite(Image.new('RGBA', size, (0, 0, 0, 255) if mode == 'eve' else (60, 45, 35, 255)), layer,
                                cs.filter(ImageFilter.GaussianBlur(9 * s)))
        layer.alpha_composite(p, (px, py))
    layer = layer.convert('RGB')
    # glass: haze, a diagonal sheen, a darker rim toward the frame (only inside the glass box)
    box = (X0 - 4, YT - 4, X1 + 4, YB + 4)
    sub = np.asarray(layer.crop(box), np.float32)
    hh, ww = sub.shape[:2]
    yy, xx = np.mgrid[0:hh, 0:ww].astype(np.float32)
    u = (xx / mw * 0.9 + yy / mh)
    sheen = np.exp(-((u - 0.42) / 0.10) ** 2) * 0.055 + np.exp(-((u - 0.62) / 0.035) ** 2) * 0.035
    if mode == 'day':
        sheen *= 1.6
    haze = np.array((38, 34, 30) if mode == 'eve' else (228, 226, 220), np.float32)
    hz = 0.07 if mode == 'eve' else 0.10
    sub = sub * (1 - hz) + haze * hz
    sub = sub + (255 - sub) * sheen[..., None]
    layer.paste(Image.fromarray(np.clip(sub, 0, 255).astype(np.uint8)), box[:2])
    m = arch_mask(size, g, inset=1 * s)
    inner = arch_mask(size, g, inset=7 * s, blur=7 * s)
    edge = ImageChops.subtract(m, inner)
    layer = Image.composite(mul(layer, (0.55, 0.55, 0.55)), layer, edge.point(lambda v: int(v * 0.55)))
    return Image.composite(layer, room, m)


def room_at(kind, size):
    """The raw room photo scaled to `size` and its glass rect at that size."""
    raw = Image.open(RA / f'raw/room-{kind}.jpg').convert('RGB').resize(size, LANCZOS)
    base_w = 2048 if kind.endswith('-l') else 1152
    s = size[0] / base_w
    g = [v * s for v in GEO[kind]]
    return raw, g, s


def hero():
    geo = {}
    for kind, size, name in (('eve-l', (2400, 1500), 'l'), ('eve-p', (1350, 2400), 'p')):
        room, g, s = room_at(kind, size)
        x0, x1, yt, yb = g
        # the crop every look layer shares: the glass box, two pixels out
        crop = (int(x0) - 2, int(yt) - 2, int(round(x1)) + 2, int(round(yb)) + 2)
        geo[name] = {'w': size[0], 'h': size[1], 'crop': crop, 'glass': [round(v, 1) for v in g]}
        for look in LOOKS:
            out = compose(room, g, look, 'eve', s)
            if look == LOOKS[0]:
                save_jpg(out, f'hero/scene-{name}.jpg', 88)
            save_jpg(out.crop(crop), f'hero/glass-{name}-{look}.jpg', 90)
        if name == 'p':
            # the empty mirror (404): the same room, nobody in the glass
            empty = room.resize((1152, 2048), LANCZOS)
            save_jpg(empty, 'scenes/room-empty-p.jpg', 84)
    (OUT / 'hero').mkdir(parents=True, exist_ok=True)
    json.dump(geo, open(OUT / 'hero/geo.json', 'w'), indent=1)
    print(json.dumps(geo))


def door():
    for kind, size, name, look in (('day-l', (2400, 1500), 'l', 'cobalt'), ('day-p', (1350, 2400), 'p', 'cobalt')):
        room, g, s = room_at(kind, size)
        out = compose(room, g, look, 'day', s)
        save_jpg(out, f'door/day-{name}.jpg', 86)


def swatch():
    # a square of fabric from each look, for the look buttons
    boxes = {
        'emerald': (560, 820, 720, 980),
        'red': (640, 900, 820, 1080),
        'blazer': (500, 700, 620, 820),
        'cobalt': (540, 520, 660, 640),
        'base': (580, 960, 720, 1100),
    }
    for look, b in boxes.items():
        im = Image.open(K / 'looks' / f'{look}-full.jpg').convert('RGB').crop(b).resize((160, 160), LANCZOS)
        save_jpg(im, f'hero/swatch-{look}.jpg', 88)


# ---------------------------------------------------------------- rail: hangers with garments, shadows baked

def shadowed(img, offset, sigma, alpha, color=(0, 0, 0), pad=None):
    """img RGBA -> RGBA with a drop shadow, symmetric padding so the hook stays centred."""
    pad = pad if pad is not None else int(abs(offset[0]) + abs(offset[1]) + sigma * 3)
    W, H = img.width + 2 * pad, img.height + 2 * pad
    out = Image.new('RGBA', (W, H), color + (0,))
    a = Image.new('L', (W, H), 0)
    a.paste(img.getchannel('A'), (pad + offset[0], pad + offset[1]))
    a = a.filter(ImageFilter.GaussianBlur(sigma)).point(lambda v: int(v * alpha))
    out.putalpha(a)
    out.alpha_composite(img, (pad, pad))
    return out


def trim_alpha(im, thr=8):
    bb = im.getchannel('A').point(lambda v: 255 if v > thr else 0).getbbox()
    return im.crop(bb)


def warm(im, tone=(1.0, 0.95, 0.87), gain=0.96):
    a = np.asarray(im, np.float32)
    a[..., :3] = np.clip(a[..., :3] * np.array(tone) * gain, 0, 255)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def rail():
    S = 2  # the spike's sizes, twice
    hanger_src = trim_alpha(Image.open(RA / 'cut/hanger.png').convert('RGBA'))
    items = {
        # id: (garment, hanger width, garment height, garment top as a share of the hanger width)
        'jacket': ('jacket-leather', 236, 372, .2),
        'shirt': ('shirt-silk', 236, 372, .2),
        'blazer': ('blazer-butter', 236, 384, .2),
        'emerald': ('dress-emerald', 200, 440, .31),
        'cobalt': ('blouse-cobalt', 236, 372, .2),
        'skirt': ('skirt-white', 210, 400, .32),
        'red': ('dress-red', 226, 412, .3),
        'print-base': ('print:base', 262, 0, .375),
        'print-red': ('print:red', 262, 0, .375),
        'empty': (None, 236, 0, 0),
    }
    meta = {}
    for key, (gid, w, gh, t) in items.items():
        w2 = w * S
        hg = hanger_src.resize((w2, int(hanger_src.height * w2 / hanger_src.width)), LANCZOS)
        layer_w = w2
        parts = []
        if gid and gid.startswith('print:'):
            look = gid.split(':')[1]
            pw = 228 * S; padp = 8 * S
            photo = Image.open(K / 'looks' / f'{look}-full.jpg').convert('RGB')
            iw = pw - 2 * padp; ih = int(iw * photo.height / photo.width)
            photo = photo.resize((iw, ih), LANCZOS)
            a = np.asarray(photo, np.float32)
            gray = a.mean(2, keepdims=True)
            sep = np.array((1.07, 1.0, 0.86))
            a = (a * 0.86 + gray * sep * 0.14) * 0.94
            photo = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
            card = Image.new('RGBA', (pw, ih + 2 * padp), (237, 229, 214, 255))
            card.paste(photo, (padp, padp))
            # a fine edge on the paper and a brass clip at the top
            d = ImageDraw.Draw(card)
            d.rectangle((0, 0, pw - 1, card.height - 1), outline=(214, 204, 186, 255), width=1)
            card = shadowed(card, (0, 2), 2, 0.35, pad=6)
            clip = Image.new('RGBA', (34 * S // 2 * 2, 26 * S // 2 * 2), (0, 0, 0, 0))
            cd = ImageDraw.Draw(clip)
            cw_, ch_ = clip.size
            for yy in range(ch_):
                k = yy / ch_
                col = (int(150 + 70 * (1 - abs(k - 0.35) * 2)), int(112 + 58 * (1 - abs(k - 0.35) * 2)), int(60 + 30 * (1 - abs(k - 0.35) * 2)), 255)
                cd.line((0, yy, cw_, yy), fill=col)
            cmask = Image.new('L', clip.size, 0)
            ImageDraw.Draw(cmask).rounded_rectangle((0, 0, cw_ - 1, ch_ - 1), radius=5, fill=255)
            clip.putalpha(cmask)
            clip = shadowed(clip, (1, 3), 2, 0.5, pad=8)
            parts.append((card, int(w2 * t) - 6, 'center'))
            parts.append((clip, int(w2 * t) - 8 - 14, 'center'))
            layer_w = max(layer_w, card.width)
        elif gid:
            g = trim_alpha(Image.open(K / 'garments' / f'{gid}.png').convert('RGBA'))
            gh2 = gh * S
            g = g.resize((int(g.width * gh2 / g.height), gh2), LANCZOS)
            g = warm(g)
            parts.append((g, int(w2 * t), 'center'))
            layer_w = max(layer_w, g.width)
        hg = warm(hg, (1.0, 0.97, 0.92), 0.98)
        height = max([hg.height] + [p.height + top for p, top, _ in parts])
        comp = Image.new('RGBA', (layer_w, height), (0, 0, 0, 0))
        cx = layer_w // 2
        comp.alpha_composite(hg, (cx - hg.width // 2, 0))
        for p, top, _ in parts:
            comp.alpha_composite(p, (cx - p.width // 2, top))
        # the wall shadow: soft, down and to the right (the lamp is up and to the left)
        out = shadowed(comp, (16 * S, 26 * S), 11 * S, 0.55, pad=60 * S)
        # crop the top padding (the hook is the anchor) but keep the sides symmetric
        top_pad = 60 * S
        out = out.crop((0, top_pad - 4, out.width, out.height))
        bb = out.getchannel('A').point(lambda v: 255 if v > 3 else 0).getbbox()
        side = min(bb[0], out.width - bb[2])
        out = out.crop((side, 0, out.width - side, bb[3]))
        # one common scale for every item, so the hangers keep their relative sizes
        f = 0.78
        out = out.resize((round(out.width * f), round(out.height * f)), LANCZOS)
        save_png(out, f'rail/{key}.png')
        meta[key] = {'w': out.width, 'h': out.height, 'hanger': round(w2 * f)}
    rod = Image.open(RA / 'cut/rail.png').convert('RGBA')
    save_png(rod, 'rail/rod.png')
    wall = Image.open(RA / 'raw/plaster-eve.jpg').convert('RGB')
    save_jpg(wall, 'rail/wall.jpg', 82)
    print(json.dumps(meta))


# ---------------------------------------------------------------- the mirror (before/after) reflections

def mirror():
    W, H = 1200, 2100
    wall = Image.open(RA / 'raw/plaster-day-light.jpg').convert('RGB').transpose(Image.FLIP_LEFT_RIGHT)
    sc = max(W / wall.width, H * 1.05 / wall.height)
    wall = wall.resize((int(wall.width * sc), int(wall.height * sc)), LANCZOS)
    wall = wall.crop(((wall.width - W) // 2, 0, (wall.width - W) // 2 + W, H))
    wall = mul(wall, (0.86, 0.83, 0.79)).filter(ImageFilter.GaussianBlur(2.4))
    day = Image.open(RA / 'raw/room-day-l.jpg').convert('RGB')
    floor_h = int(H * 0.17)
    fl = day.crop((120, 1390, 120 + 900, 1390 + 200)).resize((W, floor_h), LANCZOS)
    fl = mul(fl, (0.86, 0.83, 0.79)).filter(ImageFilter.GaussianBlur(1.6))
    plate = wall.copy()
    fy = H - floor_h
    fm = Image.linear_gradient('L').resize((W, floor_h)).point(lambda v: min(255, int(v * 2.4)))
    plate.paste(fl, (0, fy), fm)
    sh = Image.new('L', (W, H), 0)
    ImageDraw.Draw(sh).rectangle((0, fy + int(floor_h * 0.2), W, fy + int(floor_h * 0.34)), fill=40)
    plate = Image.composite(Image.new('RGB', (W, H), (90, 76, 62)), plate, sh.filter(ImageFilter.GaussianBlur(14)))
    for look, name in (('base', 'before'), ('emerald', 'after')):
        layer = plate.convert('RGBA')
        ph = int(H * 0.84)
        p = person(look, ph)
        p = grade_person(p, (1.0, 0.97, 0.92), 0.97, (1.06, 0.88), 0.9, sat=0.96).filter(ImageFilter.GaussianBlur(0.4))
        px = (W - p.width) // 2
        py = H - int(H * 0.045) - ph
        cs = Image.new('L', (W, H), 0)
        ImageDraw.Draw(cs).ellipse((px + p.width * 0.08, py + ph - 26, px + p.width * 0.92, py + ph + 26), fill=150)
        layer = Image.composite(Image.new('RGBA', (W, H), (60, 45, 35, 255)), layer, cs.filter(ImageFilter.GaussianBlur(16)))
        layer.alpha_composite(p, (px, py))
        a = np.asarray(layer.convert('RGB'), np.float32)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        u = xx / W * 0.9 + yy / H
        sheen = np.exp(-((u - 0.40) / 0.12) ** 2) * 0.07 + np.exp(-((u - 0.64) / 0.04) ** 2) * 0.045
        a = a * 0.93 + np.array((232, 228, 220)) * 0.07
        a = a + (255 - a) * sheen[..., None]
        save_jpg(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), f'mirror/{name}.jpg', 88)


# ---------------------------------------------------------------- morning: the flat-lay, shadows baked

def morning():
    W, H = 1600, 1500
    canvas = Image.new('RGBA', (W, H), (70, 50, 30, 0))
    G = K / 'garments'
    # (garment, long side in px, rotation, centre x, centre y)
    lay = [
        ('jeans-blue', 1060, -9, 520, 900),
        ('blazer-butter', 820, 5, 760, 470),
        ('bag-black', 400, -12, 1300, 520),
        ('heels-black', 470, 14, 1200, 1140),
    ]
    for gid, size, rot, cx, cy in lay:
        g = trim_alpha(Image.open(G / f'{gid}.png').convert('RGBA'))
        sc = size / max(g.size)
        g = g.resize((int(g.width * sc), int(g.height * sc)), LANCZOS)
        g = g.rotate(rot, resample=Image.Resampling.BICUBIC, expand=True)
        a = np.asarray(g, np.float32)
        a[..., :3] = np.clip(a[..., :3] * np.array((1.0, 0.985, 0.95)), 0, 255)
        g = Image.fromarray(a.astype(np.uint8), 'RGBA')
        # two shadows: a tight contact one and a wide soft one, away from the window (light from the top left)
        for off, sig, al in (((7, 9), 5, 0.34), ((30, 42), 30, 0.26)):
            sh = Image.new('L', canvas.size, 0)
            sh.paste(g.getchannel('A'), (cx - g.width // 2 + off[0], cy - g.height // 2 + off[1]))
            sh = sh.filter(ImageFilter.GaussianBlur(sig)).point(lambda v, al=al: int(v * al))
            shade = Image.new('RGBA', canvas.size, (70, 50, 30, 0))
            shade.putalpha(sh)
            canvas = Image.alpha_composite(canvas, shade)
        canvas.alpha_composite(g, (cx - g.width // 2, cy - g.height // 2))
    bb = canvas.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox()
    canvas = canvas.crop(bb)
    save_png(canvas, 'morning/flatlay.png')
    lin = Image.open(RA / 'raw/linen-light.jpg').convert('RGB')
    save_jpg(lin, 'morning/linen-p.jpg', 82)
    save_jpg(lin.transpose(Image.Transpose.ROTATE_90), 'morning/linen-l.jpg', 82)


def misc():
    save_jpg(Image.open(RA / 'raw/key-hook.jpg'), 'key/key.jpg', 86)
    save_jpg(Image.open(RA / 'raw/travertine.jpg'), 'plans/travertine.jpg', 84)
    save_jpg(Image.open(RA / 'raw/plaster-day.jpg'), 'plans/paper.jpg', 80)
    save_jpg(Image.open(RA / 'raw/curtain-closed.jpg'), 'plans/velvet.jpg', 84)
    save_jpg(Image.open(RA / 'raw/plaster-day-light.jpg'), 'scenes/plaster-day-light.jpg', 82)
    curtain()
    hook = trim_alpha(Image.open(RA / 'cut/hook.png').convert('RGBA'))
    hook = hook.resize((int(hook.width * 420 / hook.height), 420), LANCZOS)
    save_png(hook, 'scenes/hook.png')
    label = trim_alpha(Image.open(RA / 'cut/label.png').convert('RGBA'))
    label = label.resize((1100, int(label.height * 1100 / label.width)), LANCZOS)
    save_png(label, 'scenes/label.png')


def curtain():
    # the foreground panels of the entrance: out of focus and in shadow, baked (no CSS filters on a phone)
    cur = trim_alpha(Image.open(RA / 'cut/curtain-panel.png').convert('RGBA'))
    cur = cur.resize((int(cur.width * 1300 / cur.height), 1300), LANCZOS)
    rgb = mul(cur.convert('RGB'), (0.62, 0.55, 0.56)).filter(ImageFilter.GaussianBlur(1.6))
    a = cur.getchannel('A').filter(ImageFilter.GaussianBlur(1.2))
    rgb.putalpha(a)
    save_png(rgb, 'hero/curtain.png')
    # the same panel by day, pulled aside in the doorway
    day = trim_alpha(Image.open(RA / 'cut/curtain-panel.png').convert('RGBA'))
    day = day.resize((int(day.width * 1100 / day.height), 1100), LANCZOS)
    save_png(warm(day, (1.0, 0.97, 0.93), 0.98), 'door/curtain.png')


if __name__ == '__main__':
    steps = sys.argv[1:] or ['hero', 'door', 'swatch', 'rail', 'mirror', 'morning', 'misc']
    for st in steps:
        globals()[st]()
