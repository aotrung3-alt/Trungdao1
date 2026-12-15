#!/usr/bin/env python3
"""Tự tổng hợp bgm.mp3 (lo-fi nhẹ 30s), click.mp3, pop.mp3 vào public/ (không bản quyền).
Chạy: python3 scripts/make_sfx.py  (cần numpy, scipy, ffmpeg)"""
import os, subprocess, numpy as np
from scipy import signal
from scipy.io import wavfile
SR = 48000
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
rng = np.random.default_rng(11)
def midi(m): return 440 * 2 ** ((m - 69) / 12)
def save(name, x, peak_db=-1.0):
    x = x / (np.max(np.abs(x)) + 1e-9) * 10 ** (peak_db / 20)
    wav = os.path.join(OUT, name + ".wav")
    wavfile.write(wav, SR, x.astype(np.float32))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "192k",
                    os.path.join(OUT, name + ".mp3")], check=True)
    os.remove(wav)

def bgm(dur=30.0):
    n = int(dur * SR); t = np.arange(n) / SR
    L = np.zeros(n); R = np.zeros(n)
    beat = 60 / 80; bar = 4 * beat
    prog = [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]]  # Dm9 G7 Cmaj7 Am7
    bass = [38, 31, 36, 33]
    t0, k = 0.0, 0
    while t0 < dur:
        ch = prog[k % 4]; i0 = int(t0 * SR); ln = min(int((bar + 1.2) * SR), n - i0); tt = np.arange(ln) / SR
        env = np.minimum(tt / 0.05, 1) * np.exp(-tt * 0.9)
        for j, m in enumerate(ch):  # Rhodes-ish chord, hơi strum
            d = int(j * 0.018 * SR); f = midi(m); tj = tt[:ln - d]
            w = np.sin(2 * np.pi * f * tj + 0.8 * np.sin(2 * np.pi * f * tj) * np.exp(-tj * 5)) * env[:ln - d] * 0.06
            L[i0 + d:i0 + ln] += w * (0.6 if j % 2 else 0.4); R[i0 + d:i0 + ln] += w * (0.4 if j % 2 else 0.6)
        wb = np.sin(2 * np.pi * midi(bass[k % 4]) * tt) * np.exp(-tt * 0.8) * 0.2
        L[i0:i0 + ln] += wb; R[i0:i0 + ln] += wb
        for b in range(4):  # kick mềm + hat lo-fi
            tb = t0 + b * beat
            if tb >= dur: break
            j0 = int(tb * SR); m = min(int(0.3 * SR), n - j0); tk = np.arange(m) / SR
            if b in (0, 2):
                kk = np.sin(2 * np.pi * np.cumsum(50 + 60 * np.exp(-tk * 30)) / SR) * np.exp(-tk * 9) * 0.35
                L[j0:j0 + m] += kk; R[j0:j0 + m] += kk
            else:
                sn = rng.standard_normal(m) * np.exp(-tk * 22) * 0.06
                L[j0:j0 + m] += sn; R[j0:j0 + m] += sn
            for h in (0.5,):
                j1 = int((tb + h * beat) * SR); m2 = min(int(0.05 * SR), n - j1)
                if m2 > 0:
                    hh = rng.standard_normal(m2) * np.exp(-np.arange(m2) / SR * 80) * 0.03
                    L[j1:j1 + m2] += hh; R[j1:j1 + m2] += hh
        t0 += bar; k += 1
    x = np.stack([L, R], 1)
    b, a = signal.butter(2, 5500 / (SR / 2), "low"); x = signal.lfilter(b, a, x, axis=0)  # lo-fi
    x += rng.standard_normal(x.shape) * 0.002  # vinyl hiss nhẹ
    x *= (np.clip(t / 0.5, 0, 1) * np.clip((dur - t) / 1.0, 0, 1))[:, None]
    return x

def click():
    t = np.arange(int(0.06 * SR)) / SR
    w = (rng.standard_normal(len(t)) * np.exp(-t * 400) * 0.6 + np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 120))
    b, a = signal.butter(2, 900 / (SR / 2), "high"); w = signal.lfilter(b, a, w)
    return np.stack([w, w], 1)

def pop():
    t = np.arange(int(0.16 * SR)) / SR
    w = np.sin(2 * np.pi * np.cumsum(420 + 950 * np.exp(-t * 40)) / SR) * np.exp(-t * 32) * (1 - np.exp(-t * 2000))
    return np.stack([w, w], 1)

os.makedirs(OUT, exist_ok=True)
save("bgm", bgm(), -3.0); save("click", click()); save("pop", pop())
print("OK: public/bgm.mp3, click.mp3, pop.mp3")
