#!/usr/bin/env python3
"""Dựng video TikTok Affiliate 20s cho máy sưởi TULI TL-MSC01.

Input : clip1.mp4 (0–10s), clip2.mp4 (10–20s) trong thư mục hiện tại
Output: tuli_tl_msc01_final_20s.mp4  (1080x1920, 30fps, H.264/AAC, đúng 20.00s)

Yêu cầu: ffmpeg, Python 3 + numpy, scipy, Pillow (có libraqm), font Be Vietnam Pro
ExtraBold (fonts/) và Noto Color Emoji (hệ thống).
"""
import os
import subprocess
import json
import numpy as np
from scipy import signal
from scipy.io import wavfile
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
CLIP1, CLIP2 = "clip1.mp4", "clip2.mp4"
OUT = "tuli_tl_msc01_final_20s.mp4"
W, H, FPS, DUR = 1080, 1920, 30, 20.0
NF = int(DUR * FPS)
SR = 48000
TMP = os.environ.get("TULI_TMP", "_tuli_tmp")
os.makedirs(TMP, exist_ok=True)

FONT = os.path.join(HERE, "fonts", "BeVietnamPro-ExtraBold.ttf")
EMOJI_FONT = "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf"

# Khoảng ngừng thừa giữa câu hook 1 và câu 2 trong clip1 (đo bằng silencedetect:
# câu 1 kết thúc ~2.04s, câu 2 bắt đầu ~2.39s). Cắt 5 frame (24fps) ở giữa khoảng lặng,
# giữ lại ~0.14s hơi thở tự nhiên. 5 frame bù lại bằng cách giữ khung cuối của clip1
# (cảnh máy sưởi tĩnh, host không nói) để tổng vẫn đúng 10.00s, mốc 10s không đổi.
GAP_CUT = (50 / 24, 55 / 24)  # 2.0833s – 2.2917s
CUT_LEN = GAP_CUT[1] - GAP_CUT[0]


def run(cmd):
    subprocess.run(cmd, check=True)


# ---------------------------------------------------------------- VIDEO NỀN
def build_base_video():
    """Ghép cut thẳng, scale đúng 9:16 (720x1280 -> 1080x1920, không crop, không flip)."""
    out = os.path.join(TMP, "base.mp4")
    a, b = GAP_CUT
    fc = (
        f"[0:v]trim=0:{a},setpts=PTS-STARTPTS[v1a];"
        f"[0:v]trim={b}:10,setpts=PTS-STARTPTS[v1b];"
        f"[v1a][v1b]concat=n=2:v=1:a=0,tpad=stop_mode=clone:stop_duration={CUT_LEN},"
        f"trim=0:10,setpts=PTS-STARTPTS[v1];"
        f"[1:v]trim=0:10,setpts=PTS-STARTPTS[v2];"
        f"[v1][v2]concat=n=2:v=1:a=0,scale={W}:{H}:flags=lanczos,setsar=1,"
        f"fps={FPS},trim=0:{DUR},setpts=PTS-STARTPTS[v]"
    )
    run(["ffmpeg", "-v", "error", "-y", "-i", CLIP1, "-i", CLIP2,
         "-filter_complex", fc, "-map", "[v]", "-c:v", "libx264", "-crf", "12",
         "-preset", "fast", "-pix_fmt", "yuv420p", out])
    return out


# ---------------------------------------------------------------- ÂM THANH
def load_audio(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "2", "-ar", str(SR),
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()


def fit(x, n):
    if len(x) >= n:
        return x[:n]
    return np.concatenate([x, np.zeros((n - len(x), x.shape[1]), np.float32)])


def build_voice():
    a1, a2 = load_audio(CLIP1), load_audio(CLIP2)
    i0, i1 = int(GAP_CUT[0] * SR), int(GAP_CUT[1] * SR)
    xf = int(0.012 * SR)  # crossfade 12ms để không bị click ở điểm cắt
    head, tail = a1[:i0 + xf].copy(), a1[i1:].copy()
    ramp = np.linspace(0, 1, xf, dtype=np.float32)[:, None]
    head[-xf:] = head[-xf:] * (1 - ramp) + tail[:xf] * ramp
    v1 = np.concatenate([head, tail[xf:]])
    v1 = fit(v1, int(10 * SR))  # phần dư ở cuối là khoảng lặng -> pad im
    v2 = fit(a2, int(10 * SR))
    voice = np.concatenate([v1, v2])
    raw = os.path.join(TMP, "voice_raw.wav")
    wavfile.write(raw, SR, voice)
    # Chuẩn hóa giọng ~ -14 LUFS (loudnorm 2 pass)
    meas = subprocess.run(["ffmpeg", "-hide_banner", "-i", raw, "-af",
                           "highpass=f=80,loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json",
                           "-f", "null", "-"], capture_output=True, text=True).stderr
    j = json.loads(meas[meas.rfind("{"):meas.rfind("}") + 1])
    out = os.path.join(TMP, "voice_norm.wav")
    af = ("highpass=f=80,loudnorm=I=-14:TP=-1.5:LRA=11:linear=true:"
          f"measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
          f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:"
          f"offset={j['target_offset']}")
    run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", af, "-ar", str(SR),
         "-c:a", "pcm_f32le", out])
    _, v = wavfile.read(out)
    return fit(v.astype(np.float32), int(DUR * SR))


def db(x):
    return 10 ** (x / 20)


def adsr(n, a, d, s, r, sr=SR):
    env = np.zeros(n, np.float32)
    na, nd, nr = int(a * sr), int(d * sr), int(r * sr)
    ns = max(n - na - nd - nr, 0)
    seg = [np.linspace(0, 1, na, endpoint=False), np.linspace(1, s, nd, endpoint=False),
           np.full(ns, s), np.linspace(s, 0, nr)]
    e = np.concatenate(seg)[:n]
    env[:len(e)] = e
    return env


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


def build_bgm():
    """BGM ấm áp, nhẹ nhàng (pad + electric piano + bell), tự tổng hợp."""
    rng = np.random.default_rng(7)
    n = int(DUR * SR)
    t = np.arange(n) / SR
    L, R = np.zeros(n, np.float32), np.zeros(n, np.float32)
    bpm = 84
    beat = 60 / bpm
    bar = 4 * beat
    # Fmaj7 - Em7 - Dm7 - Cmaj7(add9)
    prog = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59, 62]]
    bass = [41, 40, 38, 36]
    k = 0
    start = 0.0
    while start < DUR:
        chord, bn = prog[k % 4], bass[k % 4]
        i0 = int(start * SR)
        ln = min(int((bar + 1.5) * SR), n - i0)
        tt = np.arange(ln) / SR
        # pad: các sóng sin hơi lệch tần (chorus) + lọc mềm
        env = adsr(ln, 0.9, 0.5, 0.8, 1.4)
        for j, m in enumerate(chord):
            f = midi(m + 12)
            for det, pan in ((-0.12, 0.3), (0.12, 0.7)):
                ff = f * 2 ** (det / 12 / 10)
                wv = (np.sin(2 * np.pi * ff * tt) + 0.25 * np.sin(4 * np.pi * ff * tt)
                      + 0.08 * np.sin(6 * np.pi * ff * tt))
                wv *= env * 0.05
                L[i0:i0 + ln] += wv * (1 - pan)
                R[i0:i0 + ln] += wv * pan
        # bass mềm
        envb = adsr(ln, 0.02, 0.6, 0.5, 1.0)
        wb = np.sin(2 * np.pi * midi(bn) * tt) * envb * 0.16
        L[i0:i0 + ln] += wb
        R[i0:i0 + ln] += wb
        # electric piano (Rhodes-ish) rải hợp âm theo phách
        pattern = [0, 1, 2, 3, 2, 1, 3, 2]
        for s in range(8):
            ts = start + s * beat / 2
            if ts >= DUR:
                break
            m = chord[pattern[s] % len(chord)] + 12
            f = midi(m)
            j0 = int(ts * SR)
            lnn = min(int(1.6 * SR), n - j0)
            tn = np.arange(lnn) / SR
            mod = np.sin(2 * np.pi * f * tn) * 1.2 * np.exp(-tn * 6)
            wv = np.sin(2 * np.pi * f * tn + mod) * np.exp(-tn * 3.2) * 0.055
            vel = 0.75 + 0.25 * rng.random()
            pan = 0.35 + 0.3 * rng.random()
            L[j0:j0 + lnn] += wv * vel * (1 - pan)
            R[j0:j0 + lnn] += wv * vel * pan
        start += bar
        k += 1

    # Nhấn nhạc 15.5–20s: lớp bell/glockenspiel + pad dày hơn + nhịp shaker nhẹ
    lift0 = 15.5
    bell_notes = [72, 76, 79, 84, 79, 76, 81, 84, 88, 84, 79, 76, 72, 76, 79, 83]
    for s, m in enumerate(bell_notes):
        ts = lift0 + s * beat / 2
        if ts >= DUR - 0.2:
            break
        j0 = int(ts * SR)
        lnn = min(int(1.8 * SR), n - j0)
        tn = np.arange(lnn) / SR
        f = midi(m)
        wv = (np.sin(2 * np.pi * f * tn) + 0.3 * np.sin(2 * np.pi * f * 2.76 * tn) * np.exp(-tn * 8))
        wv *= np.exp(-tn * 2.5) * 0.04
        pan = 0.25 + 0.5 * (s % 2)
        L[j0:j0 + lnn] += wv * (1 - pan)
        R[j0:j0 + lnn] += wv * pan
    # shaker (noise lọc cao) theo móc 1/8
    b, a = signal.butter(2, 6000 / (SR / 2), "high")
    s = 0
    while lift0 + s * beat / 2 < DUR - 0.1:
        j0 = int((lift0 + s * beat / 2) * SR)
        lnn = min(int(0.09 * SR), n - j0)
        nz = signal.lfilter(b, a, rng.standard_normal(lnn)).astype(np.float32)
        nz *= np.exp(-np.arange(lnn) / SR * 45) * (0.03 if s % 2 else 0.018)
        L[j0:j0 + lnn] += nz
        R[j0:j0 + lnn] += nz
        s += 1
    # swell nhẹ dẫn vào 15.5s
    sw0, sw1 = int(14.6 * SR), int(15.5 * SR)
    tn = np.arange(sw1 - sw0) / SR
    b, a = signal.butter(2, [800 / (SR / 2), 5000 / (SR / 2)], "band")
    sw = signal.lfilter(b, a, rng.standard_normal(len(tn))).astype(np.float32)
    sw *= (tn / tn[-1]) ** 2 * 0.05
    L[sw0:sw1] += sw
    R[sw0:sw1] += sw

    mix = np.stack([L, R], 1)
    b, a = signal.butter(2, 7500 / (SR / 2), "low")
    mix = signal.lfilter(b, a, mix, axis=0).astype(np.float32)
    # mức nhạc: phần lift (15.5–20) to hơn ~ +3.5 dB
    g = np.ones(n, np.float32)
    ramp = (t - 15.3) / 0.4
    g += (db(3.5) - 1) * np.clip(ramp, 0, 1)
    fade_in = np.clip(t / 0.6, 0, 1)
    fade_out = np.clip((DUR - t) / 0.45, 0, 1)
    mix *= (g * fade_in * fade_out)[:, None]
    return mix


def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)


def peak_norm(x, target_db):
    return x * (db(target_db) / (np.max(np.abs(x)) + 1e-12))


def sfx_whoosh():
    rng = np.random.default_rng(1)
    d = 0.55
    n = int(d * SR)
    t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    # band-pass quét tần (lọc theo khối) -> cảm giác "vút"
    out = np.zeros(n)
    blk = 256
    zi = None
    for i in range(0, n, blk):
        p = i / n
        fc = 400 + 3200 * np.sin(np.pi * min(p * 1.15, 1)) ** 1.5
        b, a = signal.butter(2, [fc * 0.6 / (SR / 2), min(fc * 1.6, 20000) / (SR / 2)], "band")
        if zi is None:
            zi = signal.lfilter_zi(b, a) * 0
        out[i:i + blk], zi = signal.lfilter(b, a, nz[i:i + blk], zi=zi)
    env = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    env *= np.exp(-np.clip(t - d * 0.45, 0, None) * 4)
    w = out * env
    pan = np.clip(t / d, 0, 1)  # lia từ trái sang phải (camera lia sang máy sưởi)
    return np.stack([w * (1 - 0.6 * pan), w * (0.4 + 0.6 * pan)], 1)


def sfx_pop():
    d = 0.16
    n = int(d * SR)
    t = np.arange(n) / SR
    f = 380 + 900 * np.exp(-t * 40)
    ph = 2 * np.pi * np.cumsum(f) / SR
    w = np.sin(ph) * np.exp(-t * 32) * (1 - np.exp(-t * 2000))
    return np.stack([w, w], 1)


def sfx_ding():
    d = 1.4
    n = int(d * SR)
    t = np.arange(n) / SR
    f = midi(88)
    w = (np.sin(2 * np.pi * f * t) + 0.45 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t * 5)
         + 0.25 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 9))
    w *= np.exp(-t * 3.2) * (1 - np.exp(-t * 800))
    return np.stack([w, w], 1)


def place(buf, clip, t0):
    i = int(t0 * SR)
    j = min(i + len(clip), len(buf))
    buf[i:j] += clip[:j - i]


def build_audio():
    voice = build_voice()
    n = len(voice)
    bgm = build_bgm()
    # BGM ~ -26 dB (RMS) ở phần chính
    main = bgm[int(1 * SR):int(15 * SR)]
    bgm *= db(-26 - rms_db(main))

    # Ducking nhẹ: envelope giọng (attack 30ms / release 350ms) -> giảm tới 5 dB
    mono = np.abs(voice.mean(1))
    win = int(0.03 * SR)
    lvl = np.sqrt(np.convolve(mono ** 2, np.ones(win) / win, "same"))
    lvl_db = 20 * np.log10(lvl + 1e-9)
    active = np.clip((lvl_db + 40) / 12, 0, 1)  # -40 dBFS -> 0, -28 dBFS -> 1
    env = np.zeros(n)
    att, rel = np.exp(-1 / (0.03 * SR)), np.exp(-1 / (0.35 * SR))
    e = 0.0
    # vòng lặp trên tín hiệu đã giảm mẫu cho nhanh
    ds = 48
    act_ds = active[::ds]
    att_d, rel_d = att ** ds, rel ** ds
    env_ds = np.zeros(len(act_ds))
    for i, x in enumerate(act_ds):
        c = att_d if x > e else rel_d
        e = c * e + (1 - c) * x
        env_ds[i] = e
    env = np.interp(np.arange(n), np.arange(len(env_ds)) * ds, env_ds)
    duck = db(-5.0 * env).astype(np.float32)
    bgm *= duck[:, None]

    sfx = np.zeros((n, 2), np.float32)
    place(sfx, peak_norm(sfx_whoosh(), -16), 3.78)  # đỉnh whoosh ~4.0s, trùng cú lia camera
    place(sfx, peak_norm(sfx_pop(), -16), 7.0)
    place(sfx, peak_norm(sfx_ding(), -16), 13.0)
    # SFX cũng được ducking nhẹ (3 dB) để luôn nằm dưới giọng
    sfx *= db(-3.0 * env).astype(np.float32)[:, None]

    mix = voice + bgm + sfx
    wav = os.path.join(TMP, "mix.wav")
    wavfile.write(wav, SR, mix.astype(np.float32))
    # chuẩn tổng ~ -14 LUFS, true-peak <= -1 dB
    meas = subprocess.run(["ffmpeg", "-hide_banner", "-i", wav, "-af",
                           "loudnorm=I=-14:TP=-1:LRA=11:print_format=json", "-f", "null", "-"],
                          capture_output=True, text=True).stderr
    j = json.loads(meas[meas.rfind("{"):meas.rfind("}") + 1])
    out = os.path.join(TMP, "mix_final.wav")
    af = ("loudnorm=I=-14:TP=-1:LRA=11:linear=true:"
          f"measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
          f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:"
          f"offset={j['target_offset']}")
    run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-af", af + f",atrim=0:{DUR}",
         "-ar", str(SR), "-c:a", "pcm_s16le", out])
    return out


# ---------------------------------------------------------------- CHỮ + EMOJI
_font_cache = {}


def font(size):
    if size not in _font_cache:
        _font_cache[size] = ImageFont.truetype(FONT, size, layout_engine=ImageFont.Layout.RAQM)
    return _font_cache[size]


_emoji_font = ImageFont.truetype(EMOJI_FONT, 109)


def is_emoji(ch):
    o = ord(ch)
    return o >= 0x1F000 or 0x2600 <= o <= 0x27BF


def emoji_img(ch, size):
    im = Image.new("RGBA", (140, 140), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((0, 0), ch, font=_emoji_font, embedded_color=True)
    im = im.crop(im.getbbox())
    s = size / max(im.size)
    return im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)


def split_runs(text):
    text = text.replace("️", "")
    runs, cur = [], ""
    for ch in text:
        if is_emoji(ch):
            if cur:
                runs.append(("t", cur))
                cur = ""
            runs.append(("e", ch))
        else:
            cur += ch
    if cur:
        runs.append(("t", cur))
    return runs


def line_width(text, size):
    f = font(size)
    w = 0
    for kind, s in split_runs(text):
        w += int(size * 1.12) if kind == "e" else f.getlength(s)
    return w


def render_block(lines, size, max_w, color=(255, 255, 255), accent=None,
                 bg=(12, 12, 14, 165), align="center", pad=(34, 20), radius=28, gap=10):
    """Trả về ảnh RGBA của 1 cụm chữ có nền bo góc bán trong suốt + viền chữ."""
    while max(line_width(l, size) for l in lines) > max_w - 2 * pad[0] and size > 24:
        size -= 2
    f = font(size)
    asc, desc = f.getmetrics()
    lh = asc + desc
    widths = [line_width(l, size) for l in lines]
    bw = int(max(widths) + 2 * pad[0])
    bh = int(len(lines) * lh + (len(lines) - 1) * gap + 2 * pad[1])
    sh = 18  # chỗ cho bóng đổ
    img = Image.new("RGBA", (bw + 2 * sh, bh + 2 * sh), (0, 0, 0, 0))
    # bóng mềm
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([sh, sh + 6, sh + bw, sh + bh + 6], radius, fill=(0, 0, 0, 110))
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(9)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([sh, sh, sh + bw, sh + bh], radius, fill=bg)
    y = sh + pad[1]
    for i, (l, lw) in enumerate(zip(lines, widths)):
        x = sh + pad[0] + ((bw - 2 * pad[0] - lw) / 2 if align == "center" else 0)
        col = accent[i] if accent and i < len(accent) and accent[i] else color
        for kind, s in split_runs(l):
            if kind == "e":
                es = int(size * 1.0)
                em = emoji_img(s, es)
                img.alpha_composite(em, (int(x + size * 0.06), int(y + (lh - em.height) / 2 - size * 0.02)))
                x += int(size * 1.12)
            else:
                d.text((x, y), s, font=f, fill=col, stroke_width=max(2, size // 22),
                       stroke_fill=(0, 0, 0, 255))
                x += f.getlength(s)
        y += lh + gap
    return img


YELLOW = (255, 214, 64)
WHITE = (255, 255, 255)

# (start, end, lines, size, (anchor_x, top_y), align, max_w, accent)
#  Vùng an toàn TikTok: y 140..1560, x 40..940 (tránh cột icon bên phải khi chữ ở thấp).
#  Vị trí được chọn theo khung hình thực tế để không che mặt host và máy sưởi TULI.
BLOCKS = [
    # cảnh tay gõ phím cận: chữ ở vùng tường phía trên bàn phím
    (0.0, 2.0, ["🥶 TAY CÓNG,", "GÕ TOÀN SAI!"], 92, ("c", 520), "center", 960, [None, YELLOW]),
    # cận mặt host: đặt dưới cằm, trên đôi tay
    (2.0, 4.0, ["BẬT ĐIỀU HÒA", "CẢ PHÒNG?"], 76, ("c", 915), "center", 900, None),
    # cảnh máy sưởi cận: dải trống phía trên quai xách
    (4.0, 7.0, ["TULI TL-MSC01 · 2000 W"], 66, ("c", 140), "center", 1000, [YELLOW]),
    (7.0, 10.0, ["LÀM ẤM NHANH · KHOẢNG 2 M"], 62, ("c", 175), "center", 1000, None),
    # clip2: dải ngang giữa cằm host và nóc máy sưởi
    (10.0, 13.0, ["235 × 235 × 130 mm", "KHÔNG PHÁT SÁNG CHÓI MẮT"], 52, ("c", 788), "center", 960, [YELLOW, None]),
    (13.0, 15.5, ["🔥 NÓNG MÙA ĐÔNG", "🌬️ GIÓ MÁT MÙA HÈ"], 52, ("c", 788), "center", 960, None),
    (13.0, 15.5, ["🛡️ TỰ NGẮT KHI", "QUÁ NHIỆT"], 52, ("l", 1230), "left", 600, None),
    (15.5, 20.0, ["HÀNG MALL · BẢO HÀNH 18 THÁNG", "1 ĐỔI 1 TRONG 30 NGÀY"], 46, ("c", 788), "center", 1000, [YELLOW, None]),
    # CTA góc trái phía dưới (host chỉ tay xuống góc trái)
    (15.5, 20.0, ["👇 BẤM GIỎ HÀNG", "GÓC TRÁI XEM", "GIÁ ƯU ĐÃI"], 54, ("l", 1215), "left", 620, [None, None, YELLOW]),
]


def prepare_overlays():
    out = []
    for (t0, t1, lines, size, (ax, top), align, mw, acc) in BLOCKS:
        img = render_block(lines, size, mw, align=align, accent=acc)
        if ax == "c":
            x = (W - img.width) // 2
        else:
            x = 40 - 18  # lề trái 40px (trừ phần bóng)
        out.append((t0, t1, img, x, top - 18))
    return out


def ease_out_back(p):
    c1 = 1.5
    c3 = c1 + 1
    return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2


def composite(frame, overlays, t):
    base = Image.fromarray(frame).convert("RGBA")
    for (t0, t1, img, x, y) in overlays:
        if not (t0 <= t < t1):
            continue
        p = min((t - t0) / 0.2, 1.0)  # pop-in 0.2s
        if p < 1:
            s = 0.82 + 0.18 * ease_out_back(p)
            a = min(1.0, p * 2.2)
            im = img.resize((max(1, int(img.width * s)), max(1, int(img.height * s))), Image.BILINEAR)
            if a < 1:
                al = im.getchannel("A").point(lambda v: int(v * a))
                im.putalpha(al)
            xx = x + (img.width - im.width) // 2
            yy = y + (img.height - im.height) // 2
        else:
            im, xx, yy = img, x, y
        base.alpha_composite(im, (int(xx), int(yy)))
    return np.asarray(base.convert("RGB"))


def main():
    print("1/4 ghép video nền…")
    base = build_base_video()
    print("2/4 xử lý âm thanh (voice -14 LUFS, BGM, SFX, ducking)…")
    audio = build_audio()
    print("3/4 render chữ tiếng Việt + emoji…")
    overlays = prepare_overlays()
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", base, "-f", "rawvideo",
                            "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y",
                            "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                            "-r", str(FPS), "-i", "-", "-i", audio,
                            "-map", "0:v", "-map", "1:a",
                            "-c:v", "libx264", "-profile:v", "high", "-preset", "slow",
                            "-crf", "17", "-pix_fmt", "yuv420p", "-r", str(FPS),
                            "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
                            "-t", f"{DUR}", "-movflags", "+faststart", OUT],
                           stdin=subprocess.PIPE)
    fsz = W * H * 3
    last = None
    for i in range(NF):
        buf = dec.stdout.read(fsz)
        if len(buf) == fsz:
            last = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        frame = composite(last, overlays, i / FPS)
        enc.stdin.write(frame.tobytes())
    dec.stdout.close()
    dec.wait()
    enc.stdin.close()
    enc.wait()
    print("4/4 xong:", OUT)


if __name__ == "__main__":
    main()
