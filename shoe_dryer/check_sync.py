"""Kiểm tra khớp âm-hình của final_20s_tiktok.mp4 so với clip gốc tại các mốc."""
import subprocess, numpy as np
SR = 16000
def audio(p, ss, t):
    r = subprocess.run(["ffmpeg","-v","error","-ss",str(ss),"-i",p,"-t",str(t),"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True).stdout
    return np.frombuffer(r, np.float32)
def frame(p, idx, fps=24):
    r = subprocess.run(["ffmpeg","-v","error","-i",p,"-vf",f"select=eq(n\\,{idx}),scale=270:480","-vsync","0","-frames:v","1","-f","rawvideo","-pix_fmt","gray","-"],capture_output=True).stdout
    return np.frombuffer(r, np.uint8).reshape(480,270).astype(float)
F="final_20s_tiktok.mp4"
# mốc final -> (file gốc, thời điểm trong gốc). Cửa sổ audio đặt quanh mốc, chứa thoại.
marks = [("0:00", 0.0, "clip1.mp4", 0.0, 0.6, 2.0),
         ("0:04", 4.0, "clip1.mp4", 4.0, 3.0, 2.4),
         ("0:10", 10.0, "clip2.mp4", 0.0, 0.6, 2.0),
         ("0:13", 13.0, "clip2.mp4", 3.0, 3.8, 1.5),
         ("0:20", 19.958, "clip2.mp4", 9.958, 8.0, 1.5)]
mask = np.zeros((480,270), bool); mask[400:470, 160:260] = True  # vùng không có chữ (góc dưới phải)
for name, tf, src, ts, a0, al in marks:
    off = tf - ts
    fa, sa = audio(F, a0+off, al), audio(src, a0, al)
    n = min(len(fa), len(sa)); fa, sa = fa[:n], sa[:n]
    lags = range(-480, 481, 4)  # ±30ms
    c = [np.dot(fa[max(0,l):n+min(0,l)], sa[max(0,-l):n-max(0,l)]) for l in lags]
    lag_ms = list(lags)[int(np.argmax(c))] / SR * 1000
    corr = np.corrcoef(fa, sa)[0,1]
    fi = int(round(tf*24)); si = int(round(ts*24))
    ff = frame(F, fi)
    errs = {d: np.abs(ff - frame(src, si+d))[mask].mean() for d in (-1,0,1) if si+d >= 0 and si+d < 240}
    best = min(errs, key=errs.get)
    print(f"{name}: audio lệch {lag_ms:+.1f} ms (tương quan {corr:.2f}) | frame final #{fi} khớp frame gốc {src}#{si+best} (lệch {best:+d} frame) sai số {errs[best]:.2f}")
