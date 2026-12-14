#!/usr/bin/env python3
"""Synthesize a cinematic SFX/music-bed track aligned to the final timeline."""
import sys
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile

SR = 48000
rng = np.random.default_rng(3)
TOTAL = float(sys.argv[1])          # total output duration (s)
FILM0 = float(sys.argv[2])          # where film starts in final timeline
OUTRO0 = float(sys.argv[3])         # where outro starts
N = int(TOTAL * SR) + SR
track = np.zeros((N, 2), np.float32)

def tt(d): return np.arange(int(d * SR)) / SR
def db(x): return 10 ** (x / 20)
def lp(x, f, o=4): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x, axis=0)

def ir(decay, length, bright=6000):
    t = tt(length)
    l = rng.normal(0, 1, len(t)) * np.exp(-t / decay)
    r = rng.normal(0, 1, len(t)) * np.exp(-t / decay)
    st = lp(np.stack([l, r], 1), bright)
    return st / np.sqrt((st ** 2).sum(0))

IR_HALL = ir(0.9, 3.5, 5000)
IR_FAR = ir(1.4, 4.5, 1800)

def reverb(mono, irr, wet=0.5):
    out = np.stack([fftconvolve(mono, irr[:, 0]), fftconvolve(mono, irr[:, 1])], 1)
    dry = np.zeros_like(out); dry[:len(mono), 0] = mono; dry[:len(mono), 1] = mono
    return dry * (1 - wet) + out * wet

def place(st, at, gain_db=0.0):
    i = int(at * SR)
    st = st * db(gain_db)
    j = min(N, i + len(st))
    track[i:j] += st[:j - i]

def norm(x): return x / (np.abs(x).max() + 1e-9)

# ---------- sound designs ----------
def boom(dist=0.0):
    """dist 0 = close impact, 1 = far away rumble."""
    d = 3.5 + 2 * dist
    t = tt(d)
    f = 55 * np.exp(-t * 1.2) + 28
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * (1.3 - 0.5 * dist))
    n = rng.normal(0, 1, len(t))
    crack = hp(n, 300) * np.exp(-t * 18) * (0.5 * (1 - dist))
    body = lp(n, 600 - 380 * dist) * np.exp(-t * (2.2 - dist)) * 1.6
    rum = lp(n, 120) * np.exp(-t * 0.7) * 2.5
    att = np.minimum(1, t / (0.004 + 0.08 * dist))
    x = (sub * 0.9 + crack + body + rum) * att
    x = lp(x, 4000 - 3000 * dist)
    return norm(reverb(norm(x), IR_FAR if dist > 0.4 else IR_HALL, 0.35 + 0.3 * dist))

def whistle(d=3.0):
    t = tt(d)
    f = 1500 - 900 * (t / d) ** 1.3
    vib = 1 + 0.004 * np.sin(2 * np.pi * 6 * t)
    x = np.sin(2 * np.pi * np.cumsum(f * vib) / SR)
    x += 0.25 * bp(rng.normal(0, 1, len(t)), 900, 2500)
    env = np.minimum(1, t / 0.8) * (0.3 + 0.7 * t / d)
    return norm(reverb(x * env, IR_FAR, 0.4))

def siren(d=14.0):
    t = tt(d)
    f = 330 + 330 * (0.5 - 0.5 * np.cos(2 * np.pi * t / 7.0))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.25 * np.sin(3 * ph) + 0.12 * np.sin(5 * ph)
    x = bp(x, 250, 2200)
    env = np.minimum(1, t / 2.5) * np.minimum(1, (d - t) / 3.0)
    return norm(reverb(x * env, IR_FAR, 0.65))

def flak(d=5.0, rate=7.0):
    """Distant anti-aircraft gun bursts."""
    out = np.zeros(int((d + 1) * SR))
    k = 0.0
    while k < d:
        i = int(k * SR); t = tt(0.25)
        p = lp(rng.normal(0, 1, len(t)), 900) * np.exp(-t * 28) + np.sin(2 * np.pi * 70 * t) * np.exp(-t * 20)
        out[i:i + len(p)] += p * rng.uniform(0.5, 1.0)
        k += 1 / rate * rng.uniform(0.7, 1.4)
        if rng.random() < 0.15: k += rng.uniform(0.3, 0.7)
    return norm(reverb(out, IR_FAR, 0.55))

def chime(f0=1318.5, d=4.0):
    t = tt(d)
    x = np.zeros_like(t)
    for ratio, amp, dec in [(1, 1, 2.2), (2.76, 0.5, 3.5), (5.4, 0.25, 6), (8.93, 0.12, 9), (2.0, 0.3, 2.8)]:
        x += amp * np.sin(2 * np.pi * f0 * ratio * t + rng.uniform(0, 6)) * np.exp(-t * dec)
    x *= np.minimum(1, t / 0.002)
    return norm(reverb(x, IR_HALL, 0.45))

def sparkle(d=1.6):
    out = np.zeros(int((d + 7) * SR))
    for f in [2637, 3136, 3520, 3951, 4699]:
        c = chime(f, 2.0)[:, 0]
        i = int(rng.uniform(0, d) * SR)
        out[i:i + len(c)] += c * rng.uniform(0.3, 0.7)
    return norm(reverb(out, IR_HALL, 0.5))

def whoosh(d=1.6, peak=0.6):
    t = tt(d)
    n = rng.normal(0, 1, len(t))
    # sweeping band: crossfade between filtered versions
    lo, mid, hi = bp(n, 150, 600), bp(n, 500, 2000), bp(n, 1500, 6000)
    p = t / d
    w = np.clip(1 - np.abs(p - peak) / peak, 0, 1) if True else None
    sweep = np.interp(p, [0, peak, 1], [0, 1, 0.3])
    x = lo * (1 - sweep) + mid * sweep * 0.8 + hi * sweep ** 2 * 0.5
    env = np.where(p < peak, (p / peak) ** 2, np.exp(-(p - peak) * 9))
    x *= env
    pan = np.interp(p, [0, 1], [-0.6, 0.6])
    st = np.stack([x * (1 - pan) / 2, x * (1 + pan) / 2], 1)
    return norm(st)

def riser(d=2.5):
    t = tt(d)
    f = 120 * 2 ** (3 * t / d)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.4 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR)
    n = hp(rng.normal(0, 1, len(t)), 2000) * 0.5
    env = (t / d) ** 2.5
    return norm(reverb((tone * 0.6 + n) * env, IR_HALL, 0.4))

def pad(d, notes, fade_in=2.0, fade_out=2.0):
    t = tt(d)
    st = np.zeros((len(t), 2))
    for f in notes:
        for det, side in [(-0.12, 0), (0.12, 1), (0.0, 0), (0.05, 1)]:
            ff = f * 2 ** (det / 12)
            ph = 2 * np.pi * ff * t + rng.uniform(0, 6)
            w = sum(np.sin(ph * k) / k for k in range(1, 9))  # soft saw
            st[:, side] += w
    st = lp(st, 900)
    st *= (0.85 + 0.15 * np.sin(2 * np.pi * 0.15 * t))[:, None]
    env = np.minimum(1, t / fade_in) * np.minimum(1, np.maximum(0, d - t) / fade_out)
    st *= env[:, None]
    return norm(st)

def mono(x): return np.stack([x, x], 1) if x.ndim == 1 else x

# ---------- INTRO (0 .. FILM0) ----------
place(pad(FILM0 + 2.5, [55, 82.4, 110, 130.8, 164.8], 2.5, 2.5), 0.0, -17)   # A minor drone
for k, at in enumerate([0.7, 1.25, 1.8]):                                   # marbles appear
    place(mono(chime([1318.5, 1567.98, 1975.5][k], 3.5)), at, -19)
place(mono(sparkle(1.5)), 0.6, -26)
place(boom(0.15), 2.35, -9)                                                 # title impact
place(riser(2.6), FILM0 - 2.5, -20)
place(whoosh(1.4, 0.6), FILM0 - 0.85, -15)                                  # transition

# ---------- FILM ----------
sys.path.insert(0, '/tmp/claude-0/s/710408272720/scratchpad/work')
from remap import T
def F(t): return FILM0 + T(t)
# Part 1 – bombers over Hanoi (film 1:39-2:00)
place(whistle(3.2), F(101.8), -20)
place(boom(0.25), F(105.0), -9)
place(boom(0.7), F(107.6), -14)
place(boom(0.9), F(111.5), -16)
place(boom(1.0), F(115.5), -19)
place(mono(chime(1567.98, 4)), F(131.5), -22)                              # green marble glows
place(mono(sparkle(1.2)), F(132.0), -28)
# Part 2 – "suddenly the sky turns to fire and smoke" (offset 138.733)
P2 = 138.733
place(siren(15.0), F(P2 + 27.0), -24)
place(boom(0.8), F(P2 + 31.5), -15)
place(boom(0.6), F(P2 + 35.0), -14)
place(boom(0.95), F(P2 + 40.0), -18)
# Part 3 – Long Bien bridge, AA guns, explosions (offset 277.467)
P3 = 277.467
place(mono(chime(1318.5, 4)), F(P3 + 8.6), -23)                            # marble in eyes
place(whoosh(1.2, 0.55), F(P3 + 11.0), -22)
place(mono(flak(6.0, 7)), F(P3 + 57.0), -19)
place(boom(0.75), F(P3 + 60.5), -15)
place(boom(0.85), F(P3 + 66.0), -17)
place(mono(flak(4.0, 6)), F(P3 + 68.0), -21)
place(boom(0.2), F(P3 + 77.6), -10)                                        # fireball on screen
place(boom(0.8), F(P3 + 82.0), -16)
# Part 4 – battle climax, B-52 shot down (offset 416.2)
P4 = 416.2
place(boom(0.7), F(P4 + 13.0), -15)
place(boom(0.5), F(P4 + 18.5), -14)
place(mono(flak(5.0, 8)), F(P4 + 21.0), -20)
place(boom(0.3), F(P4 + 27.5), -11)
place(boom(0.6), F(P4 + 33.0), -14)
place(whistle(2.2), F(P4 + 39.0), -22)
place(boom(0.1), F(P4 + 41.8), -8)                                         # bomber explodes
place(boom(0.9), F(P4 + 45.5), -17)
place(mono(chime(1318.5, 4)), F(P4 + 77.8), -21)                           # marble shines again
place(mono(sparkle(2.0)), F(P4 + 78.3), -25)
place(mono(chime(1975.5, 4)), F(P4 + 86.5), -23)                           # three marbles
place(pad(18.0, [65.4, 98.0, 130.8, 164.8, 196.0], 5, 4), F(P4 + 78.0), -27)  # hopeful C-major swell

# ---------- OUTRO ----------
place(whoosh(1.6, 0.6), OUTRO0 - 0.4, -19)
place(pad(TOTAL - OUTRO0 + 0.5, [43.65, 65.4, 87.3, 130.8, 174.6, 220.0], 2.0, 2.5), OUTRO0 - 0.5, -18)  # F major
for k, at in enumerate([1.2, 1.5, 1.8]):
    place(mono(chime([1046.5, 1318.5, 1567.98][k], 4)), OUTRO0 + at, -20)
place(boom(0.6), OUTRO0 + 1.6, -17)
place(mono(chime(1046.5, 5)), OUTRO0 + 5.7, -21)

track = track[:int(TOTAL * SR)]
fade = int(1.0 * SR)
track[-fade:] *= np.linspace(1, 0, fade)[:, None]
peak = np.abs(track).max()
print('peak dBFS', 20 * np.log10(peak))
if peak > 0.95: track *= 0.95 / peak
wavfile.write(sys.argv[4], SR, track.astype(np.float32))
