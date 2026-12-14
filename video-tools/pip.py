#!/usr/bin/env python3
"""Rebuild the presenter picture-in-picture as a cinematic card.

Reads the concatenated film (source res 910x480 rgb24) on stdin, writes a
BGRA overlay video (card region only, output resolution) on stdout.
The boy is cut out with MediaPipe selfie segmentation and placed on a new
studio backdrop inside a rounded, gold-rimmed card with a soft shadow.
Burned-in subtitles crossing the card are let through (alpha 0).
"""
import sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
from scipy.ndimage import binary_dilation, gaussian_filter, label

SW, SH = 910, 480
# PiP rectangle in source pixels
PX0, PX1, PY0, PY1 = 24, 146, 270, 480
# mapping source -> output (scale 1920/910 horizontally, 1012/480 vertically, crop 26, pad 60)
SX, SY, OY = 1920 / 910, 1012 / 480, 34.0
# card in output coordinates
CX0, CY0, CX1, CY1 = 36, 586, 322, 1042
CW, CH = CX1 - CX0, CY1 - CY0
PAD = 40                                   # room for shadow
OW, OH = CW + 2 * PAD, CH + 2 * PAD        # overlay frame size
RAD = 22
MODEL = '/tmp/claude-0/s/710408272720/scratchpad/models/selfie_multiclass.tflite'
rng = np.random.default_rng(5)

def src_to_card_grid():
    """For each card pixel, the source coordinate it samples (identity geometry)."""
    xs = (np.arange(CX0, CX1) + 0.5) / SX - 0.5
    ys = (np.arange(CY0, CY1) + 0.5 - OY) / SY - 0.5
    return xs, ys

XS, YS = src_to_card_grid()

def resample(img, xs, ys):
    """Bilinear sample HxWxC image at grid xs (W'), ys (H')."""
    x0 = np.clip(np.floor(xs).astype(int), 0, img.shape[1] - 2); fx = np.clip(xs - x0, 0, 1)
    y0 = np.clip(np.floor(ys).astype(int), 0, img.shape[0] - 2); fy = np.clip(ys - y0, 0, 1)
    a = img[y0][:, x0]; b = img[y0][:, x0 + 1]; c = img[y0 + 1][:, x0]; d = img[y0 + 1][:, x0 + 1]
    fx = fx[None, :, None] if img.ndim == 3 else fx[None, :]
    fy = fy[:, None, None] if img.ndim == 3 else fy[:, None]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

# ---------- static layers ----------
def rounded_mask(w, h, r):
    im = Image.new('L', (w * 4, h * 4), 0)
    ImageDraw.Draw(im).rounded_rectangle([0, 0, w * 4 - 1, h * 4 - 1], r * 4, fill=255)
    return np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255

CARD = rounded_mask(CW, CH, RAD)
inner = np.zeros((CH, CW), np.float32)
inner[2:-2, 2:-2] = rounded_mask(CW - 4, CH - 4, RAD - 2)
RIM = np.clip(CARD - inner, 0, 1)                       # 2px rim
shadow = np.zeros((OH, OW), np.float32)
shadow[PAD + 10:PAD + 10 + CH, PAD + 4:PAD + 4 + CW] = CARD
SHADOW = gaussian_filter(shadow, 16) * 0.75

def backdrop():
    yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float32)
    top = np.array([0.10, 0.11, 0.16]); bot = np.array([0.035, 0.03, 0.04])
    t = (yy / CH)[..., None]
    bg = top * (1 - t) + bot * t
    # warm key light glow behind the presenter
    d = ((xx - CW * 0.5) / (CW * 0.55)) ** 2 + ((yy - CH * 0.38) / (CH * 0.38)) ** 2
    bg += np.exp(-d)[..., None] * np.array([0.22, 0.12, 0.06])
    return bg.astype(np.float32)

BG = backdrop()
BOKEH = [(rng.uniform(0, CW), rng.uniform(0, CH * 0.8), rng.uniform(4, 13), rng.uniform(0.05, 0.16),
          rng.uniform(0, 6.28), rng.uniform(0.2, 0.6)) for _ in range(16)]
YY, XX = np.mgrid[0:CH, 0:CW].astype(np.float32)

def bokeh_layer(t):
    out = np.zeros((CH, CW), np.float32)
    for x, y, r, b, ph, sp in BOKEH:
        cx = x + 6 * math.sin(t * sp + ph); cy = y + 4 * math.cos(t * sp * 0.7 + ph)
        d = np.sqrt((XX - cx) ** 2 + (YY - cy) ** 2)
        out += np.clip((r - d) / 1.5, 0, 1) * b * (0.7 + 0.3 * math.sin(t * 1.3 + ph))
    return gaussian_filter(out, 1.2)[..., None] * np.array([1.0, 0.75, 0.42], np.float32)

GOLD = np.array([0.89, 0.73, 0.43], np.float32)

class Seg:
    def __init__(self):
        opts = vision.ImageSegmenterOptions(base_options=BaseOptions(model_asset_path=MODEL),
                                            output_confidence_masks=True,
                                            running_mode=vision.RunningMode.IMAGE)
        self.s = vision.ImageSegmenter.create_from_options(opts)
        self.prev = None
    def __call__(self, crop):
        h, w = crop.shape[:2]
        side = max(h, w)
        sq = np.zeros((side, side, 3), np.uint8) + np.array([200, 150, 190], np.uint8)
        ox = (side - w) // 2
        sq[:, ox:ox + w] = crop
        res = self.s.segment(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(sq)))
        bgc = np.squeeze(res.confidence_masks[0].numpy_view())
        m = 1 - np.asarray(Image.fromarray((bgc * 255).astype(np.uint8)).resize((side, side), Image.BILINEAR),
                           np.float32) / 255
        m = m[:, ox:ox + w]
        if self.prev is not None:
            m = 0.75 * m + 0.25 * self.prev        # temporal smoothing against flicker
        self.prev = m
        return m

TX0, TX1, TY0, TY1 = 14, 158, 262, 480   # source area under the whole card

def text_mask(src_region, plate_diff):
    """Burned-in subtitle pixels (white/yellow/green fill + dark stroke) over the background."""
    r, g, b = [src_region[..., i].astype(np.int16) for i in range(3)]
    mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
    fill = ((mn > 195) & (mx - mn < 50)) | ((r > 180) & (g > 160) & (b < 120)) | ((g > 170) & (b < 120))
    stroke = mx < 55
    diff = plate_diff
    cand = (fill & binary_dilation(stroke, iterations=2)) | (stroke & binary_dilation(fill, iterations=2))
    cand &= diff
    t = binary_dilation(cand, iterations=1) & (diff | cand)
    t[:105] = False                         # subtitles only live in the lower part of the frame
    lab, n = label(t)
    if n:
        sizes = np.bincount(lab.ravel())
        keep = sizes >= 14; keep[0] = False
        t = keep[lab]
    return t

def main():
    seg = Seg()
    static_bg = np.asarray(Image.open(sys.argv[1]))      # median background plate of the PiP
    fsz = SW * SH * 3
    i = 0
    stdin, stdout = sys.stdin.buffer, sys.stdout.buffer
    while True:
        buf = stdin.read(fsz)
        if len(buf) < fsz:
            break
        fr = np.frombuffer(buf, np.uint8).reshape(SH, SW, 3)
        crop = fr[PY0:PY1, PX0:PX1]
        out = np.zeros((OH, OW, 4), np.float32)
        # presence check: the PiP backdrop (top strip) must look like the static plate
        strip = np.abs(crop[5:40].astype(np.int16) - static_bg[5:40].astype(np.int16)).mean()
        if strip < 40:
            t = i / 30
            person = seg(crop)
            area = fr[TY0:TY1, TX0:TX1]
            pdiff = np.ones(area.shape[:2], bool)
            pdiff[PY0 - TY0:, PX0 - TX0:PX1 - TX0] = np.abs(crop.astype(np.int16) - static_bg.astype(np.int16)).max(2) > 60
            pfull = np.zeros(area.shape[:2], np.float32)
            pfull[PY0 - TY0:, PX0 - TX0:PX1 - TX0] = person
            tall = text_mask(area, pdiff)
            tmask = tall & (pfull < 0.5)
            frc = fr
            if tall.any():                      # erase old subtitle letters lying over the presenter
                import cv2
                frc = fr.copy()
                mk = cv2.dilate(tall.astype(np.uint8), np.ones((3, 3), np.uint8)) * 255
                frc[TY0:TY1, TX0:TX1] = cv2.inpaint(np.ascontiguousarray(area), mk, 4, cv2.INPAINT_TELEA)
            # sample everything at card resolution
            src = resample(frc.astype(np.float32) / 255, XS, YS)
            pm = resample(person, XS - PX0, YS - PY0)
            pm = np.clip((pm - 0.45) / 0.35, 0, 1)
            pm = gaussian_filter(pm, 0.9)
            # outside the PiP rectangle there is no presenter
            inside = ((XS[None, :] >= PX0) & (XS[None, :] <= PX1 - 1) & (YS[:, None] >= PY0)).astype(np.float32)
            pm *= inside
            tm = np.clip(resample(tmask.astype(np.float32), XS - TX0, YS - TY0) * 1.6, 0, 1)
            # presenter grade: a touch warmer and contrastier, plus warm rim light from the key glow
            hard = (pm > 0.97).astype(np.float32)[..., None]
            fg = gaussian_filter(src * hard, (4, 4, 0)) / np.maximum(gaussian_filter(hard, (4, 4, 0)), 1e-3)
            w = np.clip((0.97 - pm) / 0.6, 0, 1)[..., None] * (gaussian_filter(hard, (4, 4, 0)) > 0.02)
            src = src * (1 - w) + fg * w
            boy = np.clip((src - 0.5) * 1.06 + 0.5 + np.array([0.015, 0.005, -0.01]), 0, 1)
            edge = np.clip(gaussian_filter(pm, 3) - pm * 0.85, 0, 1)[..., None]
            card = BG + bokeh_layer(t)
            card = card * (1 - pm[..., None]) + boy * pm[..., None]
            card += edge * np.array([0.35, 0.22, 0.10]) * 0.6
            card = card * (1 - RIM[..., None]) + GOLD * RIM[..., None]
            alpha = CARD                                         # opaque card: old subtitles are replaced
            out[..., 3] = SHADOW
            sl = (slice(PAD, PAD + CH), slice(PAD, PAD + CW))
            a = alpha[..., None]
            out[sl[0], sl[1], :3] = card * a
            out[sl[0], sl[1], 3] = alpha + SHADOW[sl] * (1 - alpha)
            # un-premultiply
            al = np.maximum(out[..., 3:4], 1e-4)
            out[..., :3] = np.where(out[..., 3:4] > 1e-4, out[..., :3] / al, 0)
            # ...but the shadow keeps the original PiP from peeking out at card edges? no: covered by card
        o = (np.clip(out, 0, 1) * 255).astype(np.uint8)
        stdout.write(o[..., [2, 1, 0, 3]].tobytes())     # BGRA
        i += 1
    print(f'frames {i}', file=sys.stderr)

if __name__ == '__main__':
    main()
