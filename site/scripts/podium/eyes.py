"""Local chroma repair of one eye in a generated photo: the chroma (not the light) is copied from the mirrored clean eye."""
import numpy as np
from PIL import Image, ImageFilter

def fix_eye(im, bad, good, rx, ry, feather=3.0, extra=None):
    """bad/good: (x, y) eye centres; rx/ry: half-size of the repaired ellipse; extra: optional list of (x0,y0,x1,y1) speckle boxes
    whose chroma is pulled to the surrounding skin."""
    ycc = np.asarray(im.convert('YCbCr'), np.float32)
    H, W, _ = ycc.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = ((xx - bad[0]) / rx) ** 2 + ((yy - bad[1]) / ry) ** 2
    m = np.clip(1.25 - d, 0, 1)
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(feather)), np.float32) / 255
    # mirrored source coordinates in the clean eye
    sx = np.clip(good[0] - (xx - bad[0]), 0, W - 1).astype(int)
    sy = np.clip(good[1] + (yy - bad[1]), 0, H - 1).astype(int)
    src = ycc[sy, sx]
    out = ycc.copy()
    for c in (1, 2):
        out[..., c] = ycc[..., c] * (1 - m) + src[..., c] * m
    for (x0, y0, x1, y1) in extra or []:
        ring = ycc[max(0, y0 - 8):y1 + 8, max(0, x0 - 8):x1 + 8]
        cb, cr = np.median(ring[..., 1]), np.median(ring[..., 2])
        mm = np.zeros((H, W), np.float32); mm[y0:y1, x0:x1] = 1
        mm = np.asarray(Image.fromarray((mm * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)), np.float32) / 255
        out[..., 1] = out[..., 1] * (1 - mm) + cb * mm
        out[..., 2] = out[..., 2] * (1 - mm) + cr * mm
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'YCbCr').convert('RGB')
