#!/usr/bin/env python3
"""
Edit input_30s.mp4 (9:16, 30s, 3 cảnh 0–10 / 10–20 / 20–30s) -> output_tiktok_final.mp4
  1080x1920 · 30fps · H.264 (libx264) · AAC 48kHz · -14 LUFS

Cần: ffmpeg >= 5, Python 3.8+, numpy, scipy, Pillow (có libraqm để dựng dấu tiếng Việt chuẩn)

Chạy:
    python3 edit_tiktok.py                       # bản chính
    python3 edit_tiktok.py --title-y 340         # tiêu đề đúng y=340 như brief (sẽ đè lên mặt nhân vật)
    python3 edit_tiktok.py --subs brief          # phụ đề theo khối thời gian gốc của brief
    python3 edit_tiktok.py --bgm bgm.mp3         # có nhạc nền (mặc định tự dùng ./bgm.mp3 nếu tồn tại)
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
# ============================== ĐƯỜNG DẪN (sửa tại đây) ==============================
INPUT = os.path.join(HERE, "input_30s.mp4")
OUTPUT = os.path.join(HERE, "output_tiktok_final.mp4")
BGM = os.path.join(HERE, "bgm.mp3")                                   # tùy chọn
FONT_XBOLD = os.path.join(HERE, "..", "fonts", "BeVietnamPro-ExtraBold.ttf")  # dòng đậm
FONT_BOLD = os.path.join(HERE, "..", "fonts", "BeVietnamPro-Bold.ttf")        # dòng thường / phụ đề
# =====================================================================================

W, H, FPS, DUR, SR = 1080, 1920, 30, 30.0, 48000
TARGET_LUFS = -14.0

# Safe zone: không đặt chữ ở y < 290 (15% trên), y > 1440 (25% dưới), x > 918 (15% phải)
SAFE_TOP, SAFE_BOTTOM, SAFE_RIGHT, SAFE_LEFT = 290, 1440, 918, 60
SAFE_CX = (SAFE_LEFT + SAFE_RIGHT) // 2  # trục giữa của vùng an toàn (489px)

WHITE = (255, 255, 255)
YELLOW = (255, 212, 59)  # #FFD43B
BOX = (0, 0, 0, 166)     # rgba(0,0,0,0.65)

# ------------------------------ TIÊU ĐỀ THEO CẢNH ------------------------------
# lines: [(chữ, font, tỉ lệ cỡ, màu)]  – dòng 2 nhỏ hơn 15% (0.85)
TITLES = [
    (0.3, 9.8, [("Phơi ba hôm, lòng giày vẫn ẩm", "x", 1.0, WHITE)]),
    (10.2, 19.8, [("Xiaomi Sothing DSHJ-S-1904", "x", 1.0, WHITE),
                  ("Hẹn giờ 3H / 6H / 9H", "b", 0.85, WHITE)]),
    (20.2, 29.8, [("Đỡ ẩm, đỡ mùi", "x", 1.0, WHITE),
                  ("250.000–350.000đ · Bấm giỏ hàng", "b", 0.85, YELLOW)]),
]
TITLE_SIZE = 60
# Mép trên khối tiêu đề. Brief: y≈340, nhưng ở y=340 khối chữ đè lên trán/mắt nhân vật
# (mặt nằm khoảng y 180–540 ở hầu hết các shot) -> mặc định đặt ngay dưới cằm, vẫn ở nửa trên safe zone.
TITLE_Y_DEFAULT = 620

# ------------------------------ PHỤ ĐỀ ------------------------------
# "sync": chia câu theo thoại thật (đo bằng nhận dạng giọng nói), nằm trong khối thời gian của brief
SUBS_SYNC = [
    (0.0, 3.0, "Giày phơi ba hôm vẫn ẩm rì à?"),                      # thoại 0.0–2.3s
    (4.2, 6.1, "Sờ ngoài tưởng khô rồi."),                             # thoại 4.3–5.8s
    (6.1, 10.0, "Thò tay vào mới biết trong gót vẫn ẩm."),             # thoại 6.2–8.6s
    (13.6, 16.1, "Mình dùng máy sấy giày Xiaomi Sothing."),            # thoại 13.7–15.7s
    (16.1, 20.0, "Mỗi chiếc một đầu sấy, rồi bấm hẹn giờ ngay trên dây."),  # thoại từ 16.2s
    (23.0, 26.5, "Sáng sờ lại, gót khô rồi, mùi ẩm cũng đỡ."),         # thoại 23.1–25.8s
    (27.0, 30.0, "Tầm hai trăm rưỡi đến ba trăm rưỡi nghìn.\nBấm giỏ hàng xem nhé."),  # thoại 27.1–29.9s
]
# "brief": đúng khối thời gian trong brief
SUBS_BRIEF = [
    (0.0, 3.0, "Giày phơi ba hôm vẫn ẩm rì à?"),
    (3.0, 10.0, "Sờ ngoài tưởng khô rồi.\nThò tay vào mới biết trong gót vẫn ẩm."),
    (10.0, 20.0, "Mình dùng máy sấy giày Xiaomi Sothing.\nMỗi chiếc một đầu sấy,\nrồi bấm hẹn giờ ngay trên dây."),
    (20.0, 25.0, "Sáng sờ lại, gót khô rồi, mùi ẩm cũng đỡ."),
    (25.0, 30.0, "Tầm hai trăm rưỡi đến ba trăm rưỡi nghìn.\nBấm giỏ hàng xem nhé."),
]
SUB_SIZE = 46
SUB_BOTTOM = 1330   # đáy khối phụ đề (quanh y≈1320, chừa chỗ cho mũi tên 1340–1440)
SUB_MAX_W = 820

# ------------------------------ HIỆU ỨNG ------------------------------
ZOOM = (16.0, 17.2, 1.06)          # zoom vào tâm lúc bấm nút hẹn giờ, rồi trả về 1.0
FLASH = (19.9, 20.083, 20.33, 0.85)  # white flash: lên từ 19.9s, đỉnh tại điểm cắt 20.083s, tắt 20.33s
ARROW = (27.5, 30.0, 160, 1380)    # mũi tên nhấp nháy: tâm x=160, đáy chạm ~y=1440, tâm ~1380
TEXT_FADE = 0.2

# ------------------------------ ÂM THANH ------------------------------
BGM_IN = 6.0
BGM_DB_MAIN, BGM_DB_END, BGM_END_FROM = -24.0, -20.0, 25.0  # so với mức thoại
DUCK_DB = -4.0


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


def font(kind, size):
    path = FONT_XBOLD if kind == "x" else FONT_BOLD
    try:
        return ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)
    except Exception:
        return ImageFont.truetype(path, size)


def wrap(text, f, max_w):
    if "\n" in text:  # ngắt dòng thủ công (theo câu)
        return [l.strip() for l in text.split("\n")]
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if f.getlength(t) <= max_w or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    if len(lines) >= 2:  # cân 2 dòng cuối cho đẹp
        a, b = lines[-2].split(), lines[-1].split()
        while len(a) > 1 and f.getlength(" ".join(a[:-1])) > f.getlength(" ".join([a[-1]] + b)):
            b.insert(0, a.pop())
        lines[-2], lines[-1] = " ".join(a), " ".join(b)
    return lines


def render_box(rows, path, max_w, pad=(30, 18), gap=8, radius=18):
    """rows: [(text, font_obj, color)] -> PNG hộp bo góc đen 65%, chữ trắng viền đen nhẹ."""
    shp = 12
    metrics = [(f.getmetrics(), f.getlength(t)) for t, f, _ in rows]
    bw = int(max(m[1] for m in metrics)) + 2 * pad[0]
    bh = sum(a + d for (a, d), _ in metrics) + gap * (len(rows) - 1) + 2 * pad[1]
    img = Image.new("RGBA", (bw + 2 * shp, bh + 2 * shp), (0, 0, 0, 0))
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([shp, shp + 4, shp + bw, shp + bh + 4], radius, fill=(0, 0, 0, 80))
    img = Image.alpha_composite(img, sh.filter(ImageFilter.GaussianBlur(6)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([shp, shp, shp + bw, shp + bh], radius, fill=BOX)
    y = shp + pad[1]
    for (t, f, col), ((a, de), tw) in zip(rows, metrics):
        d.text((shp + (bw - tw) / 2, y), t, font=f, fill=col, stroke_width=max(1, f.size // 30),
               stroke_fill=(0, 0, 0, 200))
        y += a + de + gap
    img.save(path)
    return img.size, shp


def fit_rows(spec, base, max_w):
    size = base
    while True:
        rows = [(t, font(k, int(size * sc)), col) for t, k, sc, col in spec]
        if max(f.getlength(t) for t, f, _ in rows) + 60 <= max_w or size <= 30:
            return rows
        size -= 2


def make_arrow_frames(folder, n):
    """Mũi tên vàng viền trắng chỉ xuống: nhún trục Y + nhấp nháy (chu kỳ 0.5s)."""
    os.makedirs(folder, exist_ok=True)
    aw, ah = 96, 100
    for i in range(n):
        ph = (i % 15) / 15 * 2 * np.pi
        dy = int(round(6 * np.sin(ph)))
        alpha = 0.72 + 0.28 * (0.5 + 0.5 * np.cos(ph))
        enter = min(1.0, i / 6)
        im = Image.new("RGBA", (aw + 20, ah + 30), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        ox, oy = 10, 8 + dy
        pts = [(ox + 30, oy), (ox + 66, oy), (ox + 66, oy + 50), (ox + 92, oy + 50),
               (ox + 48, oy + 96), (ox + 4, oy + 50), (ox + 30, oy + 50)]
        shadow = Image.new("RGBA", im.size, (0, 0, 0, 0))
        ImageDraw.Draw(shadow).polygon([(x, y + 4) for x, y in pts], fill=(0, 0, 0, 120))
        im = Image.alpha_composite(im, shadow.filter(ImageFilter.GaussianBlur(4)))
        d = ImageDraw.Draw(im)
        d.polygon(pts, fill=(255, 212, 59, 255), outline=(255, 255, 255, 255), width=5)
        a = im.getchannel("A").point(lambda v: int(v * alpha * enter))
        im.putalpha(a)
        im.save(os.path.join(folder, f"a{i:03d}.png"))
    return aw + 20, ah + 30


def load_wav(path):
    sr, x = wavfile.read(path)
    x = x.astype(np.float32)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    return x


def lufs(path):
    out = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af",
                          "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    return json.loads(out[out.rfind("{"):out.rfind("}") + 1])


def build_audio(inp, bgm, tmp):
    # 1) Thoại: high-pass 80Hz + nén nhẹ (ratio 2.5) để rõ, đều
    voice = os.path.join(tmp, "voice.wav")
    run(["ffmpeg", "-v", "error", "-y", "-i", inp, "-t", str(DUR), "-vn", "-af",
         "highpass=f=80,acompressor=threshold=-22dB:ratio=2.5:attack=8:release=180:makeup=2,"
         f"aresample={SR},apad=whole_dur={DUR},atrim=0:{DUR}",
         "-ac", "2", "-c:a", "pcm_f32le", voice])
    mix_path = voice
    if bgm:
        v = load_wav(voice)
        n = len(v)
        bpath = os.path.join(tmp, "bgm.wav")
        run(["ffmpeg", "-v", "error", "-y", "-stream_loop", "-1", "-i", bgm, "-t", str(DUR), "-ac", "2",
             "-ar", str(SR), "-c:a", "pcm_f32le", bpath])
        b = load_wav(bpath)
        b = b[:n] if len(b) >= n else np.pad(b, ((0, n - len(b)), (0, 0)))
        vi, bi = float(lufs(voice)["input_i"]), float(lufs(bpath)["input_i"])
        t = np.arange(n) / SR
        # mức nhạc so với thoại: -24 dB (6–25s) -> -20 dB (25–30s), fade-in 0.6s từ 6s, fade-out 0.5s cuối
        lvl = np.where(t < BGM_END_FROM, BGM_DB_MAIN, BGM_DB_END)
        lvl = np.where((t > BGM_END_FROM - 0.5) & (t < BGM_END_FROM),
                       BGM_DB_MAIN + (BGM_DB_END - BGM_DB_MAIN) * (t - BGM_END_FROM + 0.5) / 0.5, lvl)
        g = 10 ** ((vi - bi + lvl) / 20) * np.clip((t - BGM_IN) / 0.6, 0, 1) * np.clip((DUR - t) / 0.5, 0, 1)
        # ducking -4 dB khi có tiếng nói (attack 30ms, release 300ms)
        m = np.abs(v.mean(1))
        win = int(0.03 * SR)
        lv = 20 * np.log10(np.sqrt(np.convolve(m ** 2, np.ones(win) / win, "same")) + 1e-9)
        act = np.clip((lv + 42) / 10, 0, 1)[::48]
        e, env = 0.0, np.zeros(len(act))
        ca, cr = np.exp(-48 / (0.03 * SR)), np.exp(-48 / (0.3 * SR))
        for i, x in enumerate(act):
            c = ca if x > e else cr
            e = c * e + (1 - c) * x
            env[i] = e
        env = np.interp(np.arange(n), np.arange(len(env)) * 48, env)
        g = g * 10 ** (DUCK_DB * env / 20)
        mix = v + b * g[:, None].astype(np.float32)
        mix_path = os.path.join(tmp, "mix.wav")
        wavfile.write(mix_path, SR, mix.astype(np.float32))
    # 2) Chuẩn loudness -14 LUFS (loudnorm 2 pass, tuyến tính)
    j = lufs(mix_path)
    out = os.path.join(tmp, "audio_final.wav")
    run(["ffmpeg", "-v", "error", "-y", "-i", mix_path, "-af",
         f"loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11:linear=true:measured_I={j['input_i']}:"
         f"measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
         f"measured_thresh={j['input_thresh']}:offset={j['target_offset']},"
         f"aresample={SR},apad=whole_dur={DUR},atrim=0:{DUR}",
         "-c:a", "pcm_s16le", out])
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("-i", "--input", default=INPUT)
    ap.add_argument("-o", "--output", default=OUTPUT)
    ap.add_argument("--bgm", default=BGM)
    ap.add_argument("--title-y", type=int, default=TITLE_Y_DEFAULT, help="mép trên khối tiêu đề (brief: 340)")
    ap.add_argument("--subs", choices=["sync", "brief"], default="sync")
    a = ap.parse_args()
    for p in (a.input, FONT_XBOLD, FONT_BOLD):
        if not os.path.isfile(p):
            sys.exit(f"Không tìm thấy: {p}")
    if a.title_y < SAFE_TOP:
        sys.exit(f"--title-y phải >= {SAFE_TOP} (safe zone)")
    bgm = a.bgm if a.bgm and os.path.isfile(a.bgm) else None
    tmp = tempfile.mkdtemp(prefix="tiktok_")

    # ---------- overlays chữ ----------
    ovs = []  # (png, x, y, t0, t1, fade)
    max_w = SAFE_RIGHT - SAFE_LEFT
    for i, (t0, t1, spec) in enumerate(TITLES):
        rows = fit_rows(spec, TITLE_SIZE, max_w)
        p = os.path.join(tmp, f"title{i}.png")
        (w, h), shp = render_box(rows, p, max_w)
        ovs.append((p, SAFE_CX - w // 2, a.title_y - shp, t0, t1, TEXT_FADE))
    subs = SUBS_SYNC if a.subs == "sync" else SUBS_BRIEF
    for i, (t0, t1, text) in enumerate(subs):
        size = SUB_SIZE
        while True:  # tự co cỡ chữ để mọi dòng nằm trong safe zone
            fsub = font("b", size)
            lines = wrap(text, fsub, SUB_MAX_W - 60)
            if max(fsub.getlength(l) for l in lines) + 52 <= max_w or size <= 30:
                break
            size -= 2
        p = os.path.join(tmp, f"sub{i}.png")
        (w, h), shp = render_box([(l, fsub, WHITE) for l in lines], p, max_w, pad=(26, 14), gap=4, radius=14)
        ovs.append((p, SAFE_CX - w // 2, SUB_BOTTOM - h + shp, t0, t1, 0.08))
    # kiểm tra safe zone cho mọi khối chữ
    for p, x, y, *_ in ovs:
        iw, ih = Image.open(p).size
        bx0, by0, bx1, by1 = x + 12, y + 12, x + iw - 12, y + ih - 12  # bỏ phần bóng
        assert bx0 >= 0 and by0 >= SAFE_TOP and bx1 <= SAFE_RIGHT and by1 <= SAFE_BOTTOM, \
            f"{os.path.basename(p)} ra ngoài safe zone: {(bx0, by0, bx1, by1)}"

    a_t0, a_t1, a_cx, a_cy = ARROW
    nfr = int(round((a_t1 - a_t0) * FPS))
    arrow_dir = os.path.join(tmp, "arrow")
    aw, ah = make_arrow_frames(arrow_dir, nfr)

    print("Âm thanh… (nhạc nền: %s)" % (os.path.basename(bgm) if bgm else "không có – giữ âm gốc"))
    audio = build_audio(a.input, bgm, tmp)

    # ---------- filter graph ----------
    inputs = ["-i", a.input, "-i", audio]
    idx = 2
    f = []
    z0, z1, zmax = ZOOM
    p = f"clip((t-{z0})/{z1 - z0},0,1)"
    z = f"(1+{zmax - 1}*pow(sin(PI*{p}),2))"   # 1.0 -> 1.06 -> 1.0, mượt
    f.append(f"[0:v]fps={FPS},scale={W}:{H}:flags=lanczos,setsar=1,"
             f"scale=w='trunc({W}*{z}/2)*2':h='trunc({H}*{z}/2)*2':eval=frame:flags=bicubic,"
             f"crop={W}:{H}:(iw-{W})/2:(ih-{H})/2,format=yuv420p[base]")
    last = "base"
    # white flash
    fl0, flp, fl1, fla = FLASH
    inputs += ["-f", "lavfi", "-i", f"color=c=white:s={W}x{H}:r={FPS}:d={fl1 - fl0 + 0.1:.3f}"]
    f.append(f"[{idx}:v]format=rgba,colorchannelmixer=aa={fla},"
             f"fade=t=in:st=0:d={flp - fl0:.3f}:alpha=1,fade=t=out:st={flp - fl0:.3f}:d={fl1 - flp:.3f}:alpha=1,"
             f"setpts=PTS-STARTPTS+{fl0}/TB[flash]")
    f.append(f"[{last}][flash]overlay=0:0:enable='between(t,{fl0},{fl1})':eof_action=pass[vf]")
    last, idx = "vf", idx + 1
    # chữ
    for k, (png, x, y, t0, t1, fd) in enumerate(ovs):
        inputs += ["-loop", "1", "-framerate", str(FPS), "-t", f"{t1 - t0 + 0.1:.3f}", "-i", png]
        f.append(f"[{idx}:v]format=rgba,setpts=PTS-STARTPTS+{t0}/TB,"
                 f"fade=t=in:st={t0}:d={fd}:alpha=1,fade=t=out:st={t1 - fd:.3f}:d={fd}:alpha=1[t{k}]")
        f.append(f"[{last}][t{k}]overlay={x}:{y}:enable='between(t,{t0},{t1 - 0.001})':eof_action=pass[o{k}]")
        last, idx = f"o{k}", idx + 1
    # mũi tên
    inputs += ["-framerate", str(FPS), "-i", os.path.join(arrow_dir, "a%03d.png")]
    f.append(f"[{idx}:v]format=rgba,setpts=PTS-STARTPTS+{a_t0}/TB[arr]")
    ax, ay = a_cx - aw // 2, SAFE_BOTTOM - ah + 8
    f.append(f"[{last}][arr]overlay={ax}:{ay}:enable='between(t,{a_t0},{a_t1})':eof_action=pass,"
             f"format=yuv420p,trim=0:{DUR},setpts=PTS-STARTPTS[vout]")

    cmd = (["ffmpeg", "-hide_banner", "-loglevel", "error", "-y"] + inputs +
           ["-filter_complex", ";".join(f), "-map", "[vout]", "-map", "1:a",
            "-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-crf", "18", "-r", str(FPS),
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
            "-t", str(DUR), "-movflags", "+faststart", a.output])
    print("Render video…")
    run(cmd)
    shutil.rmtree(tmp, ignore_errors=True)
    print("Xong:", a.output)


if __name__ == "__main__":
    main()
