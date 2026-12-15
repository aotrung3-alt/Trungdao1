#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Dựng video 20s 9:16 cho máy sưởi mini TULI TL-MSC01.

  Clip 1 (0–10s)  : Nỗi đau & giới thiệu máy
  Clip 2 (10–20s) : Host chốt đơn & CTA (có thoại tiếng Việt)
  Hard cut tại 10.0s · 1080x1920 · 30fps · Rec.709 · AAC 48kHz · -14 LUFS

Cách chạy nhanh:
    python build_tuli_video.py                 # render
    python build_tuli_video.py --make-sfx      # tạo SFX placeholder (nếu chưa có file thật) rồi render
    python build_tuli_video.py --check         # chỉ xuất ảnh kiểm tra khung CTA từ file đã render

Yêu cầu: Python 3.8+, Pillow (pip install pillow), FFmpeg >= 5.1 có trong PATH.
Chữ được vẽ bằng Pillow (không dùng drawtext của FFmpeg) nên không phụ thuộc
fontconfig/libfreetype và không lỗi dấu tiếng Việt trên Windows/macOS.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path

# Console Windows (cp1252/cp1258) dễ crash khi in tiếng Việt -> ép UTF-8.
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

HERE = Path(__file__).resolve().parent

# =============================================================================
# 1) CẤU HÌNH — SỬA Ở ĐÂY
# =============================================================================

CLIP_1 = HERE / "input" / "clip1.mp4"   # 0–10s  (Nỗi đau & Giới thiệu máy)
CLIP_2 = HERE / "input" / "clip2.mp4"   # 10–20s (Host chốt đơn & CTA)
OUTPUT = HERE / "tuli_tl_msc01_final.mp4"

W, H, FPS = 1080, 1920, 30
CLIP_LEN = 10.0                 # mỗi clip lấy đúng 10.0s -> tổng 20.0s
TOTAL = CLIP_LEN * 2

# Ma trận màu của clip nguồn. "auto" = đọc tag trong file (clip AI hiện tại
# gắn smpte170m/BT.601). Nếu màu bị lệch, đổi thành "bt601" hoặc "bt709".
SRC_COLOR_MATRIX = "auto"

# Chất lượng video
X264_CRF = 17
X264_PRESET = "slow"            # "medium" nếu muốn render nhanh hơn

# --- Font --------------------------------------------------------------------
# Thứ tự ưu tiên: font đi kèm trong thư mục fonts/ -> font hệ thống có dấu Việt.
FONT_CANDIDATES = [
    HERE / "fonts" / "BeVietnamPro-ExtraBold.ttf",
    HERE / "fonts" / "BeVietnamPro-Bold.ttf",
    HERE / "fonts" / "Montserrat-Bold.ttf",
    HERE / "fonts" / "Inter-Bold.ttf",
    # Windows
    Path("C:/Windows/Fonts/segoeuib.ttf"),
    Path("C:/Windows/Fonts/arialbd.ttf"),
    # macOS
    Path("/Library/Fonts/Arial Unicode.ttf"),
    Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
    # Linux
    Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
]

# --- Kiểu chữ chung ----------------------------------------------------------
TEXT_COLOR = (255, 255, 255, 255)
ACCENT_COLOR = (255, 179, 71, 255)     # cam ấm, dùng cho dòng nhấn
STROKE_COLOR = (0, 0, 0, 255)
STROKE_WIDTH = 3                        # viền đen mỏng
BOX_COLOR = (0, 0, 0)
BOX_OPACITY = 0.55                      # nền hộp bán trong suốt (0 = tắt hộp)
BOX_RADIUS = 26
PAD_X, PAD_Y = 34, 22
LINE_SPACING = 1.22

# --- Text overlay ------------------------------------------------------------
# anchor: điểm (x, y) bám vào góc/cạnh nào của hộp chữ:
#   "top-center" | "top-left" | "bottom-left" | "bottom-center" | "center"
# Toạ độ tính trên khung 1080x1920. Xuống dòng bằng "\n".
# accent_lines: chỉ số dòng (0,1,2…) tô màu ACCENT_COLOR.
# pop: trượt nhẹ lên + fade khi xuất hiện (dùng cho CTA).
# pad_x (tuỳ chọn): lề trái/phải trong hộp, mặc định PAD_X.
# max_width: bề rộng tối đa của HỘP; chữ dài hơn sẽ tự xuống dòng.
TEXTS = [
    dict(id="hook", start=0.0, end=4.0,
         text="Lạnh cóng tay\nkhông gõ nổi phím?",
         font_size=70, anchor="top-center", x=W // 2, y=130, max_width=960,
         accent_lines=[], fade_in=0.15, fade_out=0.0, pop=False),

    dict(id="product", start=4.0, end=10.0,
         text="Máy sưởi mini\nTULI TL-MSC01",
         font_size=64, anchor="top-center", x=W // 2, y=130, max_width=960,
         accent_lines=[1], fade_in=0.2, fade_out=0.0, pop=False),

    dict(id="features", start=13.0, end=15.5,
         text="Sưởi ấm nhanh • Gió mát\nTự ngắt quá nhiệt",
         font_size=46, anchor="top-center", x=W // 2, y=120, max_width=960,
         accent_lines=[], fade_in=0.2, fade_out=0.15, pop=False),

    # BẮT BUỘC góc trái dưới, bên trái thân máy sưởi (máy bắt đầu từ x≈560).
    # >>> Thay nội dung theo bảng kịch bản của bạn <<<
    dict(id="cta", start=15.5, end=20.0,
         text="Bảo hành 12 tháng\n1 đổi 1 trong 7 ngày\nBấm giỏ hàng đặt ngay!",
         font_size=38, anchor="bottom-left", x=36, y=1500, max_width=520, pad_x=26,
         accent_lines=[2], fade_in=0.25, fade_out=0.0, pop=True),
]

# --- Vùng CẤM chữ (mặt host, thân máy) — dùng để tự kiểm tra va chạm -----------
# (x1, y1, x2, y2) trên khung 1080x1920, đo từ 2 clip hiện tại.
# Nếu đổi clip, đo lại bằng: python build_tuli_video.py --check
FORBIDDEN_ZONES = [
    dict(name="Mặt host (clip 1)",      start=2.0,  end=4.0,  rect=(400, 360, 940, 840)),
    dict(name="Máy sưởi (clip 1)",      start=4.0,  end=10.0, rect=(40, 350, 1080, 1560)),
    dict(name="Mặt host (clip 2)",      start=13.0, end=20.0, rect=(330, 300, 880, 720)),
    dict(name="Máy sưởi (clip 2)",      start=13.0, end=20.0, rect=(560, 940, 1040, 1560)),
]
# Vùng UI TikTok/Reels (chỉ cảnh báo, không chặn)
PLATFORM_UI_ZONES = [
    dict(name="UI trên (tab For You)",   rect=(0, 0, W, 110)),
    dict(name="UI dưới (caption/nhạc)",  rect=(0, 1560, W, H)),
    dict(name="Cột nút bên phải",         rect=(950, 700, W, 1560)),
]

# --- Âm thanh ------------------------------------------------------------------
CLIP1_AUDIO_GAIN_DB = 0.0      # âm thanh gốc clip 1 (nền phòng). -99 = tắt
CLIP2_VOICE_GAIN_DB = 0.0      # giọng host clip 2 trước khi xử lý

# Xử lý giọng clip 2: lọc tần thấp + khử ồn nhẹ + nén nhẹ
VOICE_HIGHPASS_HZ = 80
VOICE_DENOISE = "afftdn=nr=8:nf=-42"           # nr càng cao khử càng mạnh (dễ méo)
VOICE_COMPRESSOR = "acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=2"

# SFX: file thiếu sẽ được bỏ qua (có cảnh báo). --make-sfx tạo file placeholder.
#   start: giây trên timeline, dur: cắt dài tối đa (None = cả file)
SFX = [
    dict(name="typing",  file=HERE / "sfx" / "typing_backspace.wav", start=0.0,  dur=4.0,  gain_db=-6,  fade_out=0.3),
    dict(name="whoosh",  file=HERE / "sfx" / "whoosh.wav",           start=3.85, dur=None, gain_db=-8,  fade_out=0.1),
    dict(name="wind",    file=HERE / "sfx" / "wind_soft.wav",        start=6.0,  dur=4.0,  gain_db=-14, fade_out=0.6),
    dict(name="ding",    file=HERE / "sfx" / "pop_ding.wav",         start=15.5, dur=None, gain_db=-10, fade_out=0.1),
]

# Nhạc nền tuỳ chọn (None = không dùng). Ví dụ: HERE / "music" / "nhac_nen.mp3"
BGM_FILE = None
BGM_GAIN_DB = -14.0           # mức nhạc 0–10s (so với mức gốc của file nhạc)
BGM_DUCK_DB = -23.0           # mức nhạc khi host nói 10–20s (yêu cầu -22..-25 dB)
DUCK_MODE = "envelope"        # "envelope": hạ cố định 9.8→10.2s | "sidechain": tự nén theo giọng
BGM_FADE_OUT = 1.0

# Loudness đầu ra
TARGET_LUFS = -14.0
TARGET_TP = -1.0
LIMIT_DBFS = -2.0        # trần limiter (oversampling 4x) -> true peak sau AAC ≈ -1.5 dBTP
AUDIO_BITRATE = "256k"

# =============================================================================
# 2) CODE — thường không cần sửa
# =============================================================================


def log(msg):
    print(msg, flush=True)


def die(msg):
    print(f"\n[LỖI] {msg}", file=sys.stderr)
    sys.exit(1)


def which_ffmpeg():
    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            die(f"Không tìm thấy '{tool}' trong PATH. Cài FFmpeg rồi mở lại terminal.")


def run(cmd, capture=False):
    """Chạy lệnh dạng list (không qua shell) -> an toàn với đường dẫn có dấu/khoảng trắng."""
    pretty = " ".join(f'"{c}"' if " " in str(c) else str(c) for c in cmd)
    log(f"\n$ {pretty[:600]}{' …' if len(pretty) > 600 else ''}")
    res = subprocess.run([str(c) for c in cmd], capture_output=capture, text=True,
                         encoding="utf-8", errors="replace")
    if res.returncode != 0:
        if capture:
            sys.stderr.write(res.stderr[-4000:])
        die("FFmpeg báo lỗi (xem log phía trên).")
    return res


def find_font():
    for p in FONT_CANDIDATES:
        if Path(p).is_file():
            return Path(p)
    die("Không tìm thấy font hỗ trợ tiếng Việt. Tải Be Vietnam Pro (Google Fonts) "
        "và đặt file BeVietnamPro-Bold.ttf vào thư mục fonts/ cạnh script.")


def nfc(s):
    # Gõ tiếng Việt trên Windows/Unikey đôi khi ra dấu tổ hợp rời (NFD) -> dấu bị lệch.
    return unicodedata.normalize("NFC", s)


def db2lin(db):
    return 10 ** (db / 20.0)


def probe_duration(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=nw=1:nk=1", str(path)],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def has_audio(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a",
                        "-show_entries", "stream=index", "-of", "csv=p=0", str(path)],
                       capture_output=True, text=True)
    return bool(r.stdout.strip())


# ---------------------------------------------------------------- Text cards

def wrap_lines(text, font, max_w, draw):
    out = []
    for para in text.split("\n"):
        words, cur = para.split(" "), ""
        for w_ in words:
            trial = (cur + " " + w_).strip()
            if draw.textlength(trial, font=font) <= max_w or not cur:
                cur = trial
            else:
                out.append(cur)
                cur = w_
        out.append(cur)
    return out


def render_card(item, font_path, out_png):
    """Vẽ hộp chữ thành PNG trong suốt. Trả về (x0, y0, w, h) trên khung video."""
    from PIL import Image, ImageDraw, ImageFont

    size = item["font_size"]
    pad_x = item.get("pad_x", PAD_X)
    font = ImageFont.truetype(str(font_path), size)
    probe = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    lines = wrap_lines(nfc(item["text"]), font, item["max_width"] - 2 * pad_x - 2 * STROKE_WIDTH, probe)

    ascent, descent = font.getmetrics()
    line_h = int(round(size * LINE_SPACING))
    text_w = max(int(probe.textlength(l, font=font)) for l in lines) + 2 * STROKE_WIDTH
    box_w = text_w + 2 * pad_x
    box_h = (len(lines) - 1) * line_h + ascent + descent + 2 * PAD_Y

    img = Image.new("RGBA", (box_w, box_h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if BOX_OPACITY > 0:
        d.rounded_rectangle([0, 0, box_w - 1, box_h - 1], radius=BOX_RADIUS,
                            fill=BOX_COLOR + (int(255 * BOX_OPACITY),))

    left_align = item["anchor"].endswith("left")
    for i, line in enumerate(lines):
        lw = d.textlength(line, font=font)
        lx = pad_x + STROKE_WIDTH if left_align else (box_w - lw) / 2
        ly = PAD_Y + ascent + i * line_h
        color = ACCENT_COLOR if i in item.get("accent_lines", []) else TEXT_COLOR
        d.text((lx, ly), line, font=font, fill=color, anchor="ls",
               stroke_width=STROKE_WIDTH, stroke_fill=STROKE_COLOR)
    img.save(out_png)

    a, x, y = item["anchor"], item["x"], item["y"]
    if a == "top-center":
        x0, y0 = x - box_w // 2, y
    elif a == "top-left":
        x0, y0 = x, y
    elif a == "bottom-left":
        x0, y0 = x, y - box_h
    elif a == "bottom-center":
        x0, y0 = x - box_w // 2, y - box_h
    elif a == "center":
        x0, y0 = x - box_w // 2, y - box_h // 2
    else:
        die(f"anchor không hợp lệ: {a}")
    return int(x0), int(y0), box_w, box_h


def rects_overlap(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def check_layout(cards):
    """Kiểm tra hình học: chữ không đè vùng cấm, không tràn khung, cảnh báo UI."""
    ok = True
    log("\n=== KIỂM TRA BỐ CỤC CHỮ ===")
    for c in cards:
        x0, y0, w, h = c["geom"]
        r = (x0, y0, x0 + w, y0 + h)
        log(f"- [{c['id']:8}] {c['start']:>5.1f}–{c['end']:<5.1f}s  hộp x={r[0]}..{r[2]}  y={r[1]}..{r[3]}")
        if r[0] < 0 or r[1] < 0 or r[2] > W or r[3] > H:
            log("    ✗ Tràn ra ngoài khung hình!")
            ok = False
        for z in FORBIDDEN_ZONES:
            if c["start"] < z["end"] and z["start"] < c["end"] and rects_overlap(r, z["rect"]):
                log(f"    ✗ ĐÈ lên vùng cấm: {z['name']} {z['rect']}")
                ok = False
        for z in PLATFORM_UI_ZONES:
            if rects_overlap(r, z["rect"]):
                log(f"    ! Cảnh báo: chạm {z['name']} {z['rect']}")
    log("=> Bố cục OK" if ok else "=> Có chữ đè vùng cấm — chỉnh x/y/font_size trong TEXTS.")
    return ok


# ---------------------------------------------------------------- SFX placeholder

def make_placeholder_sfx():
    """Tạo SFX tổng hợp đơn giản bằng FFmpeg — chỉ để dựng thử, nên thay bằng SFX thật."""
    sfx_dir = HERE / "sfx"
    sfx_dir.mkdir(exist_ok=True)
    recipes = {
        "typing_backspace.wav": (
            "aevalsrc='0.8*(2*random(0)-1)*exp(-140*mod(t,0.11))"
            "+if(gt(t,2.6),0.9*(2*random(1)-1)*exp(-160*mod(t,0.07)),0)':s=48000:d=4",
            "highpass=f=1200,lowpass=f=7000,aformat=channel_layouts=stereo"),
        "whoosh.wav": (
            "anoisesrc=c=pink:r=48000:d=0.7:a=0.9",
            "bandpass=f=900:w=1.2:t=o,volume='pow(sin(PI*t/0.7),2)':eval=frame,"
            "aformat=channel_layouts=stereo"),
        "wind_soft.wav": (
            "anoisesrc=c=brown:r=48000:d=4.5:a=0.8",
            "lowpass=f=700,highpass=f=80,tremolo=f=0.4:d=0.35,afade=t=in:d=1,"
            "afade=t=out:st=3.5:d=1,aformat=channel_layouts=stereo"),
        "pop_ding.wav": (
            "aevalsrc='0.5*sin(2*PI*1568*t)*exp(-7*t)+0.25*sin(2*PI*2349*t)*exp(-9*t)"
            "+0.4*sin(2*PI*420*t)*exp(-60*t)':s=48000:d=0.9",
            "aformat=channel_layouts=stereo"),
    }
    for name, (src, af) in recipes.items():
        dst = sfx_dir / name
        if dst.exists():
            log(f"  (giữ nguyên SFX có sẵn: {dst.name})")
            continue
        run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", src,
             "-af", af, "-c:a", "pcm_s16le", dst])
        log(f"  + tạo placeholder: {dst}")


# ---------------------------------------------------------------- Build graph

def build_filtergraph(cards, sfx_inputs, bgm_idx, first_card_idx):
    f = []

    # ---- Video: chuẩn hoá từng clip -> 1080x1920, 30fps, BT.709 TV range
    for i in (0, 1):
        f.append(
            f"[{i}:v]trim=0:{CLIP_LEN},setpts=PTS-STARTPTS,"
            f"scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos:"
            f"in_color_matrix={SRC_COLOR_MATRIX}:out_color_matrix=bt709:"
            f"in_range=auto:out_range=tv,"
            f"crop={W}:{H},setsar=1,fps={FPS},trim=duration={CLIP_LEN},"
            f"setpts=PTS-STARTPTS,format=yuv420p[v{i}]")
    # Hard cut tại 10.0s
    f.append("[v0][v1]concat=n=2:v=1:a=0[vbase]")

    # ---- Text overlay
    last = "vbase"
    for k, c in enumerate(cards):
        idx = first_card_idx + k
        dur = c["end"] - c["start"]
        chain = f"[{idx}:v]format=rgba"
        if c["fade_in"] > 0:
            chain += f",fade=t=in:st=0:d={c['fade_in']}:alpha=1"
        if c["fade_out"] > 0:
            chain += f",fade=t=out:st={dur - c['fade_out']:.3f}:d={c['fade_out']}:alpha=1"
        chain += f",setpts=PTS-STARTPTS+{c['start']}/TB[t{k}]"
        f.append(chain)
        x0, y0, _, _ = c["geom"]
        if c.get("pop"):
            y_expr = f"'{y0}+24*max(0,1-(t-{c['start']})/0.25)'"
        else:
            y_expr = str(y0)
        out = f"vt{k}"
        f.append(f"[{last}][t{k}]overlay=x={x0}:y={y_expr}:eval=frame:eof_action=pass:"
                 f"enable='between(t,{c['start']},{c['end']})'[{out}]")
        last = out
    f.append(f"[{last}]format=yuv420p,setparams=colorspace=bt709:color_primaries=bt709:"
             f"color_trc=bt709:range=tv[vout]")

    # ---- Audio
    A = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo"
    mix = []
    if CLIP1_AUDIO_GAIN_DB > -90 and has_audio(CLIP_1):
        f.append(f"[0:a]atrim=0:{CLIP_LEN},asetpts=PTS-STARTPTS,{A},"
                 f"volume={CLIP1_AUDIO_GAIN_DB}dB,apad=whole_dur={CLIP_LEN}[a_c1]")
        mix.append("a_c1")
    if has_audio(CLIP_2):
        voice_outs = "[a_voice]" + ("[a_key]" if (bgm_idx is not None and DUCK_MODE == "sidechain") else "")
        n_split = 2 if "[a_key]" in voice_outs else 1
        f.append(f"[1:a]atrim=0:{CLIP_LEN},asetpts=PTS-STARTPTS,{A},"
                 f"volume={CLIP2_VOICE_GAIN_DB}dB,highpass=f={VOICE_HIGHPASS_HZ},"
                 f"{VOICE_DENOISE},{VOICE_COMPRESSOR},"
                 f"adelay={int(CLIP_LEN * 1000)}:all=1,apad=whole_dur={TOTAL}"
                 + (f",asplit={n_split}{voice_outs}" if n_split > 1 else "[a_voice]"))
        mix.append("a_voice")
    else:
        log("! Clip 2 không có audio — bỏ qua xử lý giọng.")

    for j, (idx, s) in enumerate(sfx_inputs):
        chain = f"[{idx}:a]{A}"
        if s.get("dur"):
            chain += f",atrim=0:{s['dur']},asetpts=PTS-STARTPTS"
            if s.get("fade_out"):
                chain += f",afade=t=out:st={max(0, s['dur'] - s['fade_out']):.3f}:d={s['fade_out']}"
        chain += f",volume={s['gain_db']}dB,adelay={int(s['start'] * 1000)}:all=1[a_sfx{j}]"
        f.append(chain)
        mix.append(f"a_sfx{j}")

    if bgm_idx is not None:
        g1, g2 = db2lin(BGM_GAIN_DB), db2lin(BGM_DUCK_DB)
        bgm = f"[{bgm_idx}:a]{A},atrim=0:{TOTAL},asetpts=PTS-STARTPTS"
        if DUCK_MODE == "sidechain" and "a_voice" in mix:
            # Nhạc ở mức BGM_GAIN_DB, bị nén thêm khi có giọng (≈ tới BGM_DUCK_DB)
            ratio = 20
            bgm += f",volume={BGM_GAIN_DB}dB[a_bgm_pre]"
            f.append(bgm)
            f.append(f"[a_bgm_pre][a_key]sidechaincompress=threshold=0.015:ratio={ratio}:"
                     f"attack=15:release=350:makeup=1,"
                     f"afade=t=out:st={TOTAL - BGM_FADE_OUT}:d={BGM_FADE_OUT}[a_bgm]")
        else:
            a_, b_ = CLIP_LEN - 0.2, CLIP_LEN + 0.2
            expr = (f"if(lt(t,{a_}),{g1:.6f},if(lt(t,{b_}),"
                    f"{g1:.6f}+({g2:.6f}-{g1:.6f})*(t-{a_})/{b_ - a_:.3f},{g2:.6f}))")
            bgm += (f",volume='{expr}':eval=frame,"
                    f"afade=t=out:st={TOTAL - BGM_FADE_OUT}:d={BGM_FADE_OUT}[a_bgm]")
            f.append(bgm)
        mix.append("a_bgm")

    if not mix:
        f.append(f"anullsrc=r=48000:cl=stereo,atrim=0:{TOTAL}[aout]")
    else:
        ins = "".join(f"[{m}]" for m in mix)
        f.append(f"{ins}amix=inputs={len(mix)}:duration=longest:normalize=0,"
                 f"apad=whole_dur={TOTAL},atrim=0:{TOTAL},asetpts=PTS-STARTPTS[aout]")
    return ";\n".join(f)


def render(args):
    which_ffmpeg()
    for p in (CLIP_1, CLIP_2):
        if not Path(p).is_file():
            die(f"Không thấy clip: {p}")
        d = probe_duration(p)
        if d < CLIP_LEN - 0.05:
            log(f"! Cảnh báo: {Path(p).name} chỉ dài {d:.2f}s (< {CLIP_LEN}s) — cuối sẽ bị hụt.")

    font = find_font()
    log(f"Font: {font}")

    work = Path(tempfile.mkdtemp(prefix="tuli_build_"))
    cards = []
    for t in TEXTS:
        png = work / f"text_{t['id']}.png"
        geom = render_card(t, font, png)
        cards.append({**t, "png": png, "geom": geom})

    layout_ok = check_layout(cards)
    if not layout_ok and not args.force:
        die("Dừng render vì chữ đè vùng cấm. Sửa TEXTS hoặc chạy thêm --force.")

    # ---- Inputs: 0 clip1, 1 clip2, rồi PNG chữ, SFX, BGM
    inputs = ["-i", CLIP_1, "-i", CLIP_2]
    idx = 2
    first_card_idx = idx
    for c in cards:
        inputs += ["-loop", "1", "-framerate", str(FPS),
                   "-t", f"{c['end'] - c['start']:.3f}", "-i", c["png"]]
        idx += 1

    sfx_inputs = []
    for s in SFX:
        if Path(s["file"]).is_file():
            inputs += ["-i", s["file"]]
            sfx_inputs.append((idx, s))
            idx += 1
        else:
            log(f"! Thiếu SFX '{s['name']}' ({s['file']}) — bỏ qua. (Dùng --make-sfx để tạo placeholder)")

    bgm_idx = None
    if BGM_FILE:
        if Path(BGM_FILE).is_file():
            inputs += ["-stream_loop", "-1", "-i", BGM_FILE]
            bgm_idx = idx
            idx += 1
        else:
            log(f"! Không thấy nhạc nền {BGM_FILE} — bỏ qua.")

    graph = build_filtergraph(cards, sfx_inputs, bgm_idx, first_card_idx)
    (work / "filtergraph.txt").write_text(graph, encoding="utf-8")
    log(f"\nFiltergraph lưu tại: {work / 'filtergraph.txt'}")

    color = ["-colorspace", "bt709", "-color_primaries", "bt709",
             "-color_trc", "bt709", "-color_range", "tv"]

    # ---- PASS 1: dựng hình + mix (audio PCM, chưa chuẩn loudness)
    mezz = work / "mezz.mkv"
    run(["ffmpeg", "-hide_banner", "-loglevel", "warning", "-stats", "-y", *inputs,
         "-filter_complex", graph, "-map", "[vout]", "-map", "[aout]",
         "-t", f"{TOTAL}", "-r", str(FPS),
         "-c:v", "libx264", "-preset", X264_PRESET, "-crf", str(X264_CRF),
         "-profile:v", "high", "-pix_fmt", "yuv420p", "-g", str(FPS * 2), *color,
         "-c:a", "pcm_s24le", "-ar", "48000", mezz])

    # ---- PASS 2: đo loudness tích hợp (EBU R128)
    measured = measure_lufs(mezz)
    gain = TARGET_LUFS - measured
    log(f"Loudness trước chuẩn hoá: {measured:.1f} LUFS -> bù {gain:+.1f} dB")

    # ---- PASS 3: bù gain tuyến tính (giữ nguyên động học), limiter true-peak, AAC 48kHz
    # AAC có thể làm vọt đỉnh ở transient (tiếng gõ phím) -> đo lại sau khi encode,
    # nếu lệch thì chỉnh gain/trần limiter và encode lại (tối đa 4 lần), giữ bản tốt nhất.
    ceiling = LIMIT_DBFS
    best = None   # (điểm lệch, file, lufs, tp)
    for attempt in range(4):
        cand = work / f"final_try{attempt}.mp4"
        af = (f"volume={gain:.2f}dB,lowpass=f=16000,aresample=192000,"
              f"alimiter=limit={db2lin(ceiling):.4f}:attack=1:release=60:level=disabled,"
              f"aresample=48000")
        run(["ffmpeg", "-hide_banner", "-loglevel", "warning", "-y", "-i", mezz,
             "-map", "0:v", "-map", "0:a", "-c:v", "copy",
             "-af", af, "-c:a", "aac", "-b:a", AUDIO_BITRATE, "-ar", "48000", "-ac", "2",
             "-t", f"{TOTAL}", "-movflags", "+faststart", cand])
        lufs, tp = ebur128(cand)
        tp = tp if tp is not None else -99.0
        over = max(0.0, tp - TARGET_TP)
        score = abs(lufs - TARGET_LUFS) + 3 * over        # vượt trần bị phạt nặng
        log(f"  Lần {attempt + 1}: {lufs:.1f} LUFS · true peak {tp:.1f} dBTP")
        if best is None or score < best[0]:
            best = (score, cand, lufs, tp)
        if over <= 0.05 and abs(lufs - TARGET_LUFS) <= 0.35:
            break
        if over > 0.05:
            ceiling -= over + 0.3                          # chỉ hạ trần, không nâng lại
        gain += 1.2 * (TARGET_LUFS - lufs)                 # limiter "ăn" bớt gain -> bù dư một chút
    shutil.copyfile(best[1], OUTPUT)

    verify(OUTPUT)
    check_frames(OUTPUT, cards)
    if not args.keep_temp:
        shutil.rmtree(work, ignore_errors=True)
    log(f"\n✔ XONG: {OUTPUT}")


def ebur128(path):
    """Đo EBU R128: trả về (integrated LUFS, true peak dBTP)."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-map", "0:a",
                        "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    summ = r.stderr[r.stderr.rfind("Summary:"):]
    i = re.search(r"I:\s+(-?[\d.]+) LUFS", summ)
    p = re.search(r"Peak:\s+(-?[\d.]+) dBFS", summ)
    if not i:
        die("Không đo được loudness.")
    return float(i.group(1)), (float(p.group(1)) if p else None)


def measure_lufs(path):
    return ebur128(path)[0]


def verify(path):
    log("\n=== KIỂM TRA FILE ĐẦU RA ===")
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                        "stream=codec_name,width,height,r_frame_rate,sample_rate,color_space,"
                        "color_primaries,color_transfer:format=duration",
                        "-of", "compact", str(path)], capture_output=True, text=True)
    log(r.stdout.strip())
    lufs, tp = ebur128(path)
    log(f"Integrated loudness: {lufs:.1f} LUFS (mục tiêu {TARGET_LUFS}) · True peak: {tp} dBTP")


def check_frames(video, cards=None):
    """Xuất ảnh kiểm tra: khung 15.6s / 17.5s / 19.9s, vẽ vùng cấm (đỏ),
    vùng UI nền tảng (vàng) và hộp CTA (xanh)."""
    which_ffmpeg()
    if not Path(video).is_file():
        die(f"Chưa có file {video} — hãy render trước.")
    out_dir = HERE / "check"
    out_dir.mkdir(exist_ok=True)
    sheets = {"contact_sheet_cta.png": [15.6, 17.0, 18.5, 19.9],
              "contact_sheet_all.png": [1.0, 3.0, 5.0, 8.0, 14.0]}
    if cards is None:
        font = find_font()
        tmp = Path(tempfile.mkdtemp(prefix="tuli_chk_"))
        cards = [{**t, "geom": render_card(t, font, tmp / f"{t['id']}.png")} for t in TEXTS]

    for sheet_name, times in sheets.items():
        panels = []
        for t in times:
            boxes = []
            for z in FORBIDDEN_ZONES:
                if z["start"] <= t < z["end"]:
                    x1, y1, x2, y2 = z["rect"]
                    boxes.append(f"drawbox=x={x1}:y={y1}:w={x2 - x1}:h={y2 - y1}:color=red@0.9:t=6")
            for z in PLATFORM_UI_ZONES:
                x1, y1, x2, y2 = z["rect"]
                boxes.append(f"drawbox=x={x1}:y={y1}:w={x2 - x1}:h={y2 - y1}:color=yellow@0.25:t=fill")
            for c in cards:
                if c["start"] <= t < c["end"]:
                    x0, y0, w, h = c["geom"]
                    boxes.append(f"drawbox=x={x0}:y={y0}:w={w}:h={h}:color=lime@0.9:t=4")
            boxes.append(f"drawtext=text='{t:.1f}s':x=20:y=20:fontsize=48:fontcolor=white:box=1:boxcolor=black")
            png = out_dir / f"frame_{t:05.2f}s.png"
            vf = ",".join(boxes + ["scale=540:-2"])
            ffcmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", str(t),
                     "-i", str(video), "-frames:v", "1"]
            if subprocess.run(ffcmd + ["-vf", vf, str(png)]).returncode != 0:
                # FFmpeg không có drawtext (thiếu libfreetype) -> bỏ nhãn thời gian
                subprocess.run(ffcmd + ["-vf", ",".join(boxes[:-1] + ["scale=540:-2"]), str(png)],
                               check=True)
            # Ảnh sạch 1080x1920 (không vẽ khung) để soi bằng mắt
            subprocess.run(ffcmd + [str(out_dir / f"clean_{t:05.2f}s.png")], check=True)
            panels.append(png)

        sheet = out_dir / sheet_name
        ins = []
        for p in panels:
            ins += ["-i", str(p)]
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *ins,
                        "-filter_complex", f"hstack=inputs={len(panels)}", str(sheet)], check=True)
        log(f"\nẢnh kiểm tra: {sheet}  (các mốc {', '.join(f'{t}s' for t in times)})")
    log("  Đỏ = mặt host / thân máy (cấm chữ) · Vàng = UI TikTok/Reels · Xanh = hộp chữ")
    log(f"  Ảnh gốc từng khung: {out_dir}/clean_*.png")


def main():
    global CLIP_1, CLIP_2, OUTPUT, BGM_FILE
    ap = argparse.ArgumentParser(description="Dựng video TULI TL-MSC01 (9:16, 20s)")
    ap.add_argument("--clip1", help="Clip 1 (0–10s)")
    ap.add_argument("--clip2", help="Clip 2 (10–20s)")
    ap.add_argument("--out", help="File đầu ra")
    ap.add_argument("--bgm", help="Nhạc nền (tuỳ chọn)")
    ap.add_argument("--make-sfx", action="store_true", help="Tạo SFX placeholder cho file còn thiếu")
    ap.add_argument("--check", action="store_true", help="Chỉ xuất ảnh kiểm tra từ file đã render")
    ap.add_argument("--layout-only", action="store_true", help="Chỉ kiểm tra toạ độ chữ, không render")
    ap.add_argument("--force", action="store_true", help="Render dù chữ đè vùng cấm")
    ap.add_argument("--keep-temp", action="store_true", help="Giữ file tạm (PNG chữ, filtergraph)")
    args = ap.parse_args()

    if args.clip1: CLIP_1 = Path(args.clip1)
    if args.clip2: CLIP_2 = Path(args.clip2)
    if args.out:   OUTPUT = Path(args.out)
    if args.bgm:   BGM_FILE = Path(args.bgm)

    if args.check:
        check_frames(OUTPUT)
        return
    if args.layout_only:
        font = find_font()
        tmp = Path(tempfile.mkdtemp(prefix="tuli_layout_"))
        cards = [{**t, "geom": render_card(t, font, tmp / f"{t['id']}.png")} for t in TEXTS]
        sys.exit(0 if check_layout(cards) else 1)
    if args.make_sfx:
        which_ffmpeg()
        make_placeholder_sfx()
    render(args)


if __name__ == "__main__":
    main()
