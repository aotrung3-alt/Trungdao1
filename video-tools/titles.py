#!/usr/bin/env python3
"""Render cinematic intro/outro title sequences + in-film caption PNGs."""
import sys, subprocess, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1920, 1080, 30
BAR = 60
F = '/tmp/claude-0/s/710408272720/scratchpad/fonts/'
OUT = '/tmp/claude-0/s/710408272720/scratchpad/work/'
rng = np.random.default_rng(7)

def font(name, size):
    return ImageFont.truetype(F + name, size)

def text_layer(txt, fnt, color, tracking=0, glow=0, glow_color=None, shadow=True):
    """Return float RGBA array (premultiplied-free) with text centered on its own canvas."""
    # measure with tracking
    widths = [fnt.getlength(c) for c in txt]
    tw = int(sum(widths) + tracking * (len(txt) - 1))
    asc, desc = fnt.getmetrics()
    pad = 40 + glow * 3
    cw, ch = tw + 2 * pad, asc + desc + 2 * pad
    img = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x = pad
    for c, w in zip(txt, widths):
        d.text((x, pad), c, font=fnt, fill=color)
        x += w + tracking
    layers = []
    if glow:
        g = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
        gd = ImageDraw.Draw(g)
        x = pad
        for c, w in zip(txt, widths):
            gd.text((x, pad), c, font=fnt, fill=glow_color)
            x += w + tracking
        g = g.filter(ImageFilter.GaussianBlur(glow))
        layers.append(g)
    if shadow:
        s = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
        sd = ImageDraw.Draw(s)
        x = pad
        for c, w in zip(txt, widths):
            sd.text((x + 2, pad + 3), c, font=fnt, fill=(0, 0, 0, 200))
            x += w + tracking
        layers.append(s.filter(ImageFilter.GaussianBlur(4)))
    base = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    for l in layers:
        base = Image.alpha_composite(base, l)
    base = Image.alpha_composite(base, img)
    return np.asarray(base).astype(np.float32) / 255.0

def blit(frame, layer, cx, cy, alpha=1.0, scale=1.0):
    """Alpha-composite a float RGBA layer centred at (cx, cy)."""
    if alpha <= 0.002:
        return
    if abs(scale - 1.0) > 1e-3:
        h, w = layer.shape[:2]
        im = Image.fromarray((layer * 255).astype(np.uint8), 'RGBA')
        im = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
        layer = np.asarray(im).astype(np.float32) / 255.0
    h, w = layer.shape[:2]
    x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    fx0, fy0 = max(0, x0), max(0, y0)
    fx1, fy1 = min(W, x0 + w), min(H, y0 + h)
    if fx1 <= fx0 or fy1 <= fy0:
        return
    l = layer[fy0 - y0:fy1 - y0, fx0 - x0:fx1 - x0]
    a = l[..., 3:4] * alpha
    frame[fy0:fy1, fx0:fx1] = frame[fy0:fy1, fx0:fx1] * (1 - a) + l[..., :3] * a

def add_glow(frame, cx, cy, radius, color, strength):
    """Additive soft radial glow."""
    r = int(radius * 3)
    x0, x1 = max(0, int(cx - r)), min(W, int(cx + r))
    y0, y1 = max(0, int(cy - r)), min(H, int(cy + r))
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    d2 = ((xx - cx) ** 2 + (yy - cy) ** 2) / (radius ** 2)
    g = np.exp(-d2)[..., None] * strength
    frame[y0:y1, x0:x1] += g * np.array(color, np.float32)

def marble(radius, color):
    """Glass marble sprite (RGBA float)."""
    s = int(radius * 2 + 8)
    yy, xx = np.mgrid[0:s, 0:s].astype(np.float32)
    c = s / 2
    dx, dy = (xx - c) / radius, (yy - c) / radius
    d = np.sqrt(dx ** 2 + dy ** 2)
    inside = np.clip((1 - d) * radius, 0, 1)  # AA edge
    col = np.array(color, np.float32)
    # body: brighter core, darker rim
    shade = 0.35 + 0.75 * np.clip(1 - d ** 1.6, 0, 1)
    rgb = col[None, None, :] * shade[..., None]
    # inner swirl / refraction band
    swirl = 0.5 + 0.5 * np.sin(6 * np.arctan2(dy, dx) + 5 * d)
    rgb += (col[None, None, :] * 0.25 + 0.05) * (swirl * np.clip(1 - d, 0, 1))[..., None]
    # specular highlight
    hl = np.exp(-(((dx + 0.35) ** 2 + (dy + 0.4) ** 2) / 0.035))
    rgb += hl[..., None] * 0.95
    # rim light bottom-right
    rim = np.clip(d - 0.82, 0, 1) * 5 * np.clip(dx + dy, 0, 1)
    rgb += rim[..., None] * col * 0.6
    rgb = np.clip(rgb, 0, 1)
    return np.dstack([rgb, inside])

def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)

def ramp(t, a, b):
    return smooth((t - a) / (b - a)) if b > a else float(t >= a)

def background(warm=(0.10, 0.03, 0.025)):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((xx - W / 2) / (W * 0.6)) ** 2 + ((yy - H * 0.45) / (H * 0.6)) ** 2)
    v = np.clip(1 - d, 0, 1) ** 1.5
    bg = np.zeros((H, W, 3), np.float32) + 0.012
    bg += v[..., None] * np.array(warm, np.float32)
    return bg

class Particles:
    def __init__(self, n=70):
        self.x = rng.uniform(0, W, n); self.y = rng.uniform(0, H, n)
        self.r = rng.uniform(1.5, 5.5, n); self.vy = rng.uniform(8, 28, n)
        self.vx = rng.uniform(-6, 6, n); self.ph = rng.uniform(0, 6.28, n)
        self.b = rng.uniform(0.15, 0.6, n)
    def draw(self, frame, t, alpha):
        if alpha <= 0: return
        for i in range(len(self.x)):
            x = (self.x[i] + self.vx[i] * t) % W
            y = (self.y[i] - self.vy[i] * t) % H
            fl = 0.6 + 0.4 * math.sin(self.ph[i] + t * 2.1)
            add_glow(frame, x, y, self.r[i], (1.0, 0.78, 0.45), self.b[i] * fl * alpha)

def finish(frame, t):
    frame += rng.normal(0, 0.012, (H, W, 1)).astype(np.float32)  # film grain
    frame[:BAR] = 0; frame[H - BAR:] = 0
    return (np.clip(frame, 0, 1) * 255).astype(np.uint8)

def encoder(path, nframes):
    return subprocess.Popen([
        'ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
        '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264',
        '-preset', 'slow', '-crf', '12', '-pix_fmt', 'yuv420p', path],
        stdin=subprocess.PIPE)

MARBLES = [((0.95, 0.18, 0.22), -170), ((1.0, 0.78, 0.15), 0), ((0.25, 0.9, 0.35), 170)]
IVORY = (246, 234, 206, 255)
GOLD = (226, 184, 104, 255)

def intro():
    dur = 7.0
    n = int(dur * FPS)
    bg = background()
    parts = Particles()
    sprites = [marble(34, c) for c, _ in MARBLES]
    tag = text_layer('MỘT CÂU CHUYỆN VỀ HÒA BÌNH  ·  A STORY OF PEACE', font('bvp300.ttf', 26), GOLD, tracking=9, shadow=False)
    title = text_layer('NHỮNG VIÊN BI SẮC MÀU', font('playfair.ttf', 104), IVORY, tracking=6,
                       glow=18, glow_color=(255, 170, 80, 150))
    sub = text_layer('Colorful Marbles', font('cormorant.ttf', 50), (236, 214, 170, 255), tracking=2)
    date = text_layer('HÀ NỘI  ·  12 NGÀY ĐÊM  ·  THÁNG 12 / 1972',
                      font('bvp300.ttf', 24), (205, 190, 165, 255), tracking=7, shadow=False)
    date_en = text_layer('Hanoi  ·  12 Days and Nights  ·  December 1972',
                      font('cormorant.ttf', 30), (190, 176, 150, 255), tracking=2, shadow=False)
    p = encoder(OUT + 'intro.mp4', n)
    for i in range(n):
        t = i / FPS
        fr = bg * (0.4 + 0.6 * ramp(t, 0, 1.5))
        parts.draw(fr, t, ramp(t, 0.3, 2.0))
        # marbles
        for k, ((col, dx), spr) in enumerate(zip(MARBLES, sprites)):
            ta = 0.7 + 0.55 * k
            a = ramp(t, ta, ta + 0.6)
            if a <= 0: continue
            cx = W / 2 + dx
            cy = 345 + 8 * math.sin(t * 1.3 + k * 2.0)
            pulse = 1 + 0.6 * math.exp(-((t - ta - 0.35) ** 2) / 0.05)
            add_glow(fr, cx, cy, 70, col, 0.55 * a * pulse)
            add_glow(fr, cx, cy, 200, col, 0.12 * a)
            blit(fr, spr, cx, cy, a, scale=0.85 + 0.15 * a)
        blit(fr, tag, W / 2, 240, ramp(t, 1.0, 2.0))
        ta = ramp(t, 2.4, 3.6)
        blit(fr, title, W / 2, 520, ta, scale=1.06 - 0.06 * ta)
        # gold rule expanding
        lw = int(520 * ramp(t, 3.0, 4.0))
        if lw > 2:
            fr[606:608, W // 2 - lw // 2: W // 2 + lw // 2] = np.array([0.88, 0.72, 0.41])
        blit(fr, sub, W / 2, 660, ramp(t, 3.3, 4.3))
        blit(fr, date, W / 2, 740, ramp(t, 3.8, 4.8))
        blit(fr, date_en, W / 2, 785, ramp(t, 4.1, 5.1))
        p.stdin.write(finish(fr, t).tobytes())
    p.stdin.close(); p.wait()

def outro():
    dur = 9.0
    n = int(dur * FPS)
    bg = background((0.09, 0.035, 0.02))
    parts = Particles(60)
    sprites = [marble(26, c) for c, _ in MARBLES]
    l1 = text_layer('Tri ân những người lính', font('playfair.ttf', 72), IVORY, tracking=2,
                    glow=14, glow_color=(255, 170, 80, 120))
    l2 = text_layer('đã viết nên hòa bình hôm nay', font('cormorant.ttf', 58), (236, 214, 170, 255), tracking=1)
    l2e = text_layer('In gratitude to the soldiers who wrote the peace we live in today',
                     font('cormorant.ttf', 36), (200, 186, 160, 255), tracking=1)
    l3t = text_layer('TẬP THỂ LỚP 4A1  ·  TRƯỜNG TIỂU HỌC GIA LÂM', font('bvp300.ttf', 26), (226, 206, 165, 255), tracking=7)
    l3 = text_layer('XIN CẢM ƠN THẦY CÔ VÀ CÁC BẠN ĐÃ LẮNG NGHE', font('bvp600.ttf', 34), GOLD, tracking=8)
    l3e = text_layer('Class 4A1 · Gia Lam Primary School thanks our teachers and classmates for listening',
                     font('cormorant.ttf', 38), (226, 206, 165, 255), tracking=1)
    l4e = text_layer('Film footage: “Colorful Marbles” – Vietnam Animation Studio',
                     font('bvp300.ttf', 20), (160, 148, 128, 255), tracking=2, shadow=False)
    l4 = text_layer('Tư liệu phim: “Những viên bi sắc màu” – Hãng phim Hoạt hình Việt Nam',
                    font('bvp300.ttf', 22), (175, 162, 140, 255), tracking=2, shadow=False)
    p = encoder(OUT + 'outro.mp4', n)
    for i in range(n):
        t = i / FPS
        out = 1 - ramp(t, 8.0, 9.0)
        fr = bg * ramp(t, 0.5, 2.0)
        parts.draw(fr, t + 3, ramp(t, 0.8, 2.5) * out)
        for k, ((col, dx), spr) in enumerate(zip(MARBLES, sprites)):
            a = ramp(t, 1.2 + 0.3 * k, 1.8 + 0.3 * k) * out
            if a <= 0: continue
            cx, cy = W / 2 + dx * 0.7, 300 + 6 * math.sin(t * 1.2 + k * 2)
            add_glow(fr, cx, cy, 60, col, 0.45 * a)
            add_glow(fr, cx, cy, 170, col, 0.10 * a)
            blit(fr, spr, cx, cy, a)
        a1 = ramp(t, 1.6, 2.8) * (1 - ramp(t, 5.0, 5.7))
        blit(fr, l1, W / 2, 470, a1, scale=1.03 - 0.03 * ramp(t, 1.6, 3.5))
        blit(fr, l2, W / 2, 565, ramp(t, 2.2, 3.4) * (1 - ramp(t, 5.0, 5.7)))
        blit(fr, l2e, W / 2, 635, ramp(t, 2.6, 3.8) * (1 - ramp(t, 5.0, 5.7)))
        blit(fr, l3t, W / 2, 440, ramp(t, 5.6, 6.4) * out)
        blit(fr, l3, W / 2, 492, ramp(t, 5.8, 6.6) * out)
        blit(fr, l3e, W / 2, 548, ramp(t, 6.0, 6.8) * out)
        blit(fr, l4, W / 2, 640, ramp(t, 6.2, 7.0) * out)
        blit(fr, l4e, W / 2, 674, ramp(t, 6.3, 7.1) * out)
        p.stdin.write(finish(fr, t).tobytes())
    p.stdin.close(); p.wait()

def caption(name, line1, line2, line3):
    """Cinematic bilingual caption PNG (transparent, full frame): VI title, VI line, EN line."""
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    f1, f2, f3 = font('bvp600.ttf', 30), font('bvp300.ttf', 24), font('cormorant.ttf', 27)
    def tracked(d, x, y, txt, fnt, fill, tr):
        for c in txt:
            d.text((x, y), c, font=fnt, fill=fill); x += fnt.getlength(c) + tr
    def tlen(txt, fnt, tr):
        return sum(fnt.getlength(c) for c in txt) + tr * (len(txt) - 1)
    w = max(tlen(line1, f1, 6), tlen(line2, f2, 3), tlen(line3, f3, 1))
    x = W - 90 - w
    y = BAR + 50
    sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.rounded_rectangle([x - 40, y - 28, x + w + 40, y + 136], radius=30, fill=(0, 0, 0, 125))
    tracked(sd, x + 2, y + 3, line1, f1, (0, 0, 0, 230), 6)
    tracked(sd, x + 2, y + 58, line2, f2, (0, 0, 0, 230), 3)
    tracked(sd, x + 2, y + 93, line3, f3, (0, 0, 0, 230), 1)
    sd.rectangle([x + 2, y + 47, x + 2 + 70, y + 49], fill=(0, 0, 0, 200))
    sh = sh.filter(ImageFilter.GaussianBlur(18))
    img = Image.alpha_composite(img, sh)
    d = ImageDraw.Draw(img)
    tracked(d, x, y, line1, f1, (248, 238, 214, 255), 6)
    d.rectangle([x, y + 45, x + 70, y + 47], fill=GOLD)
    tracked(d, x, y + 55, line2, f2, (232, 205, 150, 255), 3)
    tracked(d, x, y + 90, line3, f3, (214, 200, 176, 255), 1)
    img.save(OUT + name)

if __name__ == '__main__':
    what = sys.argv[1]
    if what == 'intro': intro()
    elif what == 'outro': outro()
    elif what == 'captions':
        caption('cap1.png', 'HÀ NỘI  ·  HANOI', '18 tháng 12 năm 1972', 'December 18, 1972')
        caption('cap2.png', '12 NGÀY ĐÊM', '“Điện Biên Phủ trên không”', '12 Days and Nights – “Dien Bien Phu in the Air”')
        caption('cap3.png', '22 THÁNG 12', 'Ngày thành lập Quân đội Nhân dân Việt Nam', 'Founding Day of the Vietnam People’s Army')
