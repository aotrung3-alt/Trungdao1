#!/usr/bin/env python3
"""
Video affiliate 9:16 · 30s – Quạt sưởi gốm FUJIHOME FH1100

  scene1.mp4 (0–10s) + scene2.mp4 (10–20s) + scene3.mp4 (20–30s) [+ nhạc nền lo-fi nếu có]
  -> final_fujihome_fh1100_30s.mp4   (1080x1920, 30fps, H.264 libx264, AAC 48kHz, -14 LUFS)

Cần: ffmpeg >= 5, Python 3.8+, numpy, Pillow (có libraqm để dựng dấu tiếng Việt chuẩn)
Chạy:  python3 make_fujihome_video.py
       python3 make_fujihome_video.py --bgm lofi.mp3        # chỉ định nhạc nền
"""
import argparse
import glob
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
# ================================ ĐƯỜNG DẪN (sửa tại đây) ================================
SCENES = [os.path.join(HERE, f"scene{i}.mp4") for i in (1, 2, 3)]
OUTPUT = os.path.join(HERE, "final_fujihome_fh1100_30s.mp4")
FONT_XBOLD = os.path.join(HERE, "..", "fonts", "BeVietnamPro-ExtraBold.ttf")
FONT_BOLD = os.path.join(HERE, "..", "fonts", "BeVietnamPro-Bold.ttf")
FONT_FALLBACK = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"  # cho ký tự font chính thiếu (↙)
# Nhạc nền: tự dùng file nhạc đầu tiên tìm thấy trong thư mục (bgm.mp3, *lofi*.mp3 ...) – không có thì bỏ qua
BGM_GLOBS = ["bgm.mp3", "bgm.m4a", "bgm.wav", "*lofi*.mp3", "*lo-fi*.mp3", "*.mp3"]
# ==========================================================================================

W, H, FPS, SCENE_DUR, DUR, SR = 1080, 1920, 30, 10.0, 30.0, 48000
NF = int(DUR * FPS)
TARGET_LUFS = -14.0

# Vùng an toàn TikTok/Shopee: mép trên >= 180, mép dưới >= 350, mép phải >= 140 (trái dùng 60)
SAFE = dict(left=60, top=180, right=W - 140, bottom=H - 350)  # x <= 940, y <= 1570
SAFE_CX = (SAFE["left"] + SAFE["right"]) // 2  # 500

WHITE, BLACK = (255, 255, 255), (20, 20, 20)
YELLOW = (255, 212, 59)
ORANGE_BG = (255, 176, 32, 245)
DARK_BG = (0, 0, 0, 160)

# --------------------------------------------------------------------------------------------
# CHỮ TRÊN MÀN HÌNH
#   rows : [(chữ, "x"=ExtraBold | "b"=Bold, cỡ, màu)]
#   anchor: ("center", y_top) | ("left", y_top) – y_top là mép trên hộp chữ
#   anim : "fade" | "pop"
# Vị trí đã đo trên khung hình thật: không che mặt nhân vật, không che quạt sưởi.
# --------------------------------------------------------------------------------------------
TEXTS = [
    # Cảnh 1, shot rộng (0–2.96s): mặt ở y≈400–675 -> hộp chữ lớn ở 1/3 trên, phía trên đầu
    dict(t=(0.0, 3.0), rows=[("Tay cóng,", "x", 74, WHITE), ("gõ phím cũng khó?", "x", 74, WHITE)],
         anchor=("center", 188), anim="none"),          # vào thẳng từ frame 0, không fade-in
    # Cảnh 1, cận bàn phím: dải bàn trống phía trên bàn phím (bàn phím bắt đầu y≈970)
    dict(t=(3.0, 10.0), rows=[("Gõ vài chữ, lại xoa tay", "x", 56, WHITE)],
         anchor=("center", 560), anim="fade"),
    # Cảnh 2: dải giữa – dưới mặt (y≤560), trên nóc quạt (y≥1000)
    dict(t=(10.0, 15.0), rows=[("Quạt sưởi gốm FUJIHOME FH1100", "x", 54, WHITE),
                               ("Không chói mắt", "b", 40, YELLOW)],
         anchor=("center", 700), anim="fade"),
    # 15.0s: tay bắt đầu nghiêng quạt (~14.75s) -> pop-in
    dict(t=(15.0, 20.0), rows=[("Tự ngắt khi nghiêng đổ", "x", 62, BLACK)],
         anchor=("center", 680), anim="pop", bg=(255, 212, 59, 248)),
    # Cảnh 3: dải trên – rèm cửa phía trên đầu nhân vật
    dict(t=(20.0, 25.0), rows=[("Ấm ngay góc làm việc", "x", 62, WHITE)],
         anchor=("center", 200), anim="fade"),
    # Giá: pop-up giữa-dưới vùng an toàn, giữ tới hết video
    dict(t=(25.0, 30.0), rows=[("490.000đ · Bảo hành 24 tháng", "x", 56, YELLOW)],
         anchor=("center", 1010), anim="pop", fade_out=False),
    # CTA lệch góc dưới-trái theo hướng tay chỉ; nằm ngay trên quạt (quạt ở x≈100–360, y≈1300–1640)
    dict(t=(27.5, 30.0), rows=[("Bấm giỏ hàng ↙", "x", 58, BLACK)],
         anchor=("left", 1170), anim="pop", bg=ORANGE_BG, fade_out=False),
]

# Hook 0–0.25s: punch-in 1.05 -> 1.0 + rung nhẹ tắt dần
HOOK_DUR, HOOK_ZOOM, HOOK_SHAKE = 0.25, 1.05, 10

# Nhạc nền (nếu có): 0–10s 6%, 10–30s 13%, fade-out 0.5s cuối (tính trên nhạc đã chuẩn về -14 LUFS)
BGM_LVL_1, BGM_LVL_2, BGM_FADE_OUT = 0.06, 0.13, 0.5


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


# ---------------------------------------------------------------------------- chữ
_fonts = {}


def get_font(kind, size):
    path = {"x": FONT_XBOLD, "b": FONT_BOLD, "fb": FONT_FALLBACK}[kind]
    k = (path, size)
    if k not in _fonts:
        try:
            _fonts[k] = ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)
        except Exception:
            _fonts[k] = ImageFont.truetype(path, size)
    return _fonts[k]


def has_glyph(font, ch):
    try:
        from fontTools.ttLib import TTFont
    except ImportError:
        return ch != "↙"
    key = font.path
    if key not in has_glyph.cache:
        has_glyph.cache[key] = TTFont(key).getBestCmap()
    return ord(ch) in has_glyph.cache[key]


has_glyph.cache = {}


def runs(text, f, size):
    """Tách chuỗi thành đoạn [(chữ, font)] – ký tự font chính thiếu dùng font dự phòng."""
    out = []
    for ch in text:
        fo = f if (ch == " " or has_glyph(f, ch)) else get_font("fb", size)
        if out and out[-1][1] is fo:
            out[-1][0] += ch
        else:
            out.append([ch, fo])
    return out


def render_block(rows, bg=DARK_BG, max_w=SAFE["right"] - SAFE["left"]):
    scale = 1.0
    while True:  # tự co để vừa vùng an toàn
        lines = []
        for text, kind, size, col in rows:
            sz = int(size * scale)
            f = get_font(kind, sz)
            rr = runs(text, f, sz)
            w = sum(fo.getlength(t) for t, fo in rr)
            lines.append((rr, f, col, w))
        padx = int(rows[0][2] * scale * 0.45)
        if max(l[3] for l in lines) + 2 * padx <= max_w or scale < 0.6:
            break
        scale -= 0.04
    pady, gap, radius, sh = int(padx * 0.5), int(rows[0][2] * scale * 0.12), 20, 16
    heights = [sum(f.getmetrics()) for _, f, _, _ in lines]
    bw = int(max(l[3] for l in lines)) + 2 * padx
    bh = sum(heights) + gap * (len(lines) - 1) + 2 * pady
    img = Image.new("RGBA", (bw + 2 * sh, bh + 2 * sh), (0, 0, 0, 0))
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([sh, sh + 6, sh + bw, sh + bh + 6], radius, fill=(0, 0, 0, 110))
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(8)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([sh, sh, sh + bw, sh + bh], radius, fill=bg)
    y = sh + pady
    for (rr, f, col, w), lh in zip(lines, heights):
        x = sh + (bw - w) / 2
        dark_text = sum(col) < 200
        for t, fo in rr:
            # căn baseline font dự phòng theo font chính
            dy = f.getmetrics()[0] - fo.getmetrics()[0]
            d.text((x, y + dy), t, font=fo, fill=col,
                   stroke_width=0 if dark_text else max(2, f.size // 26), stroke_fill=(0, 0, 0, 220))
            x += fo.getlength(t)
        y += lh + gap
    return img, sh


def ease_out_back(p, c1=1.7):
    return 1 + (c1 + 1) * (p - 1) ** 3 + c1 * (p - 1) ** 2


def prepare_texts():
    items = []
    for t in TEXTS:
        img, sh = render_block(t["rows"], t.get("bg", DARK_BG))
        side, top = t["anchor"]
        x = SAFE_CX - img.width // 2 if side == "center" else SAFE["left"] - sh
        y = top - sh
        # kiểm tra vùng an toàn (bỏ phần bóng đổ)
        bx0, by0, bx1, by1 = x + sh, y + sh, x + img.width - sh, y + img.height - sh
        assert bx0 >= SAFE["left"] - 1 and by0 >= SAFE["top"] and bx1 <= SAFE["right"] and by1 <= SAFE["bottom"], \
            f'"{t["rows"][0][0]}" ra ngoài vùng an toàn: {(bx0, by0, bx1, by1)}'
        items.append(dict(img=img, x=x, y=y, t0=t["t"][0], t1=t["t"][1], anim=t["anim"],
                          fade_out=t.get("fade_out", True)))
    return items


def composite(frame, items, t):
    base = Image.fromarray(frame).convert("RGBA")
    for it in items:
        if not (it["t0"] <= t < it["t1"] or (t >= it["t1"] and not it["fade_out"] and it["t1"] >= DUR)):
            continue
        im, x, y = it["img"], it["x"], it["y"]
        local = t - it["t0"]
        a = 1.0
        s = 1.0
        if it["anim"] == "fade":
            a = min(1.0, local / 0.2)
        elif it["anim"] == "pop":
            p = min(1.0, local / 0.28)
            s = 0.6 + 0.4 * ease_out_back(p)
            a = min(1.0, local / 0.1)
        if it["fade_out"] and it["t1"] - t < 0.2:
            a = min(a, max(0.0, (it["t1"] - t) / 0.2))
        if s != 1.0 or a != 1.0:
            nw, nh = max(1, int(im.width * s)), max(1, int(im.height * s))
            im2 = im.resize((nw, nh), Image.BILINEAR) if s != 1.0 else im.copy()
            if a < 1.0:
                im2.putalpha(im2.getchannel("A").point(lambda v: int(v * a)))
            x += (im.width - im2.width) // 2
            y += (im.height - im2.height) // 2
            im = im2
        base.alpha_composite(im, (int(x), int(y)))
    return np.asarray(base.convert("RGB"))


# ---------------------------------------------------------------------------- âm thanh
def loudness(path, extra=None):
    cmd = ["ffmpeg", "-hide_banner"] + (extra or []) + ["-i", path, "-af",
           "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"]
    out = subprocess.run(cmd, capture_output=True, text=True).stderr
    return json.loads(out[out.rfind("{"):out.rfind("}") + 1])


def find_bgm(arg):
    if arg:
        return arg if os.path.isfile(arg) else None
    for g in BGM_GLOBS:
        for p in sorted(glob.glob(os.path.join(HERE, g))):
            return p
    return None


def build_audio(tmp, bgm):
    # Mỗi cảnh: cắt đúng 10.000s, gain tuyến tính về -14 LUFS (đều giữa 3 cảnh, không nén biến dạng)
    parts = []
    for i, s in enumerate(SCENES):
        lufs = float(loudness(s, ["-t", str(SCENE_DUR)])["input_i"])
        g = TARGET_LUFS - lufs
        print(f"   {os.path.basename(s)}: {lufs:.1f} LUFS -> {g:+.1f} dB")
        parts.append(f"[{i}:a]aresample={SR},aformat=channel_layouts=stereo,atrim=0:{SCENE_DUR},"
                     f"asetpts=PTS-STARTPTS,apad=whole_dur={SCENE_DUR},volume={g:.2f}dB[a{i}]")
    fc = parts + ["[a0][a1][a2]concat=n=3:v=0:a=1,highpass=f=70[voice]"]
    inputs = sum([["-i", s] for s in SCENES], [])
    if bgm:
        bl = float(loudness(bgm, ["-t", str(DUR)])["input_i"])
        vol = (f"if(lt(t,{SCENE_DUR}),{BGM_LVL_1},{BGM_LVL_2})*"
               f"min(1,max(0,({DUR}-t)/{BGM_FADE_OUT}))")
        inputs += ["-stream_loop", "-1", "-i", bgm]
        fc.append(f"[3:a]aresample={SR},aformat=channel_layouts=stereo,atrim=0:{DUR},asetpts=PTS-STARTPTS,"
                  f"volume={TARGET_LUFS - bl:.2f}dB,volume='{vol}':eval=frame[bgm]")
        fc.append("[voice][bgm]amix=inputs=2:duration=first:normalize=0[mix]")
        last = "mix"
    else:
        last = "voice"
    # limiter chặn đỉnh, latency=1 bù trễ -> tiếng khớp hình; ép đủ 30.000s
    fc.append(f"[{last}]alimiter=limit=0.84:attack=5:release=60:level=disabled:latency=1,"
              f"apad=whole_dur={DUR},atrim=0:{DUR}[aout]")
    out = os.path.join(tmp, "audio.wav")
    run(["ffmpeg", "-v", "error", "-y"] + inputs + ["-filter_complex", ";".join(fc), "-map", "[aout]",
                                                    "-c:a", "pcm_s16le", "-ar", str(SR), out])
    return out


# ---------------------------------------------------------------------------- video nền
def build_base(tmp):
    """Cut thẳng tại 10s/20s, 1080x1920@30fps, hook punch-in + rung nhẹ 0–0.25s."""
    p = f"clip(t/{HOOK_DUR},0,1)"
    z = f"({HOOK_ZOOM}-{HOOK_ZOOM - 1}*(1-pow(1-{p},3)))"
    shake = f"{HOOK_SHAKE}*(1-{p})*sin(2*PI*t*28)"
    fc = []
    for i in range(3):
        fc.append(f"[{i}:v]fps={FPS},trim=0:{SCENE_DUR},setpts=PTS-STARTPTS,"
                  f"scale={W}:{H}:flags=lanczos,setsar=1[v{i}]")
    fc.append(f"[v0]scale=w='trunc({W}*{z}/2)*2':h='trunc({H}*{z}/2)*2':eval=frame:flags=bicubic,"
              f"crop={W}:{H}:x='clip((iw-{W})/2+{shake},0,iw-{W})':"
              f"y='clip((ih-{H})/2+0.6*{shake},0,ih-{H})'[v0h]")
    fc.append("[v0h][v1][v2]concat=n=3:v=1:a=0,format=yuv420p[v]")
    out = os.path.join(tmp, "base.mp4")
    run(["ffmpeg", "-v", "error", "-y"] + sum([["-i", s] for s in SCENES], []) +
        ["-filter_complex", ";".join(fc), "-map", "[v]", "-frames:v", str(NF),
         "-c:v", "libx264", "-crf", "12", "-preset", "fast", out])
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bgm", default=None, help="file nhạc nền (mặc định: tự tìm trong thư mục)")
    ap.add_argument("--no-bgm", action="store_true")
    ap.add_argument("-o", "--output", default=OUTPUT)
    a = ap.parse_args()
    for pth in SCENES + [FONT_XBOLD, FONT_BOLD]:
        if not os.path.isfile(pth):
            sys.exit(f"Không tìm thấy: {pth}")
    bgm = None if a.no_bgm else find_bgm(a.bgm)
    tmp = tempfile.mkdtemp(prefix="fujihome_")

    print("1/4 Chữ (kiểm tra vùng an toàn)…")
    items = prepare_texts()
    print("2/4 Âm thanh… nhạc nền:", os.path.basename(bgm) if bgm else "không có – giữ âm gốc 3 clip")
    audio = build_audio(tmp, bgm)
    print("3/4 Video nền (cut thẳng + hook)…")
    base = build_base(tmp)
    print("4/4 Ghép chữ + xuất file…")
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", base, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                           stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                            "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", audio,
                            "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-profile:v", "high",
                            "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
                            "-t", str(DUR), "-movflags", "+faststart", a.output], stdin=subprocess.PIPE)
    fsz = W * H * 3
    last = None
    for i in range(NF):
        buf = dec.stdout.read(fsz)
        if len(buf) == fsz:
            last = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        enc.stdin.write(composite(last, items, i / FPS).tobytes())
    dec.stdout.close()
    dec.wait()
    enc.stdin.close()
    enc.wait()
    print("Xong:", a.output)


if __name__ == "__main__":
    main()
