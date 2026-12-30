"""Nhạc nền lo-fi/tech tự tổng hợp + SFX + ducking -> audio/mix.m4a, src/env.js (khẩu hình MC)"""
import json, pathlib, subprocess
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
R = pathlib.Path(__file__).resolve().parent.parent; SR = 48000; rng = np.random.default_rng(7)
subprocess.run(['node', R/'scripts/4_render.mjs', '--events', '1'], check=True)
ev = json.load(open(R/'audio/sfx.json')); N = int(ev['dur']*SR)
v = sf.read(R/'audio/voice.wav', dtype='float32')[0]; v = np.pad(v, (0, max(0, N-len(v))))[:N]
f = lambda x, lo=None, hi=None, o=2: sosfilt(butter(o, [lo, hi] if lo and hi else (lo or hi), 'bandpass' if lo and hi else 'highpass' if lo else 'lowpass', fs=SR, output='sos'), x)
ti = lambda d: np.arange(int(d*SR))/SR
env = lambda d, a, k: np.minimum(ti(d)/a, 1)*np.exp(-ti(d)*k)
sw = lambda d, f0, f1, k: np.sin(2*np.pi*np.cumsum(f1+(f0-f1)*np.exp(-ti(d)*k))/SR)
nz = lambda d: rng.standard_normal(int(d*SR))
def add(b, x, t, g=1.):
    i = int(t*SR); j = min(len(b), i+len(x))
    if j > i >= 0: b[i:j] += x[:j-i]*g
# --- nhạc 92 BPM, Am7–Fmaj7–Cmaj7–G6
bpm = 92; bt = 60/bpm; mus = np.zeros(N+SR*4)
kick = sw(.35, 130, 46, 28)*env(.35, .002, 11); sn = f(nz(.22), 900, 6500)*env(.22, .001, 22)*.6+sw(.22, 240, 180, 20)*env(.22, .001, 28)*.4
hat = f(nz(.06), 7000)*env(.06, .001, 70); sh = f(nz(.09), 5000)*env(.09, .03, 40)
hz = lambda m: 440*2**((m-69)/12)
def rhodes(m, d): t = ti(d); return (np.sin(2*np.pi*hz(m)*t+1.1*np.exp(-t*5)*np.sin(2*np.pi*hz(m)*t))+.25*np.sin(4*np.pi*hz(m)*t)*np.exp(-t*4))*env(d, .008, 1.4)
def pluck(m): t = ti(.4); return np.sin(2*np.pi*hz(m)*t+2.2*np.exp(-t*18)*np.sin(2*np.pi*hz(m)*2*t))*env(.4, .003, 9)
CH = [([57, 60, 64, 67], 33), ([53, 57, 60, 64], 29), ([48, 55, 59, 64], 36), ([50, 55, 59, 62], 31)]
bar = 0
while bar*4*bt < ev['dur']:
    t0 = bar*4*bt; ch, bs = CH[bar % 4]; full = bar >= 1; brk = bar % 16 == 15
    for m in ch:
        add(mus, rhodes(m, 2.6), t0+rng.random()*.012, .11); add(mus, rhodes(m, 1.2), t0+2.5*bt, .07)
    if full:
        for b in (0, 1.5, 2.75): add(mus, np.sin(2*np.pi*hz(bs+12)*ti(bt*.9))*env(bt*.9, .006, 3.2), t0+b*bt, .3)
        for b in ((0,) if brk else (0, 1.75, 2.5)): add(mus, kick, t0+b*bt, .62)
        for b in (1, 3): add(mus, sn, t0+b*bt, .30)
        for i in range(8): add(mus, hat if i % 2 == 0 else sh, t0+(i*.5+(.07 if i % 2 else 0))*bt, .10 if i % 2 == 0 else .08)
        if bar % 4 >= 2:
            for i, m in enumerate([ch[3], ch[1]+12, ch[2]+12]): add(mus, pluck(m+12), t0+(1.5+i*.75)*bt, .06)
    bar += 1
mus = f(mus[:N], hi=9500)
# --- SFX
def boom(): return sw(1.3, 150, 34, 9)*env(1.3, .002, 3.4)+f(nz(1.3), hi=700)*env(1.3, .002, 7)*.8+f(nz(1.3), 1500, 6000)*env(1.3, .001, 26)*.35
def whoosh(): d = .5; t = ti(d); return (f(nz(d), 500, 2400)*np.exp(-((t-.22)/.09)**2)+f(nz(d), 2500, 8000)*np.exp(-((t-.25)/.06)**2)*.5)*.9
def pop(): return sw(.1, 380, 980, 40)*env(.1, .003, 34)*.8
def stmp(): return sw(.4, 190, 52, 24)*env(.4, .001, 11)*1.1+f(nz(.4), 300, 3500)*env(.4, .001, 32)
def thud(): return sw(.3, 160, 60, 20)*env(.3, .002, 14)
def ding(): t = ti(1.); return sum(np.sin(2*np.pi*h*t)*np.exp(-t*k)*g for h, k, g in ((1318, 5, .3), (1976, 6, .22), (2637, 9, .1)))
def cnt():
    b = np.zeros(int(.75*SR))
    for i in range(14): add(b, np.sin(2*np.pi*(1500+i*45)*ti(.018))*env(.018, .001, 120), i*.045+.0008*i*i*.5, .5)
    return b
def rise(): d = .9; t = ti(d); return (np.sin(2*np.pi*np.cumsum(260+620*(t/d)**2)/SR)*.25+f(nz(d), 1500, 6000)*.15)*np.sin(np.pi*t/d)
def splash(): return f(nz(.8), 700, 5000)*env(.8, .05, 6)*.6
def beep(): return np.concatenate([np.sin(2*np.pi*1760*ti(.07))*.4, np.zeros(int(.04*SR)), np.sin(2*np.pi*2350*ti(.12))*.4])
def buzz(): t = ti(.42); return np.tanh(3*np.sin(2*np.pi*140*t))*.3*(np.sin(2*np.pi*4.8*t) > -.3)*env(.42, .004, 1)
S = dict(boom=boom, whoosh=whoosh, pop=pop, stamp=stmp, thud=thud, ding=ding, count=cnt, rise=rise, splash=splash, beep=beep, buzz=buzz)
fx = np.zeros(N)
for t, k, g in ev['sfx']: x = S[k](); add(fx, x/np.abs(x).max(), t, g*.30)
# --- mix: giọng -> chuẩn, nhạc thấp hơn giọng ~19 dB + duck
rms = lambda x: np.sqrt(np.mean(x[np.abs(x) > .01]**2)); v = f(v, lo=75); v = v+.16*f(v, 2500, 6000)
e = np.sqrt(np.maximum(sosfilt(butter(1, 6, fs=SR, output='sos'), v**2), 0)); duck = 1-.35*np.clip(e/(rms(v)*.6), 0, 1)
db = 10**(-19/20)
mus = mus/rms(mus)*rms(v)*db*1.15*duck
fi = np.ones(N); n = int(1.4*SR); fi[-n:] = np.linspace(1, 0, n)
mix = (v+mus+fx)*np.where(np.arange(N) > N-n, fi, 1)
act = e > rms(v)*.3; print('nhạc/giọng khi đang nói: %.1f dB' % (20*np.log10(np.sqrt(np.mean(mus[act]**2))/np.sqrt(np.mean(v[act]**2)))))
sf.write(R/'audio/tmp/mix.wav', np.stack([mix, mix], 1)*.7, SR, subtype='FLOAT')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', R/'audio/tmp/mix.wav', '-af', 'acompressor=threshold=-16dB:ratio=2.5:attack=8:release=120,loudnorm=I=-14:TP=-1.2:LRA=9', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', R/'audio/mix.m4a'], check=True)
w = SR//30; F = N//w+1; q = np.array([np.sqrt(np.mean(v[i*w:(i+1)*w]**2)) if i*w < N else 0 for i in range(F)])
q = np.clip((q-.012)/(np.percentile(q, 93)), 0, 1)**.7; q = np.convolve(q, [.2, .6, .2], 'same')
open(R/'src/env.js', 'w').write('window.VOICE_ENV='+json.dumps([round(float(x), 2) for x in q])+';\n')
