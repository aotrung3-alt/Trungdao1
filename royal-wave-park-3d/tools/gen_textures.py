"""Sinh bộ texture PBR dùng chung (tileable) cho RoyalWavePark3D.
Chạy: python3 tools/gen_textures.py  → textures/*.jpg|png
Tất cả texture là THỦ TỤC (procedural), không lấy từ nguồn có bản quyền.
"""
import numpy as np
from PIL import Image
import os, json

OUT = os.path.join(os.path.dirname(__file__), '..', 'textures')
os.makedirs(OUT, exist_ok=True)
rs = np.random.RandomState(20261209)


def fbm(n, octaves=6, beta=2.0, seed=None):
    """Nhiễu fractal tuần hoàn (tileable) qua lọc phổ FFT."""
    r = np.random.RandomState(seed) if seed is not None else rs
    w = r.randn(n, n)
    f = np.fft.fft2(w)
    kx = np.fft.fftfreq(n)[:, None]; ky = np.fft.fftfreq(n)[None, :]
    k = np.sqrt(kx ** 2 + ky ** 2); k[0, 0] = 1
    f *= 1.0 / k ** beta
    f[0, 0] = 0
    out = np.real(np.fft.ifft2(f))
    out -= out.min(); out /= out.max()
    return out


def normal_from_height(h, strength=4.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    nz = np.ones_like(h)
    l = np.sqrt(dx ** 2 + dy ** 2 + nz ** 2)
    n = np.stack([-dx / l, dy / l, nz / l], -1)  # OpenGL convention (Y+)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def save(arr, name, q=88):
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    p = os.path.join(OUT, name)
    if name.endswith('.jpg'):
        img.save(p, quality=(92 if 'normal' in name else q), optimize=True)
    else:
        img.save(p, optimize=True)
    return p


def colorize(t, stops):
    """t∈[0,1] → màu theo các mốc [(t, (r,g,b))]"""
    out = np.zeros(t.shape + (3,))
    ts = [s[0] for s in stops]
    for c in range(3):
        out[..., c] = np.interp(t, ts, [s[1][c] for s in stops])
    return out


N = 512
manifest = {}

# ---------- ĐÁ NÚI (rock) ----------
h_big = fbm(N, beta=1.6, seed=1)
h_fine = fbm(N, beta=1.0, seed=2)
cracks = np.abs(fbm(N, beta=1.8, seed=3) - 0.5) * 2
cracks = 1 - np.clip(cracks * 6, 0, 1) ** 0.5   # đường nứt
strata = 0.5 + 0.5 * np.sin((np.arange(N)[:, None] / N) * np.pi * 2 * 9 + h_big * 9)  # vân lớp đá
h_rock = 0.55 * h_big + 0.25 * h_fine + 0.12 * strata - 0.35 * cracks
h_rock = (h_rock - h_rock.min()) / (h_rock.max() - h_rock.min())
alb = colorize(h_rock, [(0, (78, 66, 58)), (0.35, (122, 104, 88)), (0.6, (158, 138, 116)), (0.85, (186, 170, 150)), (1, (205, 192, 172))])
alb *= (0.85 + 0.15 * fbm(N, beta=0.6, seed=4))[..., None]
alb[..., 0] += 10 * fbm(N, beta=2.2, seed=5)  # ánh đỏ đất
manifest['rock_albedo'] = save(alb, 'rock_albedo.jpg')
manifest['rock_normal'] = save(normal_from_height(h_rock, 6.0), 'rock_normal.jpg')
rough = 0.75 + 0.2 * h_fine - 0.15 * cracks
manifest['rock_roughness'] = save(np.repeat((np.clip(rough, 0, 1) * 255)[..., None], 3, -1), 'rock_roughness.jpg')

# ---------- MÁI LÁ (thatch) ----------
y = np.arange(N)[:, None] / N; x = np.arange(N)[None, :] / N
strand = fbm(N, beta=0.4, seed=6)
# kéo dãn nhiễu theo trục dọc → sợi lá
strand = np.array(Image.fromarray((strand * 255).astype(np.uint8)).resize((N, N // 12)).resize((N, N), Image.BICUBIC)) / 255.0
fine = np.array(Image.fromarray((fbm(N, beta=0.2, seed=13) * 255).astype(np.uint8)).resize((N, N // 4)).resize((N, N), Image.BICUBIC)) / 255.0
strand = 0.6 * strand + 0.4 * fine
layers = (y * 8 + 0.06 * np.sin(x * np.pi * 2 * 14) + 0.05 * strand) % 1.0  # các lớp lợp chồng
shade = 0.65 + 0.35 * layers ** 0.6
h_th = strand * 0.7 + layers * 0.3
alb = colorize(strand, [(0, (92, 66, 34)), (0.4, (150, 112, 60)), (0.7, (186, 148, 88)), (1, (214, 182, 120))]) * shade[..., None]
manifest['thatch_albedo'] = save(alb, 'thatch_albedo.jpg')
manifest['thatch_normal'] = save(normal_from_height(h_th, 5.0), 'thatch_normal.jpg')

# ---------- CÁT TRẮNG ----------
g = fbm(N, beta=0.3, seed=7); r = fbm(N, beta=1.4, seed=8)
alb = colorize(0.6 * g + 0.4 * r, [(0, (214, 206, 190)), (0.5, (236, 230, 216)), (1, (250, 247, 240))])
speck = (rs.rand(N, N) > 0.985)[..., None] * np.array([-40, -45, -50])
manifest['sand_albedo'] = save(alb + speck, 'sand_albedo.jpg')
manifest['sand_normal'] = save(normal_from_height(0.5 * g + 0.5 * fbm(N, beta=1.8, seed=9), 2.0), 'sand_normal.jpg')

# ---------- NORMAL MẶT NƯỚC (tileable) ----------
hw = np.zeros((N, N))
for i, (fx, fy, a) in enumerate([(3, 1, 1), (1, 4, .8), (5, -2, .5), (-4, 3, .5), (7, 5, .3), (-9, 6, .25), (11, -13, .15)]):
    hw += a * np.sin(2 * np.pi * (fx * x + fy * y) + i * 1.7)
hw += 0.6 * fbm(N, beta=1.2, seed=10)
hw = (hw - hw.min()) / (hw.max() - hw.min())
manifest['water_normal'] = save(normal_from_height(hw, 3.0), 'water_normal.jpg')

# ---------- LÁT GẠCH ĐƯỜNG ĐI ----------
tile = 64
gx = (np.arange(N) % tile)[None, :]; gy = (np.arange(N) % tile)[:, None]
off = ((np.arange(N) // tile) % 2)[:, None] * (tile // 2)
gx2 = (np.arange(N)[None, :] + off) % tile
grout = ((gx2 < 3) | (gy < 3)).astype(float)
base = colorize(fbm(N, beta=1.0, seed=11), [(0, (196, 186, 170)), (1, (226, 218, 204))])
base = base * (1 - grout[..., None] * 0.35)
manifest['paving_albedo'] = save(base, 'paving_albedo.jpg')

# ---------- TẤM MÀU CẦU (mosaic kính màu như ảnh cầu vòm) ----------
M = 256
cols = np.array([(255, 196, 0), (0, 170, 220), (240, 60, 120), (120, 200, 60), (255, 120, 20), (40, 90, 200), (0, 200, 170), (250, 230, 60)])
cell = 32
img = np.zeros((M, M, 3))
for i in range(M // cell):
    for j in range(M // cell):
        c = cols[rs.randint(len(cols))]
        # chia ô thành 2 tam giác màu
        c2 = cols[rs.randint(len(cols))]
        yy, xx = np.mgrid[0:cell, 0:cell]
        tri = (xx > yy) if rs.rand() > .5 else (xx + yy < cell)
        blk = np.where(tri[..., None], c, c2)
        img[i * cell:(i + 1) * cell, j * cell:(j + 1) * cell] = blk
frame = ((np.arange(M) % cell < 2)[None, :] | (np.arange(M) % cell < 2)[:, None])
img[frame] = (235, 240, 245)
manifest['bridge_panel'] = save(img, 'bridge_panel.png')

# ---------- GỖ ----------
wn = fbm(N, beta=0.5, seed=12)
wn = np.array(Image.fromarray((wn * 255).astype(np.uint8)).resize((N, N // 16)).resize((N, N), Image.BILINEAR)) / 255.0
grain = 0.5 + 0.5 * np.sin(y * 80 + wn * 6)
alb = colorize(0.6 * wn + 0.4 * grain, [(0, (110, 72, 42)), (1, (176, 128, 80))])
planks = ((np.arange(N) % 64) < 2)[:, None]
alb = alb * (1 - planks[..., None] * 0.5)
manifest['wood_albedo'] = save(alb, 'wood_albedo.jpg')

meta = {k: os.path.basename(v) for k, v in manifest.items()}
meta['_note'] = 'Texture thủ tục tileable 512px (bridge_panel 256px). Normal map quy ước OpenGL (+Y). Sinh lại: python3 tools/gen_textures.py'
json.dump(meta, open(os.path.join(OUT, 'textures.json'), 'w'), indent=1, ensure_ascii=False)
for k, v in manifest.items():
    print(k, os.path.getsize(v) // 1024, 'KB')
