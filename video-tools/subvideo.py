"""Render bilingual karaoke subtitles (cues.json) as a 1920x360 RGBA ffv1 strip on the film timeline."""
import json, sys, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
F = '/tmp/claude-0/s/710408272720/scratchpad/fonts/'
FEN = ImageFont.truetype(F + 'bvp600.ttf', 46)
FVI = ImageFont.truetype(F + 'cormorant.ttf', 42)
W, H, Y0 = 1920, 360, 720            # strip covers y 720..1080 of the output frame
CX, MAXW = 1100, 1400                # right of the presenter card
WHITE = (252, 248, 238); GOLD = (246, 198, 102); VIC = (236, 218, 182)
FPS, N = 30, int(sys.argv[1]) if len(sys.argv) > 1 else 16622
cues = json.load(open('cues.json'))

y = np.arange(H) + Y0
GRAD = (np.clip((y - 760) / (1030 - 760), 0, 1) ** 1.3 * 0.66)[:, None] * np.ones((1, W))

def wrap(words):
    sp = FEN.getlength(' '); lines, cur, wid = [], [], 0
    for i, w in enumerate(words):
        lw = FEN.getlength(w)
        if cur and wid + sp + lw > MAXW: lines.append(cur); cur, wid = [], 0
        wid += (sp if cur else 0) + lw; cur.append(i)
    lines.append(cur)
    if len(lines) == 2 and len(lines[1]) < 3:  # balance a short widow
        lines = [lines[0][:-2], lines[0][-2:] + lines[1]]
    return lines

def text_layer(q, cur, dy):
    words = q['en']; lines = wrap(words)
    img = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(img)
    sh = Image.new('RGBA', (W, H)); sd = ImageDraw.Draw(sh)
    sp = FEN.getlength(' ')
    vi_y = 218 if len(lines) == 1 else 250
    ys = [150] if len(lines) == 1 else [118, 176]
    for ln, yy in zip(lines, ys):
        tw = sum(FEN.getlength(words[i]) for i in ln) + sp * (len(ln) - 1)
        x = CX - tw / 2
        for i in ln:
            w = words[i]
            if i < cur: col = WHITE + (255,)
            elif i == cur: col = GOLD + (255,)
            else: col = WHITE + (105,)
            sd.text((x + 2, yy + 3 + dy), w, font=FEN, fill=(0, 0, 0, 230 if i <= cur else 110),
                    stroke_width=3, stroke_fill=(0, 0, 0, 200 if i <= cur else 90))
            d.text((x, yy + dy), w, font=FEN, fill=col)
            x += FEN.getlength(w) + sp
    vw = FVI.getlength(q['vi'])
    sd.text((CX - vw / 2 + 2, vi_y + 3 + dy), q['vi'], font=FVI, fill=(0, 0, 0, 230), stroke_width=3, stroke_fill=(0, 0, 0, 190))
    d.text((CX - vw / 2, vi_y + dy), q['vi'], font=FVI, fill=VIC + (255,))
    sh = sh.filter(ImageFilter.GaussianBlur(3.5))
    return np.asarray(Image.alpha_composite(sh, img)).astype(np.float32) / 255

cache = {}
def frame(t):
    # gradient: shown while any cue is (nearly) on screen, eased
    g = 0.0; out = None
    for k, q in enumerate(cues):
        a0, a1 = q['start'], q['end']
        g = max(g, np.clip(min(t - (a0 - 0.6), (a1 + 0.6) - t) / 0.6, 0, 1))
        if a0 <= t < a1:
            fa = min(1, (t - a0) / 0.22, (a1 - t) / 0.22)
            cur = sum(1 for tt in q['t'] if tt <= t) - 1
            dy = int(round((1 - min(1, (t - a0) / 0.22)) * 10))
            key = (k, cur, dy)
            if key not in cache:
                if len(cache) > 400: cache.clear()
                cache[key] = text_layer(q, cur, dy)
            out = (cache[key], fa)
    g = g * g * (3 - 2 * g)
    rgba = np.zeros((H, W, 4), np.float32); rgba[..., 3] = GRAD * g
    if out is not None:
        L, fa = out; la = L[..., 3:4] * fa
        rgba[..., :3] = L[..., :3] * la                      # premultiplied over black gradient
        rgba[..., 3:4] = la + rgba[..., 3:4] * (1 - la)
        rgba[..., :3] /= np.maximum(rgba[..., 3:4], 1e-6)
    return (np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8)

if __name__ == '__main__':
    if len(sys.argv) > 2:   # preview: python3 subvideo.py N t out.png
        Image.fromarray(frame(float(sys.argv[2]))).save(sys.argv[3]); sys.exit()
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W}x{H}',
                          '-r', str(FPS), '-i', '-', '-c:v', 'ffv1', '-pix_fmt', 'bgra', 'subs.mkv'], stdin=subprocess.PIPE)
    blank = None
    for n in range(N):
        t = n / FPS
        active = any(q['start'] - 0.7 <= t < q['end'] + 0.7 for q in cues)
        if not active:
            if blank is None: blank = np.zeros((H, W, 4), np.uint8).tobytes()
            p.stdin.write(blank)
        else:
            p.stdin.write(frame(t).tobytes())
        if n % 1500 == 0: print(n, flush=True)
    p.stdin.close(); p.wait()
