#!/usr/bin/env python3
"""
Video affiliate 9:16 – Xịt tẩy mốc Astonish Mould Blast 750 ml (nhà tắm, ron gạch mốc đen)

  clip1.mp4 (hook + ron gạch mốc trước khi xịt) + clip2.mp4 (xịt – đợi – xả nước)
  + clip3.mp4 (tường sau khi làm + giá + CTA)  [+ bgm.mp3 nếu có, không có thì tự tổng hợp lo-fi]
  -> final_astonish_9x16.mp4  (1080x1920, 30fps, H.264, AAC 48kHz, -14 LUFS)
  -> final_astonish_9x16.srt  (phụ đề riêng để chỉnh tay)

Cần: ffmpeg >= 5, Python 3.8+, numpy, scipy, Pillow (có libraqm cho dấu tiếng Việt)
Chạy:  python3 make_astonish_video.py            [--bgm nhac.mp3 | --no-bgm]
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
CLIP = {i: os.path.join(HERE, f"clip{i}.mp4") for i in (1, 2, 3)}
REAL_DRAIN = ""                                        # (không dùng cho video này)
OUTPUT = os.path.join(HERE, "final_astonish_9x16.mp4")
SRT_OUT = os.path.join(HERE, "final_astonish_9x16.srt")
FONT_XBOLD = os.path.join(HERE, "..", "fonts", "BeVietnamPro-ExtraBold.ttf")
FONT_BOLD = os.path.join(HERE, "..", "fonts", "BeVietnamPro-Bold.ttf")
BGM_GLOBS = ["bgm.mp3", "bgm.m4a", "bgm.wav", "*lofi*.mp3", "*.mp3"]
# ==========================================================================================

W, H, FPS, SR = 1080, 1920, 30, 48000
TARGET_LUFS = -14.0

# Vùng an toàn: trên 150, phải chừa 140 (cột nút tim/comment), đáy chừa >= 260
SAFE = dict(left=60, top=150, right=W - 140, bottom=H - 260)     # x 60–940, y 150–1660
SAFE_CX = (SAFE["left"] + SAFE["right"]) // 2                     # 500
SUB_Y = 1450                     # tâm phụ đề giữa-dưới: dưới hộp sản phẩm (cảnh CTA hộp tới y≈1355),
                                 # đáy phụ đề ~1500, cách đáy khung ~420px (> 260)

WHITE, BLACK = (255, 255, 255), (0, 0, 0)
YELLOW = (0xFF, 0xD4, 0x00)      # #FFD400
KEYWORDS = ["mốc đen", "tết đón khách", "ron gạch", "chà mãi vẫn thâm", "bẩn kinh khủng", "astonish",
            "xịt trực tiếp", "đợi đủ thời gian", "không cần chà mạnh", "khác hẳn", "130k", "bấm giỏ hàng"]

# --------------------------------------------------------------------------------------------
# EDL – mỗi đoạn lấy hình + tiếng cùng một chỗ (không lệch tiếng). Mốc đo bằng năng lượng âm
# thanh (ngưỡng nền +15 dB) + whisper; mỗi câu chừa ~0.06–0.1s đệm đầu/cuối.
#   zoom: (z_đầu, z_cuối, (fx, fy) điểm đứng yên) – hook có punch-in 0.5s + rung
# --------------------------------------------------------------------------------------------
FACE1 = (470, 600)               # mặt nhân vật clip1 (khung 1080x1920)
GROUT = (560, 900)               # giao điểm ron gạch mốc + ngón tay chỉ (clip1 5–8s)
EDL = [
    # ĐOẠN 1 – clip1: hook + ron gạch mốc
    dict(name="hook1", clip=1, a=(0.42, 1.78), zoom="punch"),               # Nhà tắm mốc đen thế này,
    dict(name="hook2", clip=1, a=(1.96, 3.02), zoom=(1.14, 1.14, FACE1)),   # Tết đón khách sao?
    dict(name="c1a", clip=1, a=(3.60, 4.78)),                               # Nhìn cái ron gạch này này, (chỉ tay)
    dict(name="c1b", clip=1, a=(5.10, 6.38), zoom=(1.0, 1.05, GROUT)),      # chà mãi vẫn thâm,
    dict(name="c1c", clip=1, a=(6.80, 8.05), zoom=(1.05, 1.10, GROUT)),     # trông bẩn kinh khủng.
    # ĐOẠN 2 – clip2: giải pháp
    dict(name="c2a", clip=2, a=(0.02, 2.52)),                               # Đây, dùng bình tẩy mốc Astonish của Anh này,
    dict(name="c2b", clip=2, a=(2.62, 3.86)),                               # xịt trực tiếp, (tiếng xịt)
    dict(name="c2c", clip=2, a=(4.40, 5.46)),                               # đợi đủ thời gian,
    dict(name="c2d", clip=2, a=(5.54, 6.44)),                               # rồi xả nước (bọt bám ron)
    dict(name="c2e", clip=2, a=(7.54, 8.95)),                               # Không cần chà mạnh (xả vòi sen)
    # ĐOẠN 3 – clip3: kết quả + giá + CTA (bỏ câu giá nói lặp 4.9–6.7s)
    dict(name="clean", clip=3, a=(0.04, 1.18)),                             # HARD CUT -> tường sau khi làm: Nhìn khác hẳn luôn.
    dict(name="price", clip=3, a=(1.56, 4.56)),                             # Chai 750 ml, giá tham khảo 130k.
    dict(name="cta", clip=3, a=(6.86, 9.62), delogo=(7.65, (66, 1630, 176, 150))),  # nhà ai đang bị mốc… bấm giỏ hàng
]
LEFT_OF_BOTTLE = dict(align="left", max_w=520)   # cảnh CTA: chai ở x≈590–950 -> phụ đề căn trái
# PHỤ ĐỀ (clip, giây đầu, giây cuối, chữ[, kiểu]) – 3–5 chữ/cụm, đã sửa chính tả theo lời nói
SUBS = [
    (1, 0.48, 1.06, "Nhà tắm mốc đen"),
    (1, 1.06, 1.72, "thế này,"),
    (1, 2.02, 2.96, "Tết đón khách sao?"),
    (1, 3.66, 4.72, "Nhìn cái ron gạch này này,"),
    (1, 5.16, 6.32, "chà mãi vẫn thâm,"),
    (1, 6.86, 7.86, "trông bẩn kinh khủng."),
    (2, 0.06, 0.46, "Đây,"),
    (2, 0.64, 1.50, "dùng bình tẩy mốc"),
    (2, 1.50, 2.44, "Astonish của Anh này,"),
    (2, 3.06, 3.76, "xịt trực tiếp,", dict(y=1000)),          # chai che dải dưới -> đưa lên vùng tường
    (2, 4.48, 5.40, "đợi đủ thời gian,"),
    (2, 5.64, 6.34, "rồi xả nước."),
    (2, 7.76, 8.54, "Không cần chà mạnh."),
    (3, 0.10, 1.10, "Nhìn khác hẳn luôn."),
    (3, 1.62, 2.80, "Chai 750 ml,"),
    (3, 2.96, 4.48, "giá tham khảo 130k."),
    (3, 6.94, 7.82, "Nhà ai đang bị mốc", LEFT_OF_BOTTLE),
    (3, 7.82, 8.72, "thì bấm giỏ hàng", LEFT_OF_BOTTLE),
    (3, 8.72, 9.50, "xem thử nhé!", LEFT_OF_BOTTLE),
]
ONSCREEN_CLEAN = []
SUB_SIZE = 62

# Âm thanh (dB so với RMS giọng nói)
SFX_THUMP_DB, SFX_WHOOSH_DB, SFX_CLICK_DB, SFX_DING_DB = -13, -17, -15, -17
BGM_REL_DB, BGM_END_REL_DB, BGM_START, BGM_FADE_OUT = -22, -17, 2.5, 0.6
COLOR_STRENGTH = 0.6             # cân màu: kéo 60% về trung bình chung (nhẹ, giữ thật)


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


# ============================================================================ timeline
def build_timeline():
    t = 0
    for s in EDL:
        a, b = s["a"]
        s["n"] = int(round((b - a) * FPS))
        s["t0"], s["t1"] = t / FPS, (t + s["n"]) / FPS
        t += s["n"]
    return t


def seg(name):
    return next(s for s in EDL if s["name"] == name)


def src2out(clip, ts, snap="next"):
    best = None
    for s in EDL:
        if s["clip"] != clip or s.get("replaced"):
            continue
        a, b = s["a"]
        if a <= ts <= b:
            return s["t0"] + (ts - a)
        d, cand = (a - ts, s["t0"]) if ts < a else (ts - b, s["t1"])
        if (snap == "next" and ts < a) or (snap == "prev" and ts > b):
            if best is None or d < best[0]:
                best = (d, cand)
    if best is None:
        raise ValueError(f"mốc clip{clip}:{ts} ngoài EDL")
    return best[1]


# ============================================================================ chữ
_fonts = {}


def get_font(kind, size):
    path = {"x": FONT_XBOLD, "b": FONT_BOLD}[kind]
    if (path, size) not in _fonts:
        try:
            _fonts[(path, size)] = ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)
        except Exception:
            _fonts[(path, size)] = ImageFont.truetype(path, size)
    return _fonts[(path, size)]


def highlight_spans(text):
    low = text.lower()
    marks = [False] * len(text)
    for kw in sorted(KEYWORDS, key=len, reverse=True):
        for m in re.finditer(r"(?<!\w)" + re.escape(kw) + r"(?!\w)", low):
            for i in range(m.start(), m.end()):
                marks[i] = True
    spans = []
    for ch, mk in zip(text, marks):
        col = YELLOW if mk else WHITE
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


def prepare_overlays(total, cues):
    items = []

    def add(name, img, sh, x, y, t0, t1, anim="fade", margin=0, **kw):
        bx = (x + sh - margin, y + sh, x + img.width - sh + margin, y + img.height - sh + margin)
        assert bx[0] >= SAFE["left"] and bx[1] >= SAFE["top"] and bx[2] <= SAFE["right"] and \
            bx[3] <= SAFE["bottom"], f'"{name}" lẹm vùng an toàn: {bx} – giới hạn {SAFE}'
        items.append(dict(name=name, img=img, x=x, y=y, t0=t0, t1=t1, anim=anim, box=bx, **kw))

    # TIÊU ĐỀ HOOK – trên đầu nhân vật
    img, sh = render_lines([([("NHÀ TẮM MỐC ĐEN", WHITE)], "x", 80),
                            ([("TẾT ĐÓN KHÁCH SAO?", YELLOW)], "x", 80)], stroke_ratio=0.12,
                           max_w=SAFE["right"] - SAFE["left"])
    add("hook_title", img, sh, SAFE_CX - img.width // 2, 158 - sh, 0.0, seg("hook2")["t1"],
        anim="hookpop")

    # NHÃN PILL GÓC TRÊN TRÁI (Trước / Sau cùng toạ độ để đối chiếu)
    def pill(text, dot):
        return render_lines([([(text, WHITE)], "b", 44)], box=(0, 0, 0, 166), pad=(26, 12), dot=dot)
    PX, PY = SAFE["left"], 300
    img, sh = pill("Trước khi xịt", (235, 50, 40))
    add("before", img, sh, PX - sh, PY - sh, seg("c1a")["t0"], seg("c1c")["t1"])
    img, sh = pill("Astonish Mould Blast 750 ml", None)
    add("product", img, sh, PX - sh, PY - sh, seg("c2a")["t0"], seg("c2b")["t1"])
    img, sh = pill("Xịt – đợi đủ thời gian – xả nước", None)
    add("steps", img, sh, PX - sh, PY - sh, seg("c2c")["t0"], seg("c2e")["t1"], anim="none")
    img, sh = pill("Sau khi xịt & xả nước", (40, 200, 90))
    add("after", img, sh, PX - sh, PY - sh, seg("clean")["t0"], seg("price")["t1"], anim="pop")
    # GIÁ – pop đúng lúc nói "giá tham khảo 130k", giữ qua cảnh CTA
    t_price = src2out(3, 2.96)
    img, sh = render_lines([([("Giá tham khảo 130k", BLACK)], "x", 56)], box=YELLOW + (250,), pad=(30, 12))
    add("price", img, sh, SAFE_CX - img.width // 2, 420 - sh, t_price, seg("price")["t1"], anim="pop")

    # CTA 3 giây cuối: pill "Bấm giỏ hàng" + mũi tên nhún chỉ góc dưới-trái (chừa nút giỏ gốc)
    t_cta = total - 3.0
    # mũi tên sát góc dưới-trái vùng an toàn, pill nằm ngay bên phải mũi tên (dưới phụ đề)
    ax, ay, asz = SAFE["left"] + 16, SAFE["bottom"] - 120 - 16, 120
    img, sh = make_arrow(asz)
    add("arrow", img, sh, ax - sh, ay - sh, t_cta + 0.15, total, anim="arrow", fade_out=False, margin=16)
    img, sh = render_lines([([("Bấm giỏ hàng", BLACK)], "x", 50)], box=YELLOW + (250,), pad=(28, 10))
    add("cta", img, sh, ax + asz + 14 - sh, ay + asz // 2 - img.height // 2, t_cta, total, anim="pop",
        fade_out=False)

    # PHỤ ĐỀ
    for t0, t1, text, st in cues:
        img, sh = render_lines([(highlight_spans(text), "x", SUB_SIZE)],
                               max_w=st.get("max_w", SAFE["right"] - SAFE["left"]))
        x = SAFE["left"] - sh if st.get("align") == "left" else SAFE_CX - img.width // 2
        add("sub:" + text, img, sh, x, int(st.get("y", SUB_Y) - img.height / 2), t0, t1, anim="sub")
    return items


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


# ============================================================================ màu
def color_eq():
    """Cân màu nhẹ giữa 3 clip: gamma từng kênh kéo trung bình RGB về trung bình chung
    (COLOR_STRENGTH), không đụng tương phản / bão hoà."""
    means = {}
    for i, p in CLIP.items():
        r = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-vf", "fps=2,scale=72:128", "-f", "rawvideo",
                            "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
        means[i] = np.frombuffer(r, np.uint8).reshape(-1, 3).astype(float).mean(0)
    target = np.mean(list(means.values()), 0)
    out = {}
    for i, m in means.items():
        tgt = m + COLOR_STRENGTH * (target - m)
        g = np.clip(np.log(m / 255) / np.log(tgt / 255), 0.9, 1.12)
        out[i] = f"eq=gamma_r={g[0]:.3f}:gamma_g={g[1]:.3f}:gamma_b={g[2]:.3f}"
        print(f"   clip{i}: RGB {m.round(1)} -> gamma {g.round(3)}")
    return out


# ============================================================================ âm thanh
def loudness(path, extra=None, af=None):
    cmd = ["ffmpeg", "-hide_banner"] + (extra or []) + ["-i", path, "-af",
           (af + "," if af else "") + "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"]
    out = subprocess.run(cmd, capture_output=True, text=True).stderr
    return json.loads(out[out.rfind("{"):out.rfind("}") + 1])


VOICE_RANGE = {1: (0.4, 8.0), 2: (0.0, 8.6), 3: (0.0, 9.6)}   # vùng có thoại để đo độ to giọng


def build_voice(tmp):
    gains = {}
    for i, p in CLIP.items():
        a, b = VOICE_RANGE[i]
        lufs = float(loudness(p, ["-ss", str(a), "-t", str(b - a)])["input_i"])
        gains[i] = TARGET_LUFS - lufs
        print(f"   clip{i}: giọng {lufs:.1f} LUFS -> {gains[i]:+.1f} dB")
    inputs, fc, labels = [], [], []
    for i, p in CLIP.items():
        inputs += ["-i", p]
    drain = os.path.isfile(REAL_DRAIN)
    if drain:
        inputs += ["-i", REAL_DRAIN]
    for s in EDL:
        a, b = s["a"]
        d = s["n"] / FPS
        src = 3 if s.get("replaced") else s["clip"] - 1
        ia, g = (0.0, 0.0) if s.get("replaced") else (a, gains[s["clip"]])
        fc.append(f"[{src}:a]aresample={SR},aformat=channel_layouts=stereo,"
                  f"atrim={ia:.4f}:{ia + d:.4f},asetpts=PTS-STARTPTS,volume={g:.2f}dB,"
                  f"afade=t=in:d=0.006,afade=t=out:st={d - 0.006:.4f}:d=0.006,"
                  f"apad=whole_dur={d:.5f},atrim=0:{d:.5f}[a{s['name']}]")
        labels.append(f"[a{s['name']}]")
    fc.append("".join(labels) + f"concat=n={len(labels)}:v=0:a=1,highpass=f=70[v]")
    out = os.path.join(tmp, "voice.wav")
    run(["ffmpeg", "-v", "error", "-y"] + inputs + ["-filter_complex", ";".join(fc), "-map", "[v]",
                                                    "-c:a", "pcm_f32le", "-ar", str(SR), out])
    return out


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


def synth_lofi(dur):
    """Nhạc nền lo-fi nhẹ tự tổng hợp (không bản quyền): pad hợp âm + bass + pluck + hi-hat mềm."""
    rng = np.random.default_rng(7)
    n = int(dur * SR)
    L, R = np.zeros(n), np.zeros(n)
    beat = 60 / 88
    bar = 4 * beat
    prog = [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]]
    bass = [38, 31, 36, 33]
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


def build_audio(tmp, total, bgm_path, sfx):
    voice = wavfile.read(build_voice(tmp))[1].astype(np.float64)
    n = int(round(total * SR))
    mix = np.zeros((n, 2))
    mix[:min(n, len(voice))] = voice[:n]
    ref = voice_rms_db(voice)
    lib = {"thump": (sfx_thump, SFX_THUMP_DB), "whoosh": (sfx_whoosh, SFX_WHOOSH_DB),
           "click": (sfx_click, SFX_CLICK_DB), "ding": (sfx_ding, SFX_DING_DB)}
    for kind, t in sfx:
        fn, rel = lib[kind]
        place(mix, at_level(fn(), ref, rel), t - (0.21 if kind == "whoosh" else 0))   # đỉnh whoosh = điểm cắt
    if bgm_path != "none":
        bgm = load_bgm(bgm_path, total, tmp) if bgm_path else synth_lofi(total)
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


# ============================================================================ video nền
def zoom_chain(s):
    z = s.get("zoom")
    if not z:
        return ""
    D = s["n"] / FPS
    if z == "punch":     # 100% -> 114% trong 0.5s (ease-out) + micro-shake tắt dần, giữ 114%
        fx, fy = FACE1
        p = "min(t/0.5,1)"
        ze = f"(1+0.14*(1-pow(1-{p},3)))"
        sh = "(9*(1-min(t/0.6,1)))"
        sx, sy = f"{sh}*sin(2*PI*t*23)", f"{sh}*cos(2*PI*t*29)"
    else:
        z0, z1, (fx, fy) = z
        ze = f"({z0}+{z1 - z0}*min(t/{D:.4f},1))"
        sx = sy = "0"
    return (f",scale=w='trunc({W}*{ze}/2)*2':h='trunc({H}*{ze}/2)*2':eval=frame:flags=bicubic,"
            f"crop={W}:{H}:x='clip({fx}*(iw/{W}-1)+{sx},0,iw-{W})':y='clip({fy}*(ih/{H}-1)+{sy},0,ih-{H})'")


def delogo(s):
    """Xoá icon giỏ hàng giả có sẵn trong footage AI (góc dưới-trái clip3) – để trống chỗ cho nút giỏ thật."""
    if not s.get("delogo"):
        return ""
    t_src, (x, y, w, h) = s["delogo"]
    t_local = max(0.0, t_src - s["a"][0] - 0.15)
    return f",delogo=x={x}:y={y}:w={w}:h={h}:enable='gte(t,{t_local:.3f})'"


def build_base(tmp, total_frames, eqs):
    inputs, fc, labels = [], [], []
    for i, p in CLIP.items():
        inputs += ["-i", p]
    if os.path.isfile(REAL_DRAIN):
        inputs += ["-i", REAL_DRAIN]
    for s in EDL:
        a, b = s["a"]
        if s.get("replaced"):
            src, start, eq = 3, 0.0, ""
        else:
            src, start, eq = s["clip"] - 1, a, "," + eqs[s["clip"]]
        fc.append(f"[{src}:v]trim=start={start:.4f}:duration={s['n'] / FPS + 0.2:.4f},setpts=PTS-STARTPTS,"
                  f"fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,"
                  f"crop={W}:{H},setsar=1{delogo(s)}{eq}{zoom_chain(s)},setsar=1,trim=end_frame={s['n']},setpts=PTS-STARTPTS[v{s['name']}]")
        labels.append(f"[v{s['name']}]")
    fc.append("".join(labels) + f"concat=n={len(labels)}:v=1:a=0,format=yuv420p[v]")
    out = os.path.join(tmp, "base.mp4")
    run(["ffmpeg", "-v", "error", "-y"] + inputs + ["-filter_complex", ";".join(fc), "-map", "[v]",
                                                    "-frames:v", str(total_frames), "-c:v", "libx264",
                                                    "-crf", "12", "-preset", "fast", out])
    return out


def find_bgm(arg):
    if arg:
        return arg if os.path.isfile(arg) else None
    for g in BGM_GLOBS:
        for p in sorted(glob.glob(os.path.join(HERE, g))):
            return p
    return None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bgm", default=None, help="file nhạc nền (mặc định: tìm trong thư mục, không có thì tự tổng hợp)")
    ap.add_argument("--no-bgm", action="store_true")
    ap.add_argument("-o", "--output", default=OUTPUT)
    a = ap.parse_args()
    for pth in list(CLIP.values()) + [FONT_XBOLD, FONT_BOLD]:
        if not os.path.isfile(pth):
            sys.exit(f"Không tìm thấy: {pth}")
    bgm = "none" if a.no_bgm else find_bgm(a.bgm)
    if os.path.isfile(REAL_DRAIN):       # có cảnh nước xả thật -> thay đoạn sủi bọt clip2
        seg("drain1")["replaced"] = True
        print("Dùng real_drain.mp4 cho đoạn nước xả")
    tmp = tempfile.mkdtemp(prefix="maobao_")
    nf = build_timeline()
    total = nf / FPS
    print(f"Timeline {total:.2f}s ({nf} frames)")
    for s in EDL:
        print(f"   {s['name']:6s} {s['t0']:6.2f}–{s['t1']:6.2f}s  <- clip{s['clip']} {s['a'][0]:.2f}–{s['a'][1]:.2f}s")

    # phụ đề -> mốc đầu ra (mỗi cụm giữ tới cụm sau, tối đa +0.35s)
    cues = [[src2out(c[0], c[1], "next"), src2out(c[0], c[2], "prev"), c[3], c[4] if len(c) > 4 else {}]
            for c in SUBS]
    t_clean = seg("clean")["t0"]
    cues += [[t_clean + x, t_clean + y, txt, {}] for x, y, txt in ONSCREEN_CLEAN]
    cues.sort()
    for i, c in enumerate(cues):
        nxt = cues[i + 1][0] if i + 1 < len(cues) else total
        c[1] = min(nxt, c[1] + 0.35)
        if seg("clean")["t0"] <= c[0] < seg("clean")["t1"]:      # chữ cảnh lồng sạch không tràn sang cảnh sau
            c[1] = min(c[1], seg("clean")["t1"])
    with open(SRT_OUT, "w", encoding="utf-8") as f:
        for i, (t0, t1, txt, _) in enumerate(cues, 1):
            f.write(f"{i}\n{srt_time(t0)} --> {srt_time(t1)}\n{txt}\n\n")

    print("1/4 Chữ + kiểm tra vùng an toàn…")
    items = prepare_overlays(total, cues)
    sfx = [("thump", 0.0), ("whoosh", seg("c2a")["t0"]), ("ding", t_clean + 0.05),
           ("click", src2out(3, 2.96))]
    print("   SFX:", ", ".join(f"{k}@{t:.2f}s" for k, t in sfx))
    print("2/4 Âm thanh… nhạc nền:", {None: "tự tổng hợp lo-fi", "none": "tắt"}.get(bgm, bgm))
    audio = build_audio(tmp, total, bgm, sfx)
    print("3/4 Video nền (cân màu + cắt + zoom)…")
    base = build_base(tmp, nf, color_eq())
    print("4/4 Ghép chữ + xuất…")
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", base, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                           stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                            "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", audio,
                            "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-profile:v", "high",
                            "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
                            "-t", f"{total:.5f}", "-movflags", "+faststart", a.output], stdin=subprocess.PIPE)
    fsz = W * H * 3
    last = None
    for i in range(nf):
        buf = dec.stdout.read(fsz)
        if len(buf) == fsz:
            last = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        enc.stdin.write(composite(last, items, i / FPS).tobytes())
    dec.stdout.close()
    dec.wait()
    enc.stdin.close()
    enc.wait()
    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(dict(total=total, edl=EDL, sfx=sfx,
                       overlays=[dict(name=i["name"], t0=round(i["t0"], 3), t1=round(i["t1"], 3), box=i["box"])
                                 for i in items]), f, ensure_ascii=False, indent=1)
    print("Xong:", a.output, "+", SRT_OUT)


if __name__ == "__main__":
    main()
