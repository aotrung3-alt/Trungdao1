#!/usr/bin/env python3
"""
Dựng video bán hàng TikTok/Shopee Video 30s – Máy sấy giày Xiaomi Sothing Zero Shoes Dryer (DSHJ-S-1904)

  scene1.mp4 (0–10s)  + scene2.mp4 (10–20s) + scene3.mp4 (20–30s) [+ bgm.mp3 tùy chọn]
  -> xiaomi_sothing_dshj_s_1904_final.mp4  (1080x1920, 30fps, H.264 libx264, AAC 44.1kHz)

Yêu cầu: ffmpeg/ffprobe (>= 5) trong PATH, Python 3.8+, Pillow  (pip install pillow)
Chạy thử:
    python3 make_xiaomi_sothing_video.py
    python3 make_xiaomi_sothing_video.py --font /duong/dan/Roboto-Bold.ttf --bgm nhac.mp3 --dissolve
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))

# ============================================================================
# >>> THAY ĐƯỜNG DẪN Ở ĐÂY (hoặc truyền qua tham số dòng lệnh) <<<
# ============================================================================
SCENE1 = os.path.join(HERE, "scene1.mp4")  # 0–10s  : trước cửa nhà bạn
SCENE2 = os.path.join(HERE, "scene2.mp4")  # 10–20s : tối về nhà cắm máy & bấm hẹn giờ
SCENE3 = os.path.join(HERE, "scene3.mp4")  # 20–30s : sáng hôm sau rút điện & chỉ giỏ hàng
BGM = os.path.join(HERE, "bgm.mp3")        # nhạc nền (tùy chọn) – không có file thì tự bỏ qua
# Font tiếng Việt đủ dấu (Be Vietnam Pro / Roboto Bold...). Mặc định: ../fonts/BeVietnamPro-Bold.ttf
FONT = os.path.join(HERE, "..", "fonts", "BeVietnamPro-Bold.ttf")
OUTPUT = os.path.join(HERE, "xiaomi_sothing_dshj_s_1904_final.mp4")
# ============================================================================

W, H, FPS = 1080, 1920, 30
SCENE_DUR = 10.0
TOTAL = 30.0
AUDIO_SR = 44100
TARGET_LUFS = -14.0

# Vùng an toàn TikTok/Shopee: trên >= 180px, dưới >= 320px, phải >= 140px (trái dùng 60px)
SAFE_TOP, SAFE_BOTTOM, SAFE_RIGHT, SAFE_LEFT = 180, 320, 140, 60

WHITE = (255, 255, 255)
YELLOW = (255, 212, 0)

# ----------------------------------------------------------------------------
# TEXT OVERLAYS
#   parts : [(chữ, màu), ...] – cho phép tô màu từng đoạn trên cùng 1 dòng
#   pos   : "top-center" | "top-left" | "bottom-left" | (x, y) tùy ý
#   segs  : [(bắt đầu, kết thúc, pos), ...] – 1 chữ có thể đổi vị trí theo shot (nhảy đúng điểm cắt)
# ----------------------------------------------------------------------------
TEXTS = [
    dict(parts=[("Khoảnh khắc chủ nhà bảo tháo giày", WHITE)], size=50,
         segs=[(3.0, 9.5, "top-center")]),
    dict(parts=[("Xiaomi Sothing DSHJ-S-1904", WHITE)], size=54,
         segs=[(10.5, 14.8, "top-left")]),
    # 15.0–16.83s: cảnh cận tay bấm nút -> căn giữa phía trên.
    # Từ 16.83s (scene2 cắt sang shot đứng, mặt nhân vật ở giữa-trên y≈180–330) -> hạ xuống dưới cằm.
    dict(parts=[("Hẹn giờ 3H / 6H / 9H", WHITE)], size=58,
         segs=[(15.0, 16.833, "top-center"), (16.833, 19.5, ("center", 400))]),
    dict(parts=[("Đỡ ẩm, đỡ mùi", WHITE)], size=52,
         segs=[(20.5, 24.8, "top-left")]),
    dict(parts=[("250.000–350.000đ", YELLOW), (" · Bấm giỏ hàng", WHITE)], size=56,
         segs=[(25.5, 29.8, "bottom-left")]),
]

# Zoom-in cảnh 1 (nhân vật cúi nhìn giày): 1.0 -> 1.05 trong 4.0s–6.0s, rồi giữ 1.05 tới hết cảnh 1
ZOOM_T0, ZOOM_T1, ZOOM_TO = 4.0, 6.0, 1.05
ZOOM_ORIGIN_Y = 0.60  # tâm zoom hơi thấp (hướng xuống đôi giày)

# Nhạc nền: tắt 0–3.5s, fade-in nhanh tại 3.5s, giữ 12% (≈ -18 dB so với thoại), fade-out 28.5–30s
BGM_START, BGM_FADEIN, BGM_LEVEL, BGM_FADEOUT_START = 3.5, 0.4, 0.12, 28.5

FADE = 0.2  # fade-in/out của chữ (giây)
DISSOLVE = 0.15  # cross-dissolve cảnh 1 -> 2 khi bật --dissolve


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


# ----------------------------------------------------------------------------
# Render chữ bằng Pillow (raqm) -> PNG trong suốt: dấu tiếng Việt chuẩn, không phụ thuộc drawtext
# ----------------------------------------------------------------------------
def render_text_png(parts, size, max_w, path, font_path):
    def make_font(sz):
        try:
            return ImageFont.truetype(font_path, sz, layout_engine=ImageFont.Layout.RAQM)
        except Exception:  # Pillow không có libraqm vẫn chạy được (tiếng Việt dựng sẵn vẫn đúng dấu)
            return ImageFont.truetype(font_path, sz)

    padx, pady, radius = 0.5, 0.26, 16
    while True:  # tự giảm cỡ chữ để nằm gọn 1 dòng trong vùng an toàn
        f = make_font(size)
        tw = sum(f.getlength(t) for t, _ in parts)
        if tw + 2 * padx * size <= max_w or size <= 30:
            break
        size -= 2
    asc, desc = f.getmetrics()
    px, py = int(padx * size), int(pady * size)
    bw, bh = int(tw) + 2 * px, asc + desc + 2 * py
    sh = 14  # chừa chỗ bóng đổ
    img = Image.new("RGBA", (bw + 2 * sh, bh + 2 * sh), (0, 0, 0, 0))
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([sh, sh + 4, sh + bw, sh + bh + 4], radius, fill=(0, 0, 0, 90))
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(7)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([sh, sh, sh + bw, sh + bh], radius, fill=(0, 0, 0, 140))  # rgba(0,0,0,0.55)
    x = sh + px
    for text, color in parts:
        d.text((x, sh + py), text, font=f, fill=color,
               stroke_width=max(1, size // 28), stroke_fill=(0, 0, 0, 220))  # viền đen nhẹ
        x += f.getlength(text)
    img.save(path)
    return img.size, sh


def place(pos, size, sh):
    """Tọa độ góc trên-trái của PNG (đã trừ phần bóng sh) theo vị trí mong muốn trong safe zone."""
    w, h = size
    if pos == "top-center":
        return (W - w) // 2, SAFE_TOP - sh
    if pos == "top-left":
        return SAFE_LEFT - sh, SAFE_TOP - sh
    if pos == "bottom-left":
        return SAFE_LEFT - sh, H - SAFE_BOTTOM - h + sh
    x, y = pos
    if x == "center":
        x = (W - w) // 2
    else:
        x -= sh
    return x, y - sh


# ----------------------------------------------------------------------------
# Âm thanh: đo loudness từng clip -> gain tuyến tính về -14 LUFS (giữ nguyên động/thoại gốc)
# ----------------------------------------------------------------------------
def measure_lufs(path, dur=SCENE_DUR):
    out = subprocess.run(["ffmpeg", "-hide_banner", "-t", str(dur), "-i", path, "-af",
                          "loudnorm=I=-14:TP=-1:LRA=11:print_format=json", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    j = json.loads(out[out.rfind("{"):out.rfind("}") + 1])
    return float(j["input_i"])


def has_audio(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries",
                          "stream=index", "-of", "csv=p=0", path], capture_output=True, text=True).stdout
    return bool(out.strip())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--scene1", default=SCENE1)
    ap.add_argument("--scene2", default=SCENE2)
    ap.add_argument("--scene3", default=SCENE3)
    ap.add_argument("--bgm", default=BGM, help="nhạc nền (bỏ qua nếu không tồn tại)")
    ap.add_argument("--no-bgm", action="store_true", help="không dùng nhạc nền")
    ap.add_argument("--font", default=FONT, help="file .ttf hỗ trợ tiếng Việt")
    ap.add_argument("--dissolve", action="store_true", help="cross-dissolve 0.15s cảnh 1->2 (mặc định hard cut)")
    ap.add_argument("-o", "--output", default=OUTPUT)
    a = ap.parse_args()

    for p in (a.scene1, a.scene2, a.scene3, a.font):
        if not os.path.isfile(p):
            sys.exit(f"Không tìm thấy file: {p}")
    if not shutil.which("ffmpeg"):
        sys.exit("Cần cài ffmpeg")
    use_bgm = (not a.no_bgm) and os.path.isfile(a.bgm)
    scenes = [a.scene1, a.scene2, a.scene3]
    tmp = tempfile.mkdtemp(prefix="sothing_")

    # ---------------- 1. Chữ -> PNG ----------------
    overlays = []  # (png, x, y, t0, t1, fade_in, fade_out)
    for i, t in enumerate(TEXTS):
        png = os.path.join(tmp, f"text{i}.png")
        size, sh = render_text_png(t["parts"], t["size"], W - SAFE_LEFT - SAFE_RIGHT, png, a.font)
        segs = t["segs"]
        for k, (t0, t1, pos) in enumerate(segs):
            x, y = place(pos, size, sh)
            overlays.append((png, x, y, t0, t1, k == 0, k == len(segs) - 1))

    # ---------------- 2. Gain âm thanh từng cảnh ----------------
    gains = []
    for s in scenes:
        if has_audio(s):
            lufs = measure_lufs(s)
            gains.append(TARGET_LUFS - lufs)
            print(f"  {os.path.basename(s)}: {lufs:.1f} LUFS -> gain {TARGET_LUFS - lufs:+.1f} dB")
        else:
            gains.append(None)

    # ---------------- 3. filter_complex ----------------
    inputs = []
    for s in scenes:
        inputs += ["-i", s]
    n_in = 3
    bgm_idx = None
    if use_bgm:
        bgm_idx = n_in
        inputs += ["-stream_loop", "-1", "-i", a.bgm]  # lặp nếu nhạc ngắn hơn 30s
        n_in += 1
    ov_idx = []
    for png, x, y, t0, t1, *_ in overlays:
        ov_idx.append(n_in)
        # ảnh tĩnh chỉ lặp đúng thời lượng hiển thị (render nhanh hơn), dời tới t0 bằng setpts bên dưới
        inputs += ["-loop", "1", "-framerate", str(FPS), "-t", f"{t1 - t0 + 0.1:.3f}", "-i", png]
        n_in += 1

    f = []
    # Video từng cảnh: 30fps, đúng 10s, 1080x1920 (nguồn 9:16 -> scale thẳng, không crop / không lật)
    for i in range(3):
        f.append(f"[{i}:v]fps={FPS},trim=0:{SCENE_DUR},setpts=PTS-STARTPTS,"
                 f"scale={W}:{H}:flags=lanczos,setsar=1,format=yuv420p[v{i}]")
    # Zoom cảnh 1: scale theo thời gian rồi crop lại 1080x1920 (ease in-out)
    p = f"clip((t-{ZOOM_T0})/{ZOOM_T1 - ZOOM_T0},0,1)"
    z = f"(1+{ZOOM_TO - 1}*(3*pow({p},2)-2*pow({p},3)))"
    f.append(f"[v0]scale=w='trunc({W}*{z}/2)*2':h='trunc({H}*{z}/2)*2':eval=frame:flags=bicubic,"
             f"crop={W}:{H}:x='(iw-{W})/2':y='(ih-{H})*{ZOOM_ORIGIN_Y}'[v0z]")
    if a.dissolve:
        # Dissolve căn giữa mốc 10.0s, giữ tổng 30s và giữ khớp hình-tiếng cảnh 2:
        # cảnh 1 kéo thêm d/2 (giữ khung cuối), cảnh 2 thêm d/2 khung đầu ở phía trước.
        h2 = DISSOLVE / 2
        f.append(f"[v0z]tpad=stop_mode=clone:stop_duration={h2}[v0p]")
        f.append(f"[v1]tpad=start_mode=clone:start_duration={h2}[v1p]")
        f.append(f"[v0p][v1p]xfade=transition=fade:duration={DISSOLVE}:offset={SCENE_DUR - h2}[v01]")
        f.append(f"[v01][v2]concat=n=2:v=1:a=0[vcat]")
    else:
        f.append(f"[v0z][v1][v2]concat=n=3:v=1:a=0[vcat]")  # hard cut 10s và 20s

    # Chữ: fade alpha + chỉ hiện trong khoảng thời gian
    last = "vcat"
    for k, ((png, x, y, t0, t1, fin, fout), idx) in enumerate(zip(overlays, ov_idx)):
        fades = []
        if fin:
            fades.append(f"fade=t=in:st={t0}:d={FADE}:alpha=1")
        if fout:
            fades.append(f"fade=t=out:st={t1 - FADE}:d={FADE}:alpha=1")
        chain = ",".join(["format=rgba", f"setpts=PTS-STARTPTS+{t0}/TB"] + fades)
        f.append(f"[{idx}:v]{chain}[t{k}]")
        f.append(f"[{last}][t{k}]overlay=x={x}:y={y}:enable='between(t,{t0},{t1 - 0.001})':"
                 f"eof_action=pass:format=auto[o{k}]")
        last = f"o{k}"
    f.append(f"[{last}]format=yuv420p,trim=0:{TOTAL},setpts=PTS-STARTPTS[vout]")

    # Âm thanh: mỗi cảnh cắt đúng 10.000s, gain về -14 LUFS, ghép hard cut
    for i in range(3):
        if gains[i] is None:
            f.append(f"anullsrc=r={AUDIO_SR}:cl=stereo,atrim=0:{SCENE_DUR}[a{i}]")
        else:
            f.append(f"[{i}:a]aresample={AUDIO_SR},aformat=channel_layouts=stereo,"
                     f"atrim=0:{SCENE_DUR},asetpts=PTS-STARTPTS,apad=whole_dur={SCENE_DUR},"
                     f"volume={gains[i]:.2f}dB[a{i}]")
    f.append("[a0][a1][a2]concat=n=3:v=0:a=1[voice]")
    if use_bgm:
        # đưa nhạc về -14 LUFS rồi nhân 12% (≈ -18 dB dưới thoại); 0–3.5s tắt; fade-out 28.5–30s
        bl = measure_lufs(a.bgm, TOTAL)
        vol = (f"if(lt(t,{BGM_START}),0,"
               f"if(lt(t,{BGM_START + BGM_FADEIN}),{BGM_LEVEL}*(t-{BGM_START})/{BGM_FADEIN},"
               f"if(lt(t,{BGM_FADEOUT_START}),{BGM_LEVEL},"
               f"{BGM_LEVEL}*max(0,({TOTAL}-t)/{TOTAL - BGM_FADEOUT_START}))))")
        f.append(f"[{bgm_idx}:a]aresample={AUDIO_SR},aformat=channel_layouts=stereo,atrim=0:{TOTAL},"
                 f"asetpts=PTS-STARTPTS,volume={TARGET_LUFS - bl:.2f}dB,volume='{vol}':eval=frame[bgm]")
        f.append("[voice][bgm]amix=inputs=2:duration=first:normalize=0[mix]")
        mix = "mix"
    else:
        mix = "voice"
    # limiter chỉ chặn đỉnh (true-peak ~ -1 dBFS), không nén thoại
    # latency=1: bù độ trễ lookahead của limiter -> tiếng khớp hình 0 ms; apad+atrim: đủ đúng 30.000s
    f.append(f"[{mix}]alimiter=limit=0.89:attack=5:release=50:level=disabled:latency=1,"
             f"apad=whole_dur={TOTAL},atrim=0:{TOTAL}[aout]")

    cmd = (["ffmpeg", "-hide_banner", "-loglevel", "error", "-stats", "-y"] + inputs +
           ["-filter_complex", ";".join(f), "-map", "[vout]", "-map", "[aout]",
            "-r", str(FPS), "-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-crf", "18",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", str(AUDIO_SR), "-ac", "2",
            "-t", str(TOTAL), "-movflags", "+faststart", a.output])
    print("Đang render…  (nhạc nền: %s, chuyển cảnh 1->2: %s)" %
          (os.path.basename(a.bgm) if use_bgm else "không", "dissolve 0.15s" if a.dissolve else "hard cut"))
    run(cmd)
    shutil.rmtree(tmp, ignore_errors=True)
    print("Xong:", a.output)


if __name__ == "__main__":
    main()
