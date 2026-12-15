#!/usr/bin/env python3
"""Dựng video TikTok 20s – máy sấy giày.

Input : clip1.mp4 (0–10s), clip2.mp4 (10–20s)  -> đặt bằng tham số dòng lệnh hoặc mặc định
Output: final_20s_tiktok.mp4  (1080x1920, H.264 High, AAC 48kHz stereo, đúng 20.00s)

Cách chạy:  python3 make_shoe_dryer_video.py [clip1.mp4] [clip2.mp4] [final_20s_tiktok.mp4]
Yêu cầu  :  ffmpeg, Python 3 + numpy, scipy, Pillow (libraqm), fonts/BeVietnamPro-*.ttf
"""
import os
import sys
import json
import subprocess
import numpy as np
from scipy import signal
from scipy.io import wavfile
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # thư mục chứa fonts/
CLIP1 = sys.argv[1] if len(sys.argv) > 1 else "clip1.mp4"
CLIP2 = sys.argv[2] if len(sys.argv) > 2 else "clip2.mp4"
OUT = sys.argv[3] if len(sys.argv) > 3 else "final_20s_tiktok.mp4"
W, H = 1080, 1920
FPS = 24            # giữ đúng fps gốc của clip AI -> không lặp/nội suy frame, khớp môi tuyệt đối
DUR = 20.0
NF = int(DUR * FPS)
SR = 48000
TMP = os.environ.get("SHOE_TMP", "_shoe_tmp")
os.makedirs(TMP, exist_ok=True)
FONT_BOLD = os.path.join(HERE, "fonts", "BeVietnamPro-Bold.ttf")
FONT_XBOLD = os.path.join(HERE, "fonts", "BeVietnamPro-ExtraBold.ttf")


def run(cmd):
    subprocess.run(cmd, check=True)


def db(x):
    return 10 ** (x / 20)


# ------------------------------------------------------------------ VIDEO
def build_base_video():
    """Cut thẳng tại 10.0s. Scale lên 1080x1920 (đúng 9:16, không crop, không flip)."""
    out = os.path.join(TMP, "base.mp4")
    fc = (f"[0:v]trim=0:10,setpts=PTS-STARTPTS,fps={FPS}[a];"
          f"[1:v]trim=0:10,setpts=PTS-STARTPTS,fps={FPS}[b];"
          f"[a][b]concat=n=2:v=1:a=0,scale={W}:{H}:flags=lanczos,setsar=1[v]")
    run(["ffmpeg", "-v", "error", "-y", "-i", CLIP1, "-i", CLIP2, "-filter_complex", fc,
         "-map", "[v]", "-frames:v", str(NF), "-c:v", "libx264", "-crf", "12",
         "-preset", "fast", "-pix_fmt", "yuv420p", out])
    return out


# ------------------------------------------------------------------ AUDIO
def load_audio(path, dur=10.0):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-t", str(dur), "-ac", "2",
                          "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
    n = int(dur * SR)
    return a[:n] if len(a) >= n else np.pad(a, ((0, n - len(a)), (0, 0)))


def loudnorm_file(src, dst, target_i, tp=-1.5):
    meas = subprocess.run(["ffmpeg", "-hide_banner", "-i", src, "-af",
                           f"loudnorm=I={target_i}:TP={tp}:LRA=11:print_format=json",
                           "-f", "null", "-"], capture_output=True, text=True).stderr
    j = json.loads(meas[meas.rfind("{"):meas.rfind("}") + 1])
    af = (f"loudnorm=I={target_i}:TP={tp}:LRA=11:linear=true:"
          f"measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
          f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:"
          f"offset={j['target_offset']}")
    run(["ffmpeg", "-v", "error", "-y", "-i", src, "-af", af, "-ar", str(SR),
         "-c:a", "pcm_f32le", dst])


def build_voice():
    # mỗi clip cắt đúng 10.000s audio (gốc dài 10.027s) -> thoại clip2 bắt đầu đúng 10.000s
    v = np.concatenate([load_audio(CLIP1), load_audio(CLIP2)])
    raw = os.path.join(TMP, "voice_raw.wav")
    wavfile.write(raw, SR, v)
    # high-pass nhẹ chống ù, chuẩn hóa thoại -14 LUFS. Chỉ là gain tuyến tính -> không lệch thời gian.
    hp = os.path.join(TMP, "voice_hp.wav")
    run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", "highpass=f=70", "-c:a", "pcm_f32le", hp])
    out = os.path.join(TMP, "voice_norm.wav")
    loudnorm_file(hp, out, -14)
    _, x = wavfile.read(out)
    n = int(DUR * SR)
    x = x.astype(np.float32)
    return x[:n] if len(x) >= n else np.pad(x, ((0, n - len(x)), (0, 0)))


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


def build_bgm():
    """Nhạc nền nhẹ, sáng sủa (tự tổng hợp – không bản quyền)."""
    rng = np.random.default_rng(3)
    n = int(DUR * SR)
    L = np.zeros(n, np.float32)
    R = np.zeros(n, np.float32)
    beat = 60 / 96
    bar = 4 * beat
    prog = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]]
    bass = [36, 33, 29, 31]
    t0, k = 0.0, 0
    while t0 < DUR:
        ch, bn = prog[k % 4], bass[k % 4]
        i0 = int(t0 * SR)
        ln = min(int((bar + 1.0) * SR), n - i0)
        tt = np.arange(ln) / SR
        env = np.minimum(tt / 0.4, 1) * np.exp(-np.maximum(tt - bar, 0) * 3)
        for m in ch:
            f = midi(m)
            wv = (np.sin(2 * np.pi * f * tt) + 0.2 * np.sin(4 * np.pi * f * tt)) * env * 0.035
            L[i0:i0 + ln] += wv
            R[i0:i0 + ln] += wv
        wb = np.sin(2 * np.pi * midi(bn) * tt) * np.exp(-tt * 1.2) * 0.12
        L[i0:i0 + ln] += wb
        R[i0:i0 + ln] += wb
        for s in range(8):  # pluck 1/8
            ts = t0 + s * beat / 2
            if ts >= DUR:
                break
            j0 = int(ts * SR)
            lnn = min(int(0.7 * SR), n - j0)
            tn = np.arange(lnn) / SR
            f = midi(ch[[0, 2, 1, 3, 2, 1, 3, 2][s]] + 12)
            wv = np.sin(2 * np.pi * f * tn) * np.exp(-tn * 7) * 0.05 * (0.7 + 0.3 * rng.random())
            p = 0.3 + 0.4 * (s % 2)
            L[j0:j0 + lnn] += wv * (1 - p)
            R[j0:j0 + lnn] += wv * p
        t0 += bar
        k += 1
    mix = np.stack([L, R], 1)
    b, a = signal.butter(2, 7000 / (SR / 2), "low")
    mix = signal.lfilter(b, a, mix, axis=0).astype(np.float32)
    t = np.arange(n) / SR
    mix *= (np.clip(t / 0.3, 0, 1) * np.clip((DUR - t) / 0.4, 0, 1))[:, None]
    return mix


def sfx_bass_hit():
    d = 0.7
    t = np.arange(int(d * SR)) / SR
    f = 42 + 70 * np.exp(-t * 18)
    w = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5.5)
    w += 0.25 * np.sin(2 * np.pi * 2 * np.cumsum(f) / SR) * np.exp(-t * 12)
    w *= 1 - np.exp(-t * 900)
    return np.stack([w, w], 1)


def sfx_whoosh():
    rng = np.random.default_rng(1)
    d = 0.45
    n = int(d * SR)
    t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    out = np.zeros(n)
    zi = None
    for i in range(0, n, 256):
        p = i / n
        fc = 500 + 3500 * np.sin(np.pi * min(p * 1.1, 1)) ** 1.5
        b, a = signal.butter(2, [fc * 0.6 / (SR / 2), min(fc * 1.6, 20000) / (SR / 2)], "band")
        if zi is None:
            zi = np.zeros(max(len(a), len(b)) - 1)
        out[i:i + 256], zi = signal.lfilter(b, a, nz[i:i + 256], zi=zi)
    env = np.sin(np.pi * t / d) ** 2
    w = out * env
    p = t / d
    return np.stack([w * (1 - 0.6 * p), w * (0.4 + 0.6 * p)], 1)


def sfx_pop():
    d = 0.15
    t = np.arange(int(d * SR)) / SR
    f = 420 + 950 * np.exp(-t * 40)
    w = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 34) * (1 - np.exp(-t * 2000))
    return np.stack([w, w], 1)


def sfx_ding():
    d = 1.3
    t = np.arange(int(d * SR)) / SR
    f = midi(86)
    w = (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(4 * np.pi * f * t) * np.exp(-t * 5)
         + 0.2 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 9))
    w *= np.exp(-t * 3.2) * (1 - np.exp(-t * 800))
    return np.stack([w, w], 1)


def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)


def voice_rms_db(v):
    """RMS của thoại chỉ tính các đoạn có tiếng nói (bỏ khoảng lặng)."""
    m = v.mean(1)
    win = int(0.05 * SR)
    blocks = m[:len(m) // win * win].reshape(-1, win)
    r = np.sqrt((blocks ** 2).mean(1))
    active = r[20 * np.log10(r + 1e-9) > -40]
    return 20 * np.log10(np.sqrt((active ** 2).mean()))


def set_rel(clip, ref_db, rel_db):
    """Đặt mức RMS (vùng có năng lượng) của clip = ref_db + rel_db."""
    m = np.abs(clip).mean(1)
    core = clip[m > m.max() * 0.1]
    return clip * db(ref_db + rel_db - rms_db(core))


def place(buf, clip, t0):
    i = int(round(t0 * SR))
    j = min(i + len(clip), len(buf))
    buf[i:j] += clip[:j - i]


# Mốc SFX (giây)
T_BASS = 1.22   # âm tiết "buốt" bắt đầu ~1.25s (đo năng lượng: "Ui" 0.77s, "buốt" 1.25s,
                # "chân" 1.5s) – trùng khoảnh khắc host rụt chân (~1.2s)
T_WHOOSH = 4.0  # match cut sang máy đúng frame 4.000s – đỉnh whoosh đặt đúng điểm cắt
T_POP = 5.0
T_DING = 13.5


def build_audio():
    voice = build_voice()
    n = len(voice)
    vref = voice_rms_db(voice)
    bgm = build_bgm()
    bgm = set_rel(bgm, vref, -22)          # BGM thấp hơn thoại ~22 dB

    # ducking nhẹ thêm 4 dB khi đang nói
    m = np.abs(voice.mean(1))
    win = int(0.03 * SR)
    lvl = 20 * np.log10(np.sqrt(np.convolve(m ** 2, np.ones(win) / win, "same")) + 1e-9)
    act = np.clip((lvl + 40) / 12, 0, 1)[::48]
    e, env = 0.0, np.zeros(len(act))
    for i, x in enumerate(act):
        c = np.exp(-48 / (0.03 * SR)) if x > e else np.exp(-48 / (0.35 * SR))
        e = c * e + (1 - c) * x
        env[i] = e
    env = np.interp(np.arange(n), np.arange(len(env)) * 48, env)
    bgm *= db(-4 * env).astype(np.float32)[:, None]

    sfx = np.zeros((n, 2), np.float32)
    whoosh = set_rel(sfx_whoosh(), vref, -18)
    place(sfx, set_rel(sfx_bass_hit(), vref, -18), T_BASS - 0.01)
    place(sfx, whoosh, T_WHOOSH - len(whoosh) / SR / 2)   # tâm whoosh = điểm cắt
    place(sfx, set_rel(sfx_pop(), vref, -18), T_POP)
    place(sfx, set_rel(sfx_ding(), vref, -20), T_DING)

    mix = voice + bgm + sfx
    peak = np.max(np.abs(mix))
    if peak > db(-1.0):
        mix *= db(-1.0) / peak  # chỉ gain tĩnh – không nén, không lệch thời gian
    out = os.path.join(TMP, "mix.wav")
    wavfile.write(out, SR, mix.astype(np.float32))
    print(f"   voice RMS {vref:.1f} dBFS | BGM {-22} dB, SFX -18..-20 dB so với thoại")
    return out


# ------------------------------------------------------------------ CHỮ
_fc = {}


def font(path, size):
    k = (path, size)
    if k not in _fc:
        _fc[k] = ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)
    return _fc[k]


def wrap(text, f, max_w):
    if "\n" in text:  # ngắt dòng thủ công
        return text.split("\n")
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if f.getlength(t) <= max_w or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    # cân dòng: tránh dòng cuối quá ngắn
    if len(lines) >= 2 and len(lines[-1].split()) == 1:
        prev = lines[-2].split()
        lines[-2], lines[-1] = " ".join(prev[:-1]), prev[-1] + " " + lines[-1]
    return lines


def render_subtitle(text, size=50, max_w=820):
    """Phụ đề: chữ trắng đậm không chân, viền tối nhẹ + bóng mềm, không nền."""
    f = font(FONT_BOLD, size)
    lines = wrap(text, f, max_w)
    asc, desc = f.getmetrics()
    lh = int((asc + desc) * 1.08)
    sw = 5
    pad = 24
    bw = int(max(f.getlength(l) for l in lines)) + 2 * pad
    bh = lh * len(lines) + 2 * pad
    img = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    sh = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    ds, d = ImageDraw.Draw(sh), ImageDraw.Draw(img)
    for i, l in enumerate(lines):
        x = (bw - f.getlength(l)) / 2
        y = pad + i * lh
        ds.text((x + 2, y + 4), l, font=f, fill=(0, 0, 0, 150), stroke_width=sw + 2, stroke_fill=(0, 0, 0, 150))
    img = Image.alpha_composite(img, sh.filter(ImageFilter.GaussianBlur(5)))
    d = ImageDraw.Draw(img)
    for i, l in enumerate(lines):
        x = (bw - f.getlength(l)) / 2
        d.text((x, pad + i * lh), l, font=f, fill=(255, 255, 255), stroke_width=sw,
               stroke_fill=(20, 20, 24, 235))
    return img


def render_label(text, size, bg, fg, radius=999):
    f = font(FONT_XBOLD, size)
    asc, desc = f.getmetrics()
    padx, pady = int(size * 0.62), int(size * 0.32)
    tw = int(f.getlength(text))
    bw, bh = tw + 2 * padx, asc + desc + 2 * pady
    s = 16
    img = Image.new("RGBA", (bw + 2 * s, bh + 2 * s), (0, 0, 0, 0))
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([s, s + 6, s + bw, s + bh + 6], min(radius, bh // 2), fill=(0, 0, 0, 120))
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(8)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([s, s, s + bw, s + bh], min(radius, bh // 2), fill=bg)
    d.text((s + padx, s + pady), text, font=f, fill=fg)
    return img


# Vùng an toàn TikTok (1080x1920):
#   - trên: y >= 150 ; cột icon phải: x <= 900 khi y >= 700
#   - GÓC DƯỚI TRÁI để trống cho giỏ hàng thật: không đặt gì trong x < 640, y > 1480
#   - không che mặt số tròn của máy (đo trên khung hình): clip1 (4–10s) ~ x 360–640, y 1120–1230;
#     clip2 (10–20s) ~ x 300–480, y 1140–1230
SUB_CX = 470  # tâm ngang phụ đề lệch trái một chút để tránh cột icon bên phải

# (t0, t1, text, center_y, size, max_w, center_x)
SUBS = [
    (0.0, 4.0, "Ui, buốt chân!\nGiày phơi cả đêm vẫn ẩm!", 1250, 52, 820, SUB_CX),
    # cảnh máy (4–10s): mặt số ở giữa-dưới -> phụ đề lên dải tường phía trên giày;
    # thu hẹp & lệch trái vì host ló mặt ở mép phải (~5.5–6.5s, x > 850)
    (4.0, 10.0, "Trời nồm, úp mỗi chiếc lên một thanh.\nSấy cả đôi cùng lúc!", 365, 46, 760, 430),
    # clip2: dải giữa – dưới cằm host (~y 500), trên mặt số (~y 1140)
    (10.0, 13.0, "Máy hỗ trợ làm khô giày,\ngiảm mùi ẩm.", 880, 52, 820, SUB_CX),
    (13.0, 20.0, "Gọn nhẹ, dễ dùng. Bấm giỏ hàng góc trái\nxem giá ưu đãi hôm nay,\n"
                 "nhớ kiểm tra phân loại trước khi đặt!", 900, 44, 860, SUB_CX),
]
# (t0, t1, text, size, bg, fg, center_y, center_x) – luôn nằm phía trên khối phụ đề cùng lúc
LABELS = [
    (5.0, 9.0, "2 chiếc cùng lúc", 54, (255, 208, 40, 255), (25, 25, 25), 220, 430),
    (13.5, 20.0, "Bấm giỏ hàng góc trái • Kiểm tra phân loại", 38, (255, 255, 255, 240), (215, 40, 60), 715, SUB_CX),
]


def prepare():
    items = []
    for t0, t1, text, cy, size, mw, cx in SUBS:
        im = render_subtitle(text, size, mw)
        items.append(dict(t0=t0, t1=t1, img=im, x=cx - im.width // 2, y=cy - im.height // 2, anim=False))
    for t0, t1, text, size, bg, fg, cy, cx in LABELS:
        im = render_label(text, size, bg, fg)
        items.append(dict(t0=t0, t1=t1, img=im, x=cx - im.width // 2, y=cy - im.height // 2, anim=True))
    return items


def ease_out_back(p, c1=1.6):
    return 1 + (c1 + 1) * (p - 1) ** 3 + c1 * (p - 1) ** 2


def composite(frame, items, t):
    base = Image.fromarray(frame).convert("RGBA")
    for it in items:
        if not (it["t0"] <= t < it["t1"]):
            continue
        im, x, y = it["img"], it["x"], it["y"]
        p = (t - it["t0"]) / 0.2
        if it["anim"] and p < 1:  # pop-in 0.2s cho nhãn nổi bật (khớp SFX pop/ding)
            s = 0.75 + 0.25 * ease_out_back(p)
            a = min(1, p * 2.5)
            im2 = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.BILINEAR)
            im2.putalpha(im2.getchannel("A").point(lambda v: int(v * a)))
            x += (im.width - im2.width) // 2
            y += (im.height - im2.height) // 2
            im = im2
        base.alpha_composite(im, (int(x), int(y)))
    return np.asarray(base.convert("RGB"))


def main():
    print("1/4 ghép video (cut thẳng tại 10.0s)…")
    base = build_base_video()
    print("2/4 mix âm thanh…")
    audio = build_audio()
    print("3/4 burn phụ đề + nhãn…")
    items = prepare()
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", base, "-f", "rawvideo",
                            "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                            "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", audio,
                            "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-profile:v", "high",
                            "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                            "-t", f"{DUR}", "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)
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
    print("4/4 xong:", OUT)


if __name__ == "__main__":
    main()
