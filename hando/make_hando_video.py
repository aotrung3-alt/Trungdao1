#!/usr/bin/env python3
"""
Video affiliate 9:16 – Hộp hút ẩm Hando 450 ml (dựng hook "đẩy kết quả lên đầu" + J-cut)

  scene1.mp4 (host cầm áo ẩm) + scene2.mp4 (bóc bạc, đặt tủ / sau vài ngày có nước)
  + scene3.mp4 (cận nước, khoe nhãn, chỉ giỏ hàng)  [+ bgm.mp3 nếu có]
  -> final_hando_450ml_hook.mp4   (1080x1920, 30fps, H.264 libx264, AAC 48kHz, ~-14 LUFS)

Cần: ffmpeg >= 5, Python 3.8+, numpy, scipy, Pillow (có libraqm cho dấu tiếng Việt)
Chạy:  python3 make_hando_video.py
       python3 make_hando_video.py --bgm nhac.mp3      # chỉ định nhạc nền
       python3 make_hando_video.py --no-bgm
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
SCENE = {i: os.path.join(HERE, f"scene{i}.mp4") for i in (1, 2, 3)}
OUTPUT = os.path.join(HERE, "final_hando_450ml_hook.mp4")
FONT_XBOLD = os.path.join(HERE, "..", "fonts", "BeVietnamPro-ExtraBold.ttf")
FONT_BOLD = os.path.join(HERE, "..", "fonts", "BeVietnamPro-Bold.ttf")
BGM_GLOBS = ["bgm.mp3", "bgm.m4a", "bgm.wav", "*.mp3", "*.m4a"]
# ==========================================================================================

W, H, FPS, SR = 1080, 1920, 30, 48000
TARGET_LUFS = -14.0
BGM_LUFS = -25.0          # nhạc nền ~ -24 … -26 dB
BGM_FADE_OUT = 0.5

# Safe zone TikTok/Shopee: bỏ 12% trên, 22% dưới, 18% phải (trái chừa 50px)
SAFE = dict(left=50, top=round(0.12 * H) + 1, right=int(0.82 * W), bottom=int(0.78 * H))  # 50,231,885,1497
SAFE_CX = (SAFE["left"] + SAFE["right"]) // 2                                             # 467
SUB_BAND = (0.62 * H, 0.72 * H)                                                            # 1190–1382
SUB_Y_DEFAULT = int(sum(SUB_BAND) / 2)                                                     # tâm 1286
# Cảnh khoe nước: lớp nước nằm đúng y≈1180–1480 (trùng dải 62–72%) -> đưa phụ đề lên khe trống
# giữa mép dưới nhãn (y≈1080–1100) và mặt nước (y≈1180–1240) để không che bằng chứng
SUB_Y_WATER = 1142
SUB_LEFT_TOP = "left"      # 2 dòng, căn trái, mép trên = mép trên dải phụ đề (y=1192)

WHITE, BLACK = (255, 255, 255), (0, 0, 0)
HL = (0xFF, 0xE0, 0x66)          # vàng nhạt #FFE066 tô từ khóa
YELLOW = (255, 214, 0)
KEYWORDS = ["ẩm", "có mùi", "bóc lớp bạc", "để nguyên màng trắng", "có nước",
            "chẳng cần cắm điện", "chưa đến trăm nghìn", "giỏ hàng"]

# --------------------------------------------------------------------------------------------
# DANH SÁCH DỰNG (EDL). Mốc giây đo bằng năng lượng âm thanh + whisper + xem từng khung hình.
#   v   : (cảnh, giây bắt đầu hình)       a : [(cảnh, in, out), ...] các mẩu tiếng ghép liền
#   speed: tốc độ (hình + tiếng)          mute: True = tắt tiếng gốc của hình (J-cut)
# --------------------------------------------------------------------------------------------
EDL = [
    # 0:00 VISUAL HOOK – scene2 7.90–10.0s: hộp giơ cận, lớp nước trong ở đáy rõ nhất, zoom 1.0→1.08
    #      tiếng = câu hook scene1 "Áo phơi khô rồi, | sao cất tủ lại ẩm?" (bỏ khoảng lặng 1.48–1.70)
    dict(name="hook", v=(2, 7.90), a=[(1, 0.47, 1.48), (1, 1.70, 2.78)], mute=True, zoom=True),
    # 0:02 NỖI ĐAU – scene1 (cắt bỏ lặng đầu/cuối câu, giữ 0.5s nhăn mặt ngửi áo)
    dict(name="s1a", v=(1, 3.30), a=[(1, 3.30, 4.45)]),             # Hôm qua gấp còn khô.
    dict(name="s1b", v=(1, 5.75), a=[(1, 5.75, 7.42)]),             # (ngửi áo) Sáng nay lôi ra,
    dict(name="s1c", v=(1, 7.66), a=[(1, 7.66, 9.40)]),             # vừa ẩm tay, vừa có mùi + quay vào tủ
    # 0:06 CÁCH DÙNG – scene2 x1.1: đặt hộp, bóc bạc, giữ màng trắng, đặt góc tủ
    dict(name="s2a", v=(2, 0.15), a=[(2, 0.15, 4.80)], speed=1.1),
    # flash trắng 0.1s + whoosh -> "sau vài ngày"
    dict(name="s2b", v=(2, 5.55), a=[(2, 5.55, 7.80)], flash=True),  # Mấy hôm sau, đáy hộp có nước này
    # CHỐT + CTA – scene3
    dict(name="s3a", v=(3, 0.90), a=[(3, 0.90, 4.45)]),             # Hút bớt ẩm… chẳng cần cắm điện + hạ hộp
    dict(name="s3b", v=(3, 5.62), a=[(3, 5.62, 6.80)]),             # Chưa đến trăm nghìn,
    dict(name="s3c", v=(3, 7.12), a=[(3, 7.12, 9.35)]),             # bấm giỏ hàng chọn mùi nhé + chỉ tay
]
HOOK_ZOOM = 1.08
HOOK_FOCUS = (580, 1100)      # điểm đứng yên khi zoom: giữa nhãn–lớp nước (nước y≈1200–1380 phóng to tại chỗ,
                              # nắp hộp không trồi lên chạm chữ hook)

# PHỤ ĐỀ: (cảnh nguồn tiếng, giây bắt đầu, giây kết thúc, chữ, vị trí y tâm)
SUBS = [
    (1, 3.38, 4.40, "Hôm qua gấp còn khô.", SUB_Y_DEFAULT),
    (1, 6.25, 7.38, "Sáng nay lôi ra,", SUB_Y_DEFAULT),
    (1, 7.80, 9.16, "vừa ẩm tay, vừa có mùi.", SUB_Y_DEFAULT),
    (2, 0.28, 1.95, "Mình đặt hộp Hando vào tủ,", SUB_Y_DEFAULT),
    (2, 2.05, 4.28, "bóc lớp bạc, để nguyên màng trắng.", SUB_Y_DEFAULT),
    (2, 5.74, 6.36, "Mấy hôm sau,", SUB_Y_WATER),
    (2, 6.36, 7.52, "đáy hộp có nước này!", SUB_Y_WATER),
    (3, 0.94, 2.30, "Hút bớt ẩm trong tủ", SUB_Y_WATER),
    (3, 2.30, 3.62, "mà chẳng cần cắm điện.", SUB_Y_WATER),
    # Cảnh 3 cuối: hộp chiếm x≈490–990 -> phụ đề 2 dòng căn trái ở khoảng trống bên trái, vẫn trong dải 62–72%
    (3, 5.80, 6.66, "Chưa đến\ntrăm nghìn,", SUB_LEFT_TOP),
    (3, 7.24, 8.48, "bấm giỏ hàng\nchọn mùi nhé!", SUB_LEFT_TOP),
]
SUB_SIZE = 56

# SFX (mức so với RMS giọng nói, dB)
SFX_WHOOSH_DB, SFX_POP_DB, SFX_DING_DB = -17, -15, -17


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


# ============================================================================ EDL -> timeline
def frames_of(seg):
    sp = seg.get("speed", 1.0)
    dur = sum(b - a for _, a, b in seg["a"]) / sp
    return int(round(dur * FPS))


def build_timeline():
    t = 0
    for seg in EDL:
        seg.setdefault("speed", 1.0)
        seg["n"] = frames_of(seg)
        seg["t0"] = t / FPS
        t += seg["n"]
        seg["t1"] = t / FPS
    return t


def src2out(scene, ts, snap="next"):
    """Đổi mốc giây trong tiếng gốc của cảnh -> mốc giây trên video xuất."""
    best = None
    for seg in EDL:
        off = seg["t0"]
        for sc, a, b in seg["a"]:
            if sc == scene and a <= ts <= b:
                return off + (ts - a) / seg["speed"]
            if sc == scene:
                cand = (off if ts < a else off + (b - a) / seg["speed"])
                if (snap == "next" and ts < a) or (snap == "prev" and ts > b):
                    d = abs(ts - (a if ts < a else b))
                    if best is None or d < best[0]:
                        best = (d, cand)
            off += (b - a) / seg["speed"]
    if best is None:
        raise ValueError(f"mốc {scene}:{ts} không nằm trong EDL")
    return best[1]


def seg(name):
    return next(s for s in EDL if s["name"] == name)


# ============================================================================ chữ
_fonts = {}


def get_font(kind, size):
    path = {"x": FONT_XBOLD, "b": FONT_BOLD}[kind]
    k = (path, size)
    if k not in _fonts:
        try:
            _fonts[k] = ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)
        except Exception:
            _fonts[k] = ImageFont.truetype(path, size)
    return _fonts[k]


def highlight_spans(text):
    """Tách câu thành [(đoạn, màu)] – tô vàng #FFE066 các từ khóa (khớp nguyên từ, không phân biệt hoa)."""
    low = text.lower()
    marks = [False] * len(text)
    for kw in sorted(KEYWORDS, key=len, reverse=True):
        for m in re.finditer(r"(?<!\w)" + re.escape(kw) + r"(?!\w)", low):
            for i in range(m.start(), m.end()):
                marks[i] = True
    spans = []
    for ch, mk in zip(text, marks):
        col = HL if mk else WHITE
        if spans and spans[-1][1] == col:
            spans[-1][0] += ch
        else:
            spans.append([ch, col])
    return spans


def render_lines(lines, stroke_ratio=0.11, max_w=None, box=None, pad=(0, 0), align="center", gap=0.08):
    """lines: [(spans=[(chữ, màu)], kind, size)] -> ảnh RGBA có viền đen + bóng mờ.
    Tự co cỡ chữ cho vừa max_w. Trả (ảnh, lề bóng)."""
    scale = 1.0
    while True:
        built = []
        for spans, kind, size in lines:
            f = get_font(kind, int(size * scale))
            sw = max(2, int(f.size * stroke_ratio)) if box is None else 0
            w = sum(f.getlength(t) for t, _ in spans) + 2 * sw
            built.append((spans, f, sw, w))
        bw = max(b[3] for b in built) + 2 * pad[0]
        if max_w is None or bw <= max_w or scale < 0.55:
            break
        scale -= 0.03
    heights = [sum(f.getmetrics()) + 2 * sw for _, f, sw, _ in built]
    g = int(lines[0][2] * scale * gap)
    bh = sum(heights) + g * (len(built) - 1) + 2 * pad[1]
    sh = 18
    img = Image.new("RGBA", (int(bw) + 2 * sh, int(bh) + 2 * sh), (0, 0, 0, 0))
    txt = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(txt)
    if box is not None:
        d.rounded_rectangle([sh, sh, sh + bw, sh + bh], 22, fill=box)
    y = sh + pad[1]
    for (spans, f, sw, w), lh in zip(built, heights):
        x = sh + pad[0] + ((bw - 2 * pad[0] - w) / 2 if align == "center" else 0) + sw
        for t, col in spans:
            dark = sum(col[:3]) < 200
            d.text((x, y + sw), t, font=f, fill=col, stroke_width=0 if dark else sw, stroke_fill=BLACK)
            x += f.getlength(t)
        y += lh + g
    # bóng mờ phía sau để chữ nổi trên nền sáng
    alpha = txt.getchannel("A").filter(ImageFilter.GaussianBlur(7))
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    shadow.putalpha(alpha.point(lambda v: int(v * 0.55)))
    img = Image.alpha_composite(img, shadow)
    img = Image.alpha_composite(img, txt)
    return img, sh


def inside_safe(name, x, y, img, sh):
    bx0, by0, bx1, by1 = x + sh, y + sh, x + img.width - sh, y + img.height - sh
    ok = (bx0 >= SAFE["left"] and by0 >= SAFE["top"] and bx1 <= SAFE["right"] and by1 <= SAFE["bottom"])
    assert ok, f'"{name}" lẹm safe zone: {(bx0, by0, bx1, by1)} – giới hạn {SAFE}'
    return (bx0, by0, bx1, by1)


def make_arrow(size=170):
    """Mũi tên vàng viền đen chỉ xuống góc dưới-trái (vẽ bằng đa giác, không cần font)."""
    s = size
    pts = [(0.86, 0.06), (0.98, 0.18), (0.42, 0.74), (0.62, 0.94), (0.06, 0.94), (0.06, 0.38), (0.26, 0.58)]
    pad = 20
    img = Image.new("RGBA", (s + 2 * pad, s + 2 * pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    poly = [(pad + px * s, pad + py * s) for px, py in pts]
    d.polygon(poly, fill=(255, 214, 0, 255), outline=BLACK, width=9)
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sh.putalpha(img.getchannel("A").filter(ImageFilter.GaussianBlur(6)).point(lambda v: int(v * 0.5)))
    return Image.alpha_composite(sh, img), pad


def prepare_overlays(total_dur):
    items = []

    def add(name, img, sh, x, y, t0, t1, anim="fade", **kw):
        box = inside_safe(name, x, y, img, sh)
        items.append(dict(name=name, img=img, x=x, y=y, t0=t0, t1=t1, anim=anim, box=box, **kw))

    hook = seg("hook")
    # 1) CHỮ HOOK 0:00–0:02 – lớn, viền đen dày, nằm giữa-trên (trên nắp hộp, dưới cằm)
    img, sh = render_lines([([("NƯỚC HÚT TỪ", WHITE)], "x", 92),
                            ([("TỦ ÁO ", WHITE), ("ĐÂY!", YELLOW)], "x", 92)],
                           stroke_ratio=0.12, max_w=SAFE["right"] - SAFE["left"])
    add("hook", img, sh, SAFE_CX - img.width // 2, 262 - sh, 0.0, hook["t1"], anim="hookpop")

    # 2) NHÃN GÓC TRÊN TRÁI
    corner = lambda txt: render_lines([([(txt, WHITE)], "b", 44)], box=(0, 0, 0, 165), pad=(24, 12))
    img, sh = corner("Trước khi đặt hộp")
    add("corner1", img, sh, SAFE["left"] - sh, 240 - sh, seg("s1a")["t0"], seg("s1c")["t1"])
    img, sh = corner("Hando 450 ml")
    add("corner2a", img, sh, SAFE["left"] - sh, 240 - sh, seg("s2a")["t0"], seg("s2a")["t1"], fade_out=False)
    img, sh = corner("Hando 450 ml • Sau vài ngày")
    add("corner2b", img, sh, SAFE["left"] - sh, 240 - sh, seg("s2b")["t0"], seg("s2b")["t1"], anim="none")

    # 3) GIÁ + MÙI – pop đúng chữ "Chưa đến…", giữ tới hết
    t_price = src2out(3, 5.80)
    img, sh = render_lines([([("Chưa đến 100.000đ*", YELLOW)], "x", 62),
                            ([("Hoa hồng / Lavender", WHITE)], "x", 44),
                            ([("*Giá thay đổi theo CTKM", (235, 235, 235))], "b", 26)],
                           box=(0, 0, 0, 170), pad=(30, 14), gap=0.18,
                           max_w=SAFE["right"] - SAFE["left"])
    add("price", img, sh, SAFE_CX - img.width // 2, 238 - sh, t_price, total_dur, anim="pop", fade_out=False)

    # 4) MŨI TÊN ĐỘNG chỉ góc dưới-trái – đúng chữ "bấm giỏ hàng"
    t_cart = src2out(3, 7.24)
    img, sh = make_arrow(128)
    # nhún chéo tối đa 14px xuống-trái -> chừa lề để không lẹm safe zone khi nhún
    add("arrow", img, sh, SAFE["left"] + 16 - sh, SAFE["bottom"] - 128 - 16 - sh, t_cart, total_dur,
        anim="arrow", fade_out=False)

    # 5) PHỤ ĐỀ (1 dòng / cụm, tô từ khóa, căn giữa vùng an toàn)
    subs = []
    for sc, a, b, text, yc in SUBS:
        t0 = src2out(sc, a, "next")
        t1 = src2out(sc, b, "prev")
        subs.append([t0, t1, text, yc])
    for i, s in enumerate(subs):          # giữ chữ tới cụm kế (tối đa +0.4s), không chồng nhau
        nxt = subs[i + 1][0] if i + 1 < len(subs) else total_dur
        s[1] = min(nxt, s[1] + 0.4)
    for t0, t1, text, yc in subs:
        lines = [(highlight_spans(l), "x", SUB_SIZE) for l in text.split("\n")]
        if yc == SUB_LEFT_TOP:
            img, sh = render_lines(lines, max_w=440, align="left", gap=0.0)
            x, y = SAFE["left"] - sh, int(SUB_BAND[0]) + 2 - sh
        else:
            img, sh = render_lines(lines, max_w=SAFE["right"] - SAFE["left"])
            x, y = SAFE_CX - img.width // 2, int(yc - img.height / 2)
        add("sub:" + text.replace("\n", " "), img, sh, x, y, t0, t1, anim="sub")
    return items


def ease_out_back(p, c1=1.7):
    return 1 + (c1 + 1) * (p - 1) ** 3 + c1 * (p - 1) ** 2


def composite(frame, items, t, flash_times):
    base = Image.fromarray(frame).convert("RGBA")
    for it in items:
        if not (it["t0"] <= t < it["t1"]):
            continue
        im, x, y = it["img"], it["x"], it["y"]
        local = t - it["t0"]
        a, s, dx, dy = 1.0, 1.0, 0, 0
        anim = it["anim"]
        if anim == "fade":
            a = min(1.0, local / 0.2)
        elif anim == "hookpop":                      # có chữ ngay frame 0, bật nhẹ 0.85 -> 1
            s = 0.85 + 0.15 * ease_out_back(min(1.0, local / 0.25))
        elif anim == "pop":
            s = 0.6 + 0.4 * ease_out_back(min(1.0, local / 0.28))
            a = min(1.0, local / 0.1)
        elif anim == "sub":
            s = 0.9 + 0.1 * ease_out_back(min(1.0, local / 0.14))
        elif anim == "arrow":                        # bật vào rồi nhún theo hướng chéo xuống-trái
            s = 0.5 + 0.5 * ease_out_back(min(1.0, local / 0.3))
            b = 14 * abs(np.sin(np.pi * local / 0.55))
            dx, dy = -b, b
        if it.get("fade_out", True) and it["t1"] - t < 0.15 and anim != "sub":
            a = min(a, max(0.0, (it["t1"] - t) / 0.15))
        if s != 1.0 or a != 1.0:
            nw, nh = max(1, int(im.width * s)), max(1, int(im.height * s))
            im2 = im.resize((nw, nh), Image.BILINEAR) if s != 1.0 else im.copy()
            if a < 1.0:
                im2.putalpha(im2.getchannel("A").point(lambda v: int(v * a)))
            x += (im.width - im2.width) // 2
            y += (im.height - im2.height) // 2
            im = im2
        base.alpha_composite(im, (int(x + dx), int(y + dy)))
    # flash trắng 0.1s quanh điểm cắt "sau vài ngày"
    for tf in flash_times:
        d = abs(t - tf)
        if d < 0.06:
            a = 0.9 * (1 - d / 0.06) if t >= tf else 0.5 * (1 - d / 0.06)
            if a > 0:
                white = Image.new("RGBA", base.size, (255, 255, 255, int(255 * a)))
                base.alpha_composite(white)
    return np.asarray(base.convert("RGB"))


# ============================================================================ âm thanh
def loudness(path, extra=None):
    cmd = ["ffmpeg", "-hide_banner"] + (extra or []) + ["-i", path, "-af",
           "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"]
    out = subprocess.run(cmd, capture_output=True, text=True).stderr
    return json.loads(out[out.rfind("{"):out.rfind("}") + 1])


def scene_gain_db():
    """Gain tuyến tính đưa từng clip về -14 LUFS (đo trên cả clip, chỉ phần có tiếng tính vào)."""
    g = {}
    for i, p in SCENE.items():
        lufs = float(loudness(p)["input_i"])
        g[i] = TARGET_LUFS - lufs
        print(f"   scene{i}: {lufs:.1f} LUFS -> {g[i]:+.1f} dB")
    return g


def build_voice(tmp, gains):
    """Ghép tiếng theo EDL: atrim từng mẩu (fade 6ms chống tách), atempo cho đoạn tăng tốc,
    ép độ dài mỗi đoạn = đúng số frame hình -> tiếng hình không trôi."""
    inputs, fc, labels = [], [], []
    idx = {}
    for i, p in SCENE.items():
        idx[i] = len(inputs) // 2
        inputs += ["-i", p]
    k = 0
    for s in EDL:
        pieces = []
        for sc, a, b in s["a"]:
            d = b - a
            lab = f"p{k}"
            k += 1
            fc.append(f"[{idx[sc]}:a]aresample={SR},aformat=channel_layouts=stereo,"
                      f"atrim={a:.4f}:{b:.4f},asetpts=PTS-STARTPTS,volume={gains[sc]:.2f}dB,"
                      f"afade=t=in:d=0.006,afade=t=out:st={d - 0.006:.4f}:d=0.006[{lab}]")
            pieces.append(f"[{lab}]")
        dur = s["n"] / FPS
        tempo = f"atempo={s['speed']}," if s["speed"] != 1.0 else ""
        cat = f"concat=n={len(pieces)}:v=0:a=1," if len(pieces) > 1 else "anull,"
        fc.append("".join(pieces) + cat + tempo + f"apad=whole_dur={dur:.5f},atrim=0:{dur:.5f},"
                  f"asetpts=PTS-STARTPTS[s{s['name']}]")
        labels.append(f"[s{s['name']}]")
    fc.append("".join(labels) + f"concat=n={len(labels)}:v=0:a=1,highpass=f=80[v]")
    out = os.path.join(tmp, "voice.wav")
    run(["ffmpeg", "-v", "error", "-y"] + inputs + ["-filter_complex", ";".join(fc), "-map", "[v]",
                                                    "-c:a", "pcm_f32le", "-ar", str(SR), out])
    return out


def sfx_whoosh(d=0.42):
    rng = np.random.default_rng(1)
    n = int(d * SR)
    t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    out, zi = np.zeros(n), None
    for i in range(0, n, 256):
        p = i / n
        fc = 500 + 3500 * np.sin(np.pi * min(p * 1.1, 1)) ** 1.5
        b, a = signal.butter(2, [fc * 0.6 / (SR / 2), min(fc * 1.6, 20000) / (SR / 2)], "band")
        if zi is None:
            zi = np.zeros(max(len(a), len(b)) - 1)
        out[i:i + 256], zi = signal.lfilter(b, a, nz[i:i + 256], zi=zi)
    w = out * np.sin(np.pi * t / d) ** 2
    p = t / d
    return np.stack([w * (1 - 0.6 * p), w * (0.4 + 0.6 * p)], 1)


def sfx_pop():
    t = np.arange(int(0.15 * SR)) / SR
    f = 420 + 950 * np.exp(-t * 40)
    w = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 34) * (1 - np.exp(-t * 2000))
    return np.stack([w, w], 1)


def sfx_ding():
    t = np.arange(int(1.2 * SR)) / SR
    f = 440 * 2 ** ((88 - 69) / 12)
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
    return 20 * np.log10(np.sqrt((r[20 * np.log10(r + 1e-9) > -35] ** 2).mean()))


def at_level(clip, ref_db, rel_db):
    m = np.abs(clip).mean(1)
    core = clip[m > m.max() * 0.1]
    return clip * 10 ** ((ref_db + rel_db - rms_db(core)) / 20)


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


def build_audio(tmp, total_dur, bgm, sfx_times):
    gains = scene_gain_db()
    sr, voice = wavfile.read(build_voice(tmp, gains))
    voice = voice.astype(np.float64)
    n = int(round(total_dur * SR))
    mix = np.zeros((n, 2))
    mix[:min(n, len(voice))] = voice[:n]
    ref = voice_rms_db(voice)
    for kind, t in sfx_times:
        clip = {"whoosh": (sfx_whoosh, SFX_WHOOSH_DB), "pop": (sfx_pop, SFX_POP_DB),
                "ding": (sfx_ding, SFX_DING_DB)}[kind]
        c = at_level(clip[0](), ref, clip[1])
        # whoosh: đỉnh rơi đúng điểm cắt
        place(mix, c, t - (0.21 if kind == "whoosh" and t > 0.3 else 0))
    pre = os.path.join(tmp, "pre.wav")
    wavfile.write(pre, SR, mix.astype(np.float32))
    inputs = ["-i", pre]
    fc = []
    last = "0:a"
    if bgm:
        bl = float(loudness(bgm, ["-t", str(total_dur)])["input_i"])
        inputs += ["-stream_loop", "-1", "-i", bgm]
        fc.append(f"[1:a]aresample={SR},aformat=channel_layouts=stereo,atrim=0:{total_dur:.4f},"
                  f"asetpts=PTS-STARTPTS,volume={BGM_LUFS - bl:.2f}dB,"
                  f"afade=t=out:st={total_dur - BGM_FADE_OUT:.4f}:d={BGM_FADE_OUT}[bgm]")
        fc.append("[0:a][bgm]amix=inputs=2:duration=first:normalize=0[m]")
        last = "m"
    fc.append(f"[{last}]anull[mix]")
    mixed = os.path.join(tmp, "mixed.wav")
    run(["ffmpeg", "-v", "error", "-y"] + inputs + ["-filter_complex", ";".join(fc), "-map", "[mix]",
                                                    "-c:a", "pcm_f32le", mixed])
    # chỉnh tổng về -14 LUFS (gain tuyến tính) + limiter chặn đỉnh (latency=1: không trễ tiếng)
    corr = TARGET_LUFS - float(loudness(mixed)["input_i"])
    out = os.path.join(tmp, "audio.wav")
    run(["ffmpeg", "-v", "error", "-y", "-i", mixed, "-af",
         f"volume={corr:.2f}dB,alimiter=limit=0.84:attack=5:release=60:level=disabled:latency=1,"
         f"apad=whole_dur={total_dur:.5f},atrim=0:{total_dur:.5f}",
         "-c:a", "pcm_s16le", "-ar", str(SR), out])
    return out


# ============================================================================ video nền
def build_base(tmp, total_frames):
    inputs, fc, labels = [], [], []
    idx = {}
    for i, p in SCENE.items():
        idx[i] = len(inputs) // 2
        inputs += ["-i", p]
    for s in EDL:
        sc, vin = s["v"]
        n = s["n"]
        src_dur = n / FPS * s["speed"] + 0.2
        chain = (f"[{idx[sc]}:v]trim=start={vin:.4f}:duration={src_dur:.4f},"
                 f"setpts=(PTS-STARTPTS)/{s['speed']},fps={FPS},"
                 f"scale={W}:{H}:flags=lanczos,setsar=1")
        if s.get("zoom"):
            # zoom 1.0 -> 1.08 (ease-out) giữ cố định điểm HOOK_FOCUS (lớp nước)
            D = n / FPS
            z = f"(1+{HOOK_ZOOM - 1}*(1-pow(1-min(t/{D:.4f},1),2)))"
            fx, fy = HOOK_FOCUS
            chain += (f",scale=w='trunc({W}*{z}/2)*2':h='trunc({H}*{z}/2)*2':eval=frame:flags=bicubic,"
                      f"crop={W}:{H}:x='clip({fx}*(iw/{W}-1),0,iw-{W})':y='clip({fy}*(ih/{H}-1),0,ih-{H})'")
        chain += f",trim=end_frame={n},setpts=PTS-STARTPTS[v{s['name']}]"
        fc.append(chain)
        labels.append(f"[v{s['name']}]")
    fc.append("".join(labels) + f"concat=n={len(labels)}:v=1:a=0,format=yuv420p[v]")
    out = os.path.join(tmp, "base.mp4")
    run(["ffmpeg", "-v", "error", "-y"] + inputs + ["-filter_complex", ";".join(fc), "-map", "[v]",
                                                    "-frames:v", str(total_frames),
                                                    "-c:v", "libx264", "-crf", "12", "-preset", "fast", out])
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bgm", default=None, help="file nhạc nền (mặc định: tự tìm *.mp3 trong thư mục)")
    ap.add_argument("--no-bgm", action="store_true")
    ap.add_argument("-o", "--output", default=OUTPUT)
    a = ap.parse_args()
    for pth in list(SCENE.values()) + [FONT_XBOLD, FONT_BOLD]:
        if not os.path.isfile(pth):
            sys.exit(f"Không tìm thấy: {pth}")
    bgm = None if a.no_bgm else find_bgm(a.bgm)
    tmp = tempfile.mkdtemp(prefix="hando_")

    total_frames = build_timeline()
    total = total_frames / FPS
    print(f"Timeline: {total:.2f}s ({total_frames} frames)")
    for s in EDL:
        print(f"   {s['name']:5s} {s['t0']:6.2f}–{s['t1']:6.2f}s  hình scene{s['v'][0]}@{s['v'][1]:.2f}s"
              f"  x{s['speed']}{'  (tắt tiếng gốc, J-cut)' if s.get('mute') else ''}")

    print("1/4 Chữ + kiểm tra safe zone…")
    items = prepare_overlays(total)
    t_flash = seg("s2b")["t0"]
    t_cart = src2out(3, 7.24)
    sfx = [("whoosh", 0.0), ("pop", 0.03), ("whoosh", t_flash), ("ding", t_cart)]
    print(f"   flash/whoosh @ {t_flash:.2f}s · mũi tên/ding @ {t_cart:.2f}s")
    print("2/4 Âm thanh… nhạc nền:", os.path.basename(bgm) if bgm else "không có – chỉ giọng + SFX")
    audio = build_audio(tmp, total, bgm, sfx)
    print("3/4 Video nền (EDL + zoom hook)…")
    base = build_base(tmp, total_frames)
    print("4/4 Ghép chữ + xuất file…")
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
    for i in range(total_frames):
        buf = dec.stdout.read(fsz)
        if len(buf) == fsz:
            last = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        enc.stdin.write(composite(last, items, i / FPS, [t_flash]).tobytes())
    dec.stdout.close()
    dec.wait()
    enc.stdin.close()
    enc.wait()
    # in mốc để kiểm tra
    with open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(dict(total=total, edl=[{k: v for k, v in s.items()} for s in EDL],
                       overlays=[dict(name=i["name"], t0=round(i["t0"], 3), t1=round(i["t1"], 3), box=i["box"])
                                 for i in items]), f, ensure_ascii=False, indent=1)
    print("Xong:", a.output)


if __name__ == "__main__":
    main()
