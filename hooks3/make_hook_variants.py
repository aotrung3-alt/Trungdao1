#!/usr/bin/env python3
"""
3 phiên bản HOOK khác nhau cho 1 video – Astonish Premium Edition Grease Lifter (tẩy dầu mỡ lưới hút mùi)

  source.mp4 (30s)  ->  final_grease_V1_ketqua.mp4    hook "kết quả lên đầu": đường khăn lau mở vệt sạch + J-cut câu hỏi
                        final_grease_V2_cauhoi.mp4    hook "talking-head": host hỏi, punch-in mạnh + rung
                        final_grease_V3_truocsau.mp4  hook "trước/sau trong 1 khung": lưới nửa lau – nửa chưa
  (+ file .srt riêng cho từng bản)   1080x1920, 30fps, H.264, AAC 48kHz, -14 LUFS
  Chống trùng lặp: mỗi bản có THỨ TỰ CẢNH, bộ cảnh, độ dài, kiểu phụ đề, kiểu pill, chuyển động khung,
  tông màu và nhạc nền khác nhau (không lật/crop đổi khung). Đã cắt khoảng lặng và BỎ HẲN câu nói giá.

Cần: ffmpeg >= 5, Python 3.8+, numpy, scipy, Pillow (có libraqm)
Chạy:  python3 make_hook_variants.py                # cả 3 bản
       python3 make_hook_variants.py --only V2      # 1 bản
       python3 make_hook_variants.py --bgm nhac.mp3 | --no-bgm
"""
import argparse
import glob
import json
import os
import re
import subprocess
import sys
import tempfile

import numpy as np
import scipy.io.wavfile as wavfile
from scipy import signal
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
# ================================ ĐƯỜNG DẪN (sửa tại đây) ================================
SOURCE = os.path.join(HERE, "source.mp4")
OUT_FMT = os.path.join(HERE, "final_grease_{key}_{slug}.mp4")
FONT_XBOLD = os.path.join(HERE, "..", "fonts", "BeVietnamPro-ExtraBold.ttf")
FONT_BOLD = os.path.join(HERE, "..", "fonts", "BeVietnamPro-Bold.ttf")
BGM_GLOBS = ["bgm.mp3", "bgm.m4a", "bgm.wav", "*lofi*.mp3", "*.mp3"]
# ==========================================================================================

W, H, FPS, SR = 1080, 1920, 30, 48000
TARGET_LUFS = -14.0
SAFE = dict(left=60, top=150, right=W - 140, bottom=H - 260)     # x 60–940, y 150–1660
SAFE_CX = (SAFE["left"] + SAFE["right"]) // 2
SUB_Y = 1450
SUB_SIZE = 62
WHITE, BLACK = (255, 255, 255), (0, 0, 0)
YELLOW = (0xFF, 0xD4, 0x00)
KEYWORDS = ["bẩn thế này", "chà bao giờ sạch", "dầu mỡ", "nhớp nháp", "astonish", "xịt lên",
            "1 đến 2 phút", "đường khăn lau", "cháy khét", "bấm giỏ hàng"]
SFX_THUMP_DB, SFX_WHOOSH_DB, SFX_CLICK_DB, SFX_DING_DB = -13, -17, -15, -17
BGM_REL_DB, BGM_END_REL_DB, BGM_START, BGM_FADE_OUT = -22, -17, 2.0, 0.6

# --------------------------------------------------------------------------------------------
# MỐC NGUỒN (đo năng lượng âm thanh + whisper + scene-cut 10.17/13.96/15.33/18.54/20.17/24.08s)
# Mỗi đoạn: a = các mẩu TIẾNG nguồn [(in, out)], v = giây bắt đầu HÌNH (mặc định = a[0][0]),
#           v_end = hình không được vượt quá mốc này (tự làm chậm nếu thiếu hình), fx = hiệu ứng.
# --------------------------------------------------------------------------------------------
HOOK_Q = [(0.30, 1.50), (1.74, 2.52)]          # "Máy hút mùi bẩn thế này, | chà bao giờ sạch?" (bỏ lặng 0.24s)
FACE_FILTER = (480, 900)                        # điểm giữa mặt host và tấm lưới bẩn (punch-in V2)
WIPE = (560, 1000)                              # vệt khăn lau (V1)

SEG = {
    "b1": dict(a=[(3.92, 7.12)], pill="before"),                 # Dầu mỡ đóng thành từng lớp, lau mãi vẫn nhớp nháp!
    "b2": dict(a=[(10.22, 11.72)], pill="product"),              # Em dùng Astonish của Anh này,
    "b3": dict(a=[(12.00, 13.88)], pill="product"),              # xịt lên, đợi 1 đến 2 phút.
    "b4": dict(a=[(15.36, 18.50)], pill="wait"),                 # Đây, các chị nhìn đường khăn lau này.
    "b6": dict(a=[(18.58, 19.50)], pill="wait", reveal=True),    # lưới nửa sạch (không lời)
    "b7": dict(a=[(20.45, 23.55)], pill="uses"),                 # Dùng cả cho mặt bếp, kính bếp và vết cháy khét.
    "b8": dict(a=[(24.28, 25.66)], cta=True),                    # Chai 750 ml,   (cắt "khoảng 150k, 150k")
    "b9": dict(a=[(27.85, 29.60)], cta=True),                    # host cười, giơ chai (không lời) – CTA
}


def seq(*items):
    out = []
    for it in items:
        name, kw = (it, {}) if isinstance(it, str) else it
        out.append(dict(SEG[name], name=name, **kw))
    return out


VARIANTS = {
    # V1 – NGẮN & NHANH (~12s): kết quả lên đầu -> tên SP -> cách dùng -> công dụng -> CTA. Khung tĩnh, màu gốc.
    "V1": dict(slug="ketqua",
               hook=[dict(name="hook", a=HOOK_Q, v=16.55, v_end=18.52, fx=("zoom", 1.0, 1.08, WIPE))],
               title=[("MỠ BÁM CẢ LỚP", WHITE), ("LAU 1 ĐƯỜNG THẾ NÀY", YELLOW)],
               body=seq("b2", "b3", "b7", "b8", ("b9", dict(a=[(27.85, 28.95)]))),
               subs="stroke", pill="dark-left", body_fx=None, grade="",
               music=dict(bpm=100, prog=0, seed=11),
               sfx=[("whoosh", 0.0), ("click", 0.05)]),
    # V2 – KỂ CHUYỆN (~17s): host hỏi -> vấn đề -> SP -> xịt -> lau -> kết quả để CUỐI làm cao trào -> CTA.
    #      Không có đoạn công dụng. Mỗi cảnh đẩy vào chậm, tông ấm, phụ đề hộp trắng chữ đen.
    "V2": dict(slug="cauhoi",
               hook=[dict(name="hook", a=[HOOK_Q[0]], fx="punch"),
                     dict(name="hook2", a=[HOOK_Q[1]], fx=("zoom", 1.18, 1.18, FACE_FILTER))],
               title=[("MÁY HÚT MÙI BẨN THẾ NÀY", WHITE), ("CHÀ BAO GIỜ SẠCH?", YELLOW)],
               body=seq("b1", "b2", "b3", "b4", "b6", "b8", "b9"),
               subs="box", pill="light-left", body_fx=("push",), grade="colorbalance=rm=0.025:bm=-0.03",
               music=dict(bpm=76, prog=1, seed=23),
               sfx=[("thump", 0.0)]),
    # V3 – TRƯỚC/SAU (~15s): lưới nửa lau -> vấn đề -> xịt -> lau -> "Chai 750 ml, dùng cả cho bếp..." + CTA.
    #      Không có câu tên SP & cảnh cười cuối. Khung đẩy/kéo xen kẽ, tông mát, phụ đề CHỮ IN, pill bên phải.
    "V3": dict(slug="truocsau",
               hook=[dict(name="hook", a=HOOK_Q, v=18.56, v_end=20.15, fx=("zoom", 1.0, 1.04, (540, 960)),
                          tags=True)],
               title=[("CÙNG 1 TẤM LƯỚI", WHITE), ("NỬA LAU – NỬA CHƯA", YELLOW)],
               body=seq("b1", "b3", "b4", "b8", ("b7", dict(a=[(20.45, 24.00)], cta=True))),
               subs="caps", pill="dark-right", body_fx=("alt",), grade="eq=saturation=1.05,colorbalance=rm=-0.02:bm=0.025",
               music=dict(bpm=92, prog=2, seed=37),
               sfx=[("whoosh", 0.0), ("ding", 0.45)]),
}

# PHỤ ĐỀ – mốc TIẾNG nguồn, chính tả đã sửa theo lời nói (whisper: "trà"->chà, "nhớp nhá"->nhớp nháp,
# "astonix của anh"->Astonish của Anh, "sịt"->xịt, "trái khét"->cháy khét, "Trái 750mm"->Chai 750 ml)
SUBS = [
    (0.36, 0.92, "Máy hút mùi"), (0.92, 1.48, "bẩn thế này,"), (1.78, 2.46, "chà bao giờ sạch?"),
    (3.98, 4.75, "Dầu mỡ đóng"), (4.75, 5.66, "thành từng lớp,"), (5.94, 7.06, "lau mãi vẫn nhớp nháp!"),
    (10.36, 11.00, "Em dùng Astonish"), (11.00, 11.64, "của Anh này,"),
    (12.08, 12.50, "xịt lên,"), (12.82, 13.76, "đợi 1 đến 2 phút."),
    (15.66, 16.60, "Đây, các chị nhìn"), (16.60, 17.40, "đường khăn lau này."),
    (20.60, 21.60, "Dùng cả cho mặt bếp,"), (21.86, 22.50, "kính bếp"), (22.50, 23.44, "và vết cháy khét."),
    (24.40, 25.58, "Chai 750 ml,"),
]
SUB_LEFT = {"kính bếp", "và vết cháy khét."}
PILLS = {"before": ("Trước khi xịt", (235, 50, 40)), "product": ("Astonish Grease Lifter 750 ml", None),
         "wait": ("Xịt – đợi 1–2 phút – lau", None), "uses": ("Mặt bếp · kính bếp · vết cháy khét", None)}


# ============================================================================ tiện ích (chữ, SFX, nhạc)
def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


_fonts = {}


def get_font(kind, size):
    path = {"x": FONT_XBOLD, "b": FONT_BOLD}[kind]
    if (path, size) not in _fonts:
        try:
            _fonts[(path, size)] = ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)
        except Exception:
            _fonts[(path, size)] = ImageFont.truetype(path, size)
    return _fonts[(path, size)]


def highlight_spans(text, base=WHITE, hi=YELLOW):
    low = text.lower()
    marks = [False] * len(text)
    for kw in sorted(KEYWORDS, key=len, reverse=True):
        for m in re.finditer(r"(?<!\w)" + re.escape(kw) + r"(?!\w)", low):
            for i in range(m.start(), m.end()):
                marks[i] = True
    spans = []
    for ch, mk in zip(text, marks):
        col = hi if mk else base
        if spans and spans[-1][1] == col:
            spans[-1][0] += ch
        else:
            spans.append([ch, col])
    return spans


def render_lines(lines, stroke_ratio=0.12, max_w=None, box=None, pad=(0, 0), gap=0.06, dot=None):
    """lines: [(spans, kind, size)] – chữ viền đen + bóng đổ; box = nền pill bo tròn."""
    scale = 1.0
    while True:
        built = []
        for spans, kind, size in lines:
            f = get_font(kind, int(size * scale))
            sw = max(2, int(f.size * stroke_ratio)) if box is None else 0
            built.append((spans, f, sw, sum(f.getlength(t) for t, _ in spans) + 2 * sw))
        dot_w = int(built[0][1].size * 0.85) if dot else 0
        bw = max(b[3] for b in built) + 2 * pad[0] + dot_w
        if max_w is None or bw <= max_w or scale < 0.55:
            break
        scale -= 0.03
    heights = [sum(f.getmetrics()) + 2 * sw for _, f, sw, _ in built]
    g = int(lines[0][2] * scale * gap)
    bh = sum(heights) + g * (len(built) - 1) + 2 * pad[1]
    sh = 20
    img = Image.new("RGBA", (int(bw) + 2 * sh, int(bh) + 2 * sh), (0, 0, 0, 0))
    txt = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(txt)
    if box is not None:
        d.rounded_rectangle([sh, sh, sh + bw, sh + bh], int(bh / 2), fill=box)
    if dot:
        r = int(built[0][1].size * 0.24)
        cx, cy = sh + pad[0] + r, sh + bh / 2
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=dot)
    y = sh + pad[1]
    for (spans, f, sw, w), lh in zip(built, heights):
        x = sh + pad[0] + dot_w + (bw - 2 * pad[0] - dot_w - w) / 2 + sw
        for t, col in spans:
            dark = sum(col[:3]) < 200
            d.text((x, y + sw), t, font=f, fill=col, stroke_width=0 if dark else sw, stroke_fill=BLACK)
            x += f.getlength(t)
        y += lh + g
    alpha = txt.getchannel("A").filter(ImageFilter.GaussianBlur(6))
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    shadow.putalpha(alpha.point(lambda v: int(v * 0.6)))
    off = Image.new("RGBA", img.size, (0, 0, 0, 0))
    off.paste(shadow, (3, 5))                      # đổ bóng lệch xuống
    return Image.alpha_composite(Image.alpha_composite(img, off), txt), sh


def make_arrow(size=120):
    pts = [(0.86, 0.06), (0.98, 0.18), (0.42, 0.74), (0.62, 0.94), (0.06, 0.94), (0.06, 0.38), (0.26, 0.58)]
    pad = 20
    img = Image.new("RGBA", (size + 2 * pad, size + 2 * pad), (0, 0, 0, 0))
    ImageDraw.Draw(img).polygon([(pad + x * size, pad + y * size) for x, y in pts],
                                fill=YELLOW + (255,), outline=BLACK, width=8)
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sh.putalpha(img.getchannel("A").filter(ImageFilter.GaussianBlur(6)).point(lambda v: int(v * 0.5)))
    return Image.alpha_composite(sh, img), pad


def ease_out_back(p, c1=1.7):
    return 1 + (c1 + 1) * (p - 1) ** 3 + c1 * (p - 1) ** 2


def composite(frame, items, t):
    base = Image.fromarray(frame).convert("RGBA")
    for it in items:
        if not (it["t0"] <= t < it["t1"]):
            continue
        im, x, y = it["img"], it["x"], it["y"]
        local = t - it["t0"]
        a, s, dx, dy = 1.0, 1.0, 0, 0
        an = it["anim"]
        if an == "fade":
            a = min(1.0, local / 0.18)
        elif an == "hookpop":
            s = 0.82 + 0.18 * ease_out_back(min(1.0, local / 0.3))
        elif an == "pop":
            s = 0.6 + 0.4 * ease_out_back(min(1.0, local / 0.28))
            a = min(1.0, local / 0.1)
        elif an == "sub":
            s = 0.9 + 0.1 * ease_out_back(min(1.0, local / 0.14))
        elif an == "arrow":
            s = 0.5 + 0.5 * ease_out_back(min(1.0, local / 0.3))
            b = 14 * abs(np.sin(np.pi * local / 0.55))
            dx, dy = -b, b
        if it.get("fade_out", True) and an != "sub" and it["t1"] - t < 0.15:
            a = min(a, max(0.0, (it["t1"] - t) / 0.15))
        if s != 1.0 or a != 1.0:
            im2 = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.BILINEAR) \
                if s != 1.0 else im.copy()
            if a < 1.0:
                im2.putalpha(im2.getchannel("A").point(lambda v: int(v * a)))
            x += (im.width - im2.width) // 2
            y += (im.height - im2.height) // 2
            im = im2
        base.alpha_composite(im, (int(x + dx), int(y + dy)))
    return np.asarray(base.convert("RGB"))


def srt_time(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def loudness(path, extra=None, af=None):
    cmd = ["ffmpeg", "-hide_banner"] + (extra or []) + ["-i", path, "-af",
           (af + "," if af else "") + "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"]
    out = subprocess.run(cmd, capture_output=True, text=True).stderr
    return json.loads(out[out.rfind("{"):out.rfind("}") + 1])


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


PROGS = [([[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]], [38, 31, 36, 33]),
         ([[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]], [33, 29, 36, 31]),
         ([[64, 67, 71, 74], [60, 64, 67, 71], [62, 65, 69, 72], [59, 62, 67, 69]], [40, 36, 38, 31])]


def synth_lofi(dur, bpm=88, prog=0, seed=7):
    """Nhạc nền lo-fi nhẹ tự tổng hợp (không bản quyền): pad hợp âm + bass + pluck + hi-hat mềm."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    L, R = np.zeros(n), np.zeros(n)
    beat = 60 / bpm
    bar = 4 * beat
    prog, bass = PROGS[prog]
    t0, k = 0.0, 0
    while t0 < dur:
        ch, bn = prog[k % 4], bass[k % 4]
        i0 = int(t0 * SR)
        ln = min(int((bar + 1.0) * SR), n - i0)
        tt = np.arange(ln) / SR
        env = np.minimum(tt / 0.5, 1) * np.exp(-np.maximum(tt - bar, 0) * 3)
        for m in ch:
            f = midi(m) * (1 + 0.002 * np.sin(2 * np.pi * 0.7 * tt))       # wow nhẹ kiểu băng cát-xét
            wv = (np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.15 * np.sin(4 * np.pi * np.cumsum(f) / SR)) * env * 0.03
            L[i0:i0 + ln] += wv
            R[i0:i0 + ln] += wv
        wb = np.sin(2 * np.pi * midi(bn) * tt) * np.exp(-tt * 1.0) * 0.11
        L[i0:i0 + ln] += wb
        R[i0:i0 + ln] += wb
        for st in range(8):
            ts = t0 + st * beat / 2
            if ts >= dur:
                break
            j0 = int(ts * SR)
            m = min(int(0.6 * SR), n - j0)
            tn = np.arange(m) / SR
            if st in (1, 3, 4, 6):
                f = midi(ch[[0, 2, 1, 3, 2, 1, 3, 2][st]] + 12)
                wv = np.sin(2 * np.pi * f * tn) * np.exp(-tn * 6) * 0.045 * (0.7 + 0.3 * rng.random())
                p = 0.3 + 0.4 * (st % 2)
                L[j0:j0 + m] += wv * (1 - p)
                R[j0:j0 + m] += wv * p
            hh = rng.standard_normal(min(int(0.05 * SR), n - j0)) * np.exp(-np.arange(min(int(0.05 * SR), n - j0)) / SR * 90) * 0.012
            L[j0:j0 + len(hh)] += hh
            R[j0:j0 + len(hh)] += hh
        t0 += bar
        k += 1
    mix = np.stack([L, R], 1)
    b, a = signal.butter(2, 5500 / (SR / 2), "low")
    return signal.lfilter(b, a, mix, axis=0)


def load_bgm(path, dur, tmp):
    out = os.path.join(tmp, "bgm_src.wav")
    run(["ffmpeg", "-v", "error", "-y", "-stream_loop", "-1", "-i", path, "-t", f"{dur:.3f}",
         "-ac", "2", "-ar", str(SR), "-c:a", "pcm_f32le", out])
    return wavfile.read(out)[1].astype(np.float64)


def sfx_thump():
    t = np.arange(int(0.5 * SR)) / SR
    f = 48 + 90 * np.exp(-t * 22)
    w = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7) * (1 - np.exp(-t * 900))
    w += 0.15 * np.random.default_rng(2).standard_normal(len(t)) * np.exp(-t * 60)   # "đập" đầu
    return np.stack([w, w], 1)


def sfx_whoosh(d=0.42):
    rng = np.random.default_rng(1)
    n = int(d * SR)
    t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    out, zi = np.zeros(n), None
    for i in range(0, n, 256):
        fc = 500 + 3500 * np.sin(np.pi * min(i / n * 1.1, 1)) ** 1.5
        b, a = signal.butter(2, [fc * 0.6 / (SR / 2), min(fc * 1.6, 20000) / (SR / 2)], "band")
        if zi is None:
            zi = np.zeros(max(len(a), len(b)) - 1)
        out[i:i + 256], zi = signal.lfilter(b, a, nz[i:i + 256], zi=zi)
    w = out * np.sin(np.pi * t / d) ** 2
    return np.stack([w * (1 - 0.6 * t / d), w * (0.4 + 0.6 * t / d)], 1)


def sfx_click():
    t = np.arange(int(0.09 * SR)) / SR
    f = 1800 + 2500 * np.exp(-t * 120)
    w = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 70) * (1 - np.exp(-t * 4000))
    return np.stack([w, w], 1)


def sfx_ding():
    t = np.arange(int(1.2 * SR)) / SR
    f = midi(88)
    w = (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(4 * np.pi * f * t) * np.exp(-t * 5)
         + 0.2 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 9))
    w *= np.exp(-t * 3.4) * (1 - np.exp(-t * 800))
    return np.stack([w, w], 1)


def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)


def voice_rms_db(v):
    m = v.mean(1)
    win = int(0.05 * SR)
    r = np.sqrt((m[:len(m) // win * win].reshape(-1, win) ** 2).mean(1))
    return 20 * np.log10(np.sqrt((r[20 * np.log10(r + 1e-9) > -30] ** 2).mean()))


def at_level(clip, ref, rel):
    m = np.abs(clip).mean(1)
    return clip * 10 ** ((ref + rel - rms_db(clip[m > m.max() * 0.1])) / 20)


def place(buf, clip, t0):
    i = max(0, int(round(t0 * SR)))
    j = min(i + len(clip), len(buf))
    buf[i:j] += clip[:j - i]


def find_bgm(arg):
    if arg:
        return arg if os.path.isfile(arg) else None
    for g in BGM_GLOBS:
        for p in sorted(glob.glob(os.path.join(HERE, g))):
            return p
    return None


# ============================================================================ timeline
def build_timeline(segs):
    t = 0
    for s in segs:
        s["dur_a"] = sum(b - a for a, b in s["a"])
        s["n"] = int(round(s["dur_a"] * FPS))
        s["t0"], s["t1"] = t / FPS, (t + s["n"]) / FPS
        v = s.get("v", s["a"][0][0])
        need = s["n"] / FPS
        avail = s.get("v_end", v + need) - v
        s["v"], s["vspeed"] = v, min(1.0, avail / need)      # thiếu hình -> làm chậm nhẹ để vừa câu thoại
        t += s["n"]
    return t


def src2out(segs, ts, snap="next"):
    best = None
    for s in segs:
        off = s["t0"]
        for a, b in s["a"]:
            if a <= ts <= b:
                return off + ts - a
            d, cand = (a - ts, off) if ts < a else (ts - b, off + b - a)
            if (snap == "next" and ts < a) or (snap == "prev" and ts > b):
                if best is None or d < best[0]:
                    best = (d, cand)
            off += b - a
    return None if best is None or best[0] > 0.5 else best[1]


def prepare_overlays(var, segs, total, cues):
    items = []
    seg = {s["name"]: s for s in segs}

    def add(name, img, sh, x, y, t0, t1, anim="fade", margin=0, **kw):
        bx = (x + sh - margin, y + sh, x + img.width - sh + margin, y + img.height - sh + margin)
        assert bx[0] >= SAFE["left"] and bx[1] >= SAFE["top"] and bx[2] <= SAFE["right"] and \
            bx[3] <= SAFE["bottom"], f'"{name}" lẹm vùng an toàn: {bx} – giới hạn {SAFE}'
        items.append(dict(name=name, img=img, x=x, y=y, t0=t0, t1=t1, anim=anim, box=bx, **kw))

    hook_end = var["hook"][-1]["name"]
    img, sh = render_lines([([(t, c)], "x", 78) for t, c in var["title"]], stroke_ratio=0.12,
                           max_w=SAFE["right"] - SAFE["left"])
    add("hook_title", img, sh, SAFE_CX - img.width // 2, 158 - sh, 0.0, seg[hook_end]["t1"], anim="hookpop")
    for h in (seg[x["name"]] for x in var["hook"]):
        if h.get("tags"):        # V3: nhãn TRƯỚC (nửa trái còn mỡ) / SAU (nửa phải đã lau) trên cùng khung
            for txt, col, x, t0 in [("TRƯỚC", (235, 50, 40, 235), 110, 0.15), ("SAU", (30, 170, 80, 235), 640, 0.45)]:
                img, sh = render_lines([([(txt, WHITE)], "x", 64)], box=col, pad=(30, 10))
                add("tag:" + txt, img, sh, x - sh, 640 - sh, h["t0"] + t0, h["t1"], anim="pop")

    # pill góc trên trái – gộp các đoạn liền nhau cùng pill
    PY = 300
    pst = var["pill"]
    pbox, pcol = ((255, 255, 255, 235), BLACK) if pst.startswith("light") else ((0, 0, 0, 166), WHITE)
    runs_ = []
    for s in segs:
        p = s.get("pill")
        if p and runs_ and runs_[-1][0] == p and abs(runs_[-1][2] - s["t0"]) < 1e-6:
            runs_[-1][2] = s["t1"]
        elif p:
            runs_.append([p, s["t0"], s["t1"]])
    for p, t0, t1 in runs_:
        txt, dot = PILLS[p]
        img, sh = render_lines([([(txt, pcol)], "b", 44)], box=pbox, pad=(26, 12), dot=dot)
        px = SAFE["left"] - sh if pst.endswith("left") else SAFE["right"] - img.width + sh
        add("pill:" + txt, img, sh, px, PY - sh, t0, t1)

    # CTA: pill "Bấm giỏ hàng" + mũi tên nhún chỉ góc dưới-trái
    t_cta = min(s["t0"] for s in segs if s.get("cta"))
    ax, ay, asz = SAFE["left"] + 16, SAFE["bottom"] - 120 - 16, 120
    img, sh = make_arrow(asz)
    add("arrow", img, sh, ax - sh, ay - sh, t_cta + 0.15, total, anim="arrow", fade_out=False, margin=16)
    img, sh = render_lines([([("Bấm giỏ hàng", BLACK)], "x", 50)], box=YELLOW + (250,), pad=(28, 10))
    add("cta", img, sh, ax + asz + 14 - sh, ay + asz // 2 - img.height // 2, t_cta, total, anim="pop", fade_out=False)

    for t0, t1, text in cues:
        st = var["subs"]
        if st == "box":          # hộp trắng, chữ đen, từ khoá đỏ
            img, sh = render_lines([(highlight_spans(text, BLACK, (215, 25, 25)), "x", 56)], box=(255, 255, 255, 238),
                                   pad=(28, 8), max_w=SAFE["right"] - SAFE["left"])
        elif st == "caps":       # CHỮ IN, vàng – từ khoá trắng
            img, sh = render_lines([(highlight_spans(text.upper(), YELLOW, WHITE), "x", 64)],
                                   max_w=SAFE["right"] - SAFE["left"])
        else:
            img, sh = render_lines([(highlight_spans(text), "x", SUB_SIZE)], max_w=SAFE["right"] - SAFE["left"])
        # cảnh bếp từ có chai đứng bên phải -> dồn phụ đề sang trái để không che sản phẩm
        x = SAFE["left"] - sh if text in SUB_LEFT else SAFE_CX - img.width // 2
        add("sub:" + text, img, sh, x, int(SUB_Y - img.height / 2), t0, t1, anim="sub")
    return items


# ============================================================================ âm thanh / hình
def voice_gain():
    lufs = float(loudness(SOURCE, ["-t", "27.8"])["input_i"])
    print(f"   giọng nguồn {lufs:.1f} LUFS -> {TARGET_LUFS - lufs:+.1f} dB")
    return TARGET_LUFS - lufs


def build_voice(tmp, segs, gain):
    fc, labels, k = [], [], 0
    for s in segs:
        pieces = []
        for a, b in s["a"]:
            d = b - a
            fc.append(f"[0:a]aresample={SR},aformat=channel_layouts=stereo,atrim={a:.4f}:{b:.4f},"
                      f"asetpts=PTS-STARTPTS,volume={gain:.2f}dB,afade=t=in:d=0.006,"
                      f"afade=t=out:st={d - 0.006:.4f}:d=0.006[p{k}]")
            pieces.append(f"[p{k}]")
            k += 1
        d = s["n"] / FPS
        cat = f"concat=n={len(pieces)}:v=0:a=1," if len(pieces) > 1 else "anull,"
        fc.append("".join(pieces) + cat + f"apad=whole_dur={d:.5f},atrim=0:{d:.5f},asetpts=PTS-STARTPTS[s{s['name']}]")
        labels.append(f"[s{s['name']}]")
    fc.append("".join(labels) + f"concat=n={len(labels)}:v=0:a=1,highpass=f=70[v]")
    out = os.path.join(tmp, "voice.wav")
    run(["ffmpeg", "-v", "error", "-y", "-i", SOURCE, "-filter_complex", ";".join(fc), "-map", "[v]",
         "-c:a", "pcm_f32le", "-ar", str(SR), out])
    return out


def build_audio(tmp, segs, total, bgm_path, sfx, gain, music):
    voice = wavfile.read(build_voice(tmp, segs, gain))[1].astype(np.float64)
    n = int(round(total * SR))
    mix = np.zeros((n, 2))
    mix[:min(n, len(voice))] = voice[:n]
    ref = voice_rms_db(voice)
    lib = {"thump": (sfx_thump, SFX_THUMP_DB), "whoosh": (sfx_whoosh, SFX_WHOOSH_DB),
           "click": (sfx_click, SFX_CLICK_DB), "ding": (sfx_ding, SFX_DING_DB)}
    for kind, t in sfx:
        fn, rel = lib[kind]
        place(mix, at_level(fn(), ref, rel), t - (0.21 if kind == "whoosh" and t > 0.3 else 0))
    if bgm_path != "none":
        bgm = load_bgm(bgm_path, total, tmp) if bgm_path else synth_lofi(total, **music)
        bgm = bgm[:n] if len(bgm) >= n else np.pad(bgm, ((0, n - len(bgm)), (0, 0)))
        t = np.arange(n) / SR
        lvl = np.where(t < total - 2.6, BGM_REL_DB,
                       BGM_REL_DB + (BGM_END_REL_DB - BGM_REL_DB) * np.clip((t - (total - 2.6)) / 0.6, 0, 1))
        env = 10 ** (lvl / 20) * np.clip((t - BGM_START) / 0.4, 0, 1) * np.clip((total - t) / BGM_FADE_OUT, 0, 1)
        mix += bgm * 10 ** ((ref - rms_db(bgm)) / 20) * env[:, None]
    pre = os.path.join(tmp, "pre.wav")
    wavfile.write(pre, SR, mix.astype(np.float32))
    corr = TARGET_LUFS - float(loudness(pre)["input_i"])
    out = os.path.join(tmp, "audio.wav")
    run(["ffmpeg", "-v", "error", "-y", "-i", pre, "-af",
         f"volume={corr:.2f}dB,alimiter=limit=0.84:attack=5:release=60:level=disabled:latency=1,"
         f"apad=whole_dur={total:.5f},atrim=0:{total:.5f}", "-c:a", "pcm_s16le", "-ar", str(SR), out])
    return out


def zoom_chain(s):
    z = s.get("fx")
    if not z:
        return ""
    D = s["n"] / FPS
    if z == "punch":     # 100% -> 118% trong 0.4s (ease-out) + rung tắt dần
        fx, fy = FACE_FILTER
        ze = "(1+0.18*(1-pow(1-min(t/0.4,1),3)))"
        sh = "(12*(1-min(t/0.6,1)))"
        sx, sy = f"{sh}*sin(2*PI*t*23)", f"{sh}*cos(2*PI*t*29)"
    else:
        _, z0, z1, (fx, fy) = z
        ze = f"({z0}+{z1 - z0}*(1-pow(1-min(t/{D:.4f},1),2)))"
        sx = sy = "0"
    return (f",scale=w='trunc({W}*{ze}/2)*2':h='trunc({H}*{ze}/2)*2':eval=frame:flags=bicubic,"
            f"crop={W}:{H}:x='clip({fx}*(iw/{W}-1)+{sx},0,iw-{W})':y='clip({fy}*(ih/{H}-1)+{sy},0,ih-{H})'")


def build_base(tmp, segs, nf, grade=""):
    fc, labels = [], []
    for s in segs:
        sp = s["vspeed"]
        fc.append(f"[0:v]trim=start={s['v']:.4f}:duration={s['n'] / FPS * sp + 0.2:.4f},"
                  f"setpts=(PTS-STARTPTS)/{sp:.4f},fps={FPS},scale={W}:{H}:flags=lanczos,setsar=1"
                  f"{zoom_chain(s)},setsar=1{',' + grade if grade else ''},trim=end_frame={s['n']},setpts=PTS-STARTPTS[v{s['name']}]")
        labels.append(f"[v{s['name']}]")
    fc.append("".join(labels) + f"concat=n={len(labels)}:v=1:a=0,format=yuv420p[v]")
    out = os.path.join(tmp, "base.mp4")
    run(["ffmpeg", "-v", "error", "-y", "-i", SOURCE, "-filter_complex", ";".join(fc), "-map", "[v]",
         "-frames:v", str(nf), "-c:v", "libx264", "-crf", "12", "-preset", "fast", out])
    return out


def render_variant(key, var, bgm, gain):
    segs = [dict(s) for s in var["hook"] + var["body"]]
    if var["body_fx"]:           # chuyển động khung riêng của từng bản cho phần thân
        for i, s in enumerate(s for s in segs if s["name"].startswith("b")):
            push = var["body_fx"][0] == "push" or i % 2 == 0
            s.setdefault("fx", ("zoom", 1.0, 1.06, (540, 900)) if push else ("zoom", 1.06, 1.0, (540, 900)))
    nf = build_timeline(segs)
    total = nf / FPS
    out = OUT_FMT.format(key=key, slug=var["slug"])
    print(f"\n== {key} ({var['slug']}): {total:.2f}s, {nf} frames -> {os.path.basename(out)}")
    for s in segs:
        print(f"   {s['name']:5s} {s['t0']:6.2f}–{s['t1']:6.2f}s  hình @{s['v']:.2f}s"
              f"{'  chậm x%.2f' % s['vspeed'] if s['vspeed'] < 1 else ''}"
              f"  tiếng {', '.join(f'{a:.2f}–{b:.2f}' for a, b in s['a'])}")
    cues = []
    for a, b, txt in SUBS:
        t0, t1 = src2out(segs, a, "next"), src2out(segs, b, "prev")
        if t0 is not None and t1 is not None and t1 > t0:
            cues.append([t0, t1, txt])
    cues.sort()
    for i, c in enumerate(cues):
        nxt = cues[i + 1][0] if i + 1 < len(cues) else total
        c[1] = min(nxt, c[1] + 0.35)
    with open(out[:-4] + ".srt", "w", encoding="utf-8") as f:
        for i, (t0, t1, txt) in enumerate(cues, 1):
            f.write(f"{i}\n{srt_time(t0)} --> {srt_time(t1)}\n{txt}\n\n")
    items = prepare_overlays(var, segs, total, cues)
    hook_end = var["hook"][-1]
    sfx = list(var["sfx"]) + [("whoosh", s["t0"]) for s in segs if s["name"] == "b1"]
    sfx += [("ding", s["t0"] + 0.05) for s in segs if s.get("reveal")]
    tmp = tempfile.mkdtemp(prefix=f"grease_{key}_")
    audio = build_audio(tmp, segs, total, bgm, sfx, gain, var["music"])
    base = build_base(tmp, segs, nf, var["grade"])
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", base, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                           stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                            "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", audio,
                            "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-profile:v", "high",
                            "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
                            "-t", f"{total:.5f}", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
    fsz, last = W * H * 3, None
    for i in range(nf):
        buf = dec.stdout.read(fsz)
        if len(buf) == fsz:
            last = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        enc.stdin.write(composite(last, items, i / FPS).tobytes())
    dec.stdout.close()
    dec.wait()
    enc.stdin.close()
    enc.wait()
    return dict(file=out, total=total, sfx=sfx, segs=[{k: s[k] for k in ("name", "a", "v", "vspeed", "t0", "t1")}
                                                      for s in segs])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", choices=list(VARIANTS), help="chỉ xuất 1 bản")
    ap.add_argument("--bgm", default=None)
    ap.add_argument("--no-bgm", action="store_true")
    a = ap.parse_args()
    for pth in (SOURCE, FONT_XBOLD, FONT_BOLD):
        if not os.path.isfile(pth):
            sys.exit(f"Không tìm thấy: {pth}")
    bgm = "none" if a.no_bgm else find_bgm(a.bgm)
    print("Nhạc nền:", {None: "tự tổng hợp lo-fi", "none": "tắt"}.get(bgm, bgm))
    gain = voice_gain()
    report = {}
    for key, var in VARIANTS.items():
        if a.only and key != a.only:
            continue
        report[key] = render_variant(key, var, bgm, gain)
    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print("\nXong.")


if __name__ == "__main__":
    main()
