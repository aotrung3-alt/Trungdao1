"""Chọn take tốt nhất + cắt lặng + nhấn nhá theo direction.json + forced-alignment (MMS CTC) -> audio/voice.wav, src/timeline.js
  python scripts/2_align.py [--rate 6.4] [--range 1.22] [--fa /opt/fa]   (thư mục fa chứa m.onnx + vocab.json)"""
import argparse, json, pathlib, re, subprocess, unicodedata, glob
import numpy as np, soundfile as sf, onnxruntime as ort
from scipy.signal import resample_poly
import parselmouth; from parselmouth.praat import call as praat
R = pathlib.Path(__file__).resolve().parent.parent; SR = 48000
ap = argparse.ArgumentParser(); ap.add_argument('--rate', type=float, default=6.4, help='tiếng/giây'); ap.add_argument('--range', type=float, default=1.22, help='mở rộng cao độ'); ap.add_argument('--fa', default='/opt/fa')
a = ap.parse_args()
vocab = json.load(open(a.fa+'/vocab.json')); sess = ort.InferenceSession(a.fa+'/m.onnx', providers=['CPUExecutionProvider'])
inp = sess.get_inputs()[0].name

def rom(w):
    w = unicodedata.normalize('NFD', w.lower().replace('đ', 'd'))
    return re.sub(r"[^a-z']", '', ''.join(c for c in w if not unicodedata.combining(c)))

def align(y, words):
    x = resample_poly(y, 1, 3).astype('float32'); x = (x-x.mean())/(x.std()+1e-7)
    lg = sess.run(None, {inp: x[None]})[0][0]; lp = lg-np.logaddexp.reduce(lg, axis=1, keepdims=True)
    toks, own = [], []
    for i, w in enumerate(words):
        for c in rom(w): toks.append(vocab[c]); own.append(i)
    L = len(toks); S = 2*L+1; T = len(lp); lab = [0]*S; lab[1::2] = toks
    E = lp[:, lab]; D = np.full(S, -1e9); D[0], D[1] = E[0, 0], E[0, 1]; B = np.zeros((T, S), int)
    for t in range(1, T):
        c = np.stack([D, np.r_[-1e9, D[:-1]], np.r_[-1e9, -1e9, D[:-2]]])
        for s in range(2, S):
            if s % 2 == 0 or lab[s] == lab[s-2]: c[2, s] = -1e9
        B[t] = c.argmax(0); D = c.max(0)+E[t]
    s = S-1 if D[-1] > D[-2] else S-2; path = [s]
    for t in range(T-1, 0, -1): s -= B[t, s]; path.append(s)
    path = path[::-1]; dt = len(y)/SR/T
    sc = np.mean([lp[t, lab[p]] for t, p in enumerate(path) if p % 2])
    st = [None]*len(words); en = [0]*len(words); ws = [[] for _ in words]
    for t, p in enumerate(path):
        if p % 2:
            i = own[p//2]; ws[i].append(lp[t, lab[p]])
            if st[i] is None: st[i] = t*dt
            en[i] = (t+1)*dt
    return st, en, sc, [float(np.mean(q)) if q else -9 for q in ws]

def tidy(y):
    """cắt lặng đầu/cuối, nén quãng nghỉ trong câu còn tối đa 0.26s"""
    h = 480; e = np.array([np.sqrt(np.mean(y[i:i+h]**2)) for i in range(0, len(y)-h, h)]); q = e < max(e.max()*0.02, 1e-4)
    v = np.where(~q)[0]; i0, i1 = max(v[0]-3, 0), min(v[-1]+8, len(e)); out = []; i = i0
    while i < i1:
        j = i
        while j < i1 and q[j]: j += 1
        if j-i > 26:
            f = np.linspace(1, 0, h*13); A = y[i*h:(i+13)*h]; C = y[(j-13)*h:j*h]
            out += [A[:len(f)]*f, C*f[::-1]]; i = j
        elif j > i: out.append(y[i*h:j*h]); i = j
        else: out.append(y[i*h:(i+1)*h]); i += 1
    y = np.concatenate(out); n = 240; y[:n] *= np.linspace(0, 1, n); y[-n*4:] *= np.linspace(1, 0, n*4); return y

picks = json.load(open(R/'audio/picks.json')) if (R/'audio/picks.json').exists() else {}  # ép chọn take: {"s04_1": 1}
tmp = R/'audio'/'tmp'; tmp.mkdir(exist_ok=True)
def norm(y): return y*0.12/np.sqrt(np.mean(y[np.abs(y) > 0.01]**2))
def spans(words, keys):
    """vị trí từ của từng cụm trong câu"""
    ln = lambda z: len(z.split()); txt = ' '.join(words); out = []
    for k in keys:
        c = txt.index(k); w0 = ln(txt[:c]) - (0 if c == 0 or txt[c-1] == ' ' else 1); out.append((w0, w0+ln(k)))
    return out
def direct(y, words, d):
    """nhấn nhá: ngắt nhịp, mở rộng cao độ, từ nhấn cao hơn - dài hơn - to hơn (PSOLA)"""
    st, en, *_ = align(y, words); em = spans(words, d['em']); br = sorted({w for w, _ in spans(words, d['br'])}, reverse=True)
    for w in br:  # cắt ở điểm nhỏ tiếng nhất gần ranh giới từ
        if w == 0: continue
        c = int(st[w]*SR); a0, a1 = max(c-2400, 0), c+960; e = np.convolve(y[a0:a1]**2, np.ones(480), 'same'); c = a0+int(np.argmin(e))
        gap = int(.15*SR); n = 240; L, Q = y[:c].copy(), y[c:].copy(); L[-n:] *= np.linspace(1, 0, n); Q[:n] *= np.linspace(0, 1, n)
        y = np.concatenate([L, np.zeros(gap, 'float32'), Q])
        st = [v+gap/SR if i >= w else v for i, v in enumerate(st)]; en = [v+gap/SR if i >= w else v for i, v in enumerate(en)]
    T = len(y)/SR; f = float(np.clip(a.rate*d.get('r', 1)/(len(words)/(T-.15*len(br))), .82, 1.4))
    snd = parselmouth.Sound(y.astype('float64'), SR); man = praat(snd, 'To Manipulation', .01, 70, 420); pt = praat(man, 'Extract pitch tier')
    n = int(praat(pt, 'Get number of points')); tm = np.array([praat(pt, 'Get time from index', i+1) for i in range(n)]); hz = np.array([praat(pt, 'Get value at index', i+1) for i in range(n)])
    med = np.median(hz); semi = 12*np.log2(hz/med)
    bump = np.zeros(n); g = np.zeros(len(y)); ax = np.arange(len(y))/SR
    for w0, w1 in em:
        t0, t1 = st[w0], en[w1-1]; bump = np.maximum(bump, np.interp(tm, [t0-.08, t0+.03, t1-.05, t1+.1], [0, 1, .8, 0])); g = np.maximum(g, np.interp(ax, [t0-.05, t0+.02, t1-.02, t1+.08], [0, 1, 1, 0]))
    new = med*2**((np.clip(semi*a.range, -10, 12)+1.6*bump)/12); npt = praat('Create PitchTier', 'p', 0, T)
    for x, v in zip(tm, new): praat(npt, 'Add point', float(x), float(np.clip(v, 72, 420)))
    dt = praat('Create DurationTier', 'd', 0, T); praat(dt, 'Add point', 0, 1/f)
    for w0, w1 in sorted(em):
        t0, t1 = st[w0], en[w1-1]
        for x, v in ((t0-.03, 1/f), (t0, 1.17/f), (t1, 1.17/f), (t1+.03, 1/f)): praat(dt, 'Add point', float(max(x, .001)), v)
    praat([man, npt], 'Replace pitch tier'); praat([man, dt], 'Replace duration tier')
    y2 = praat(man, 'Get resynthesis (overlap-add)').values[0].astype('float32')
    # áp độ lớn: +3 dB ở từ nhấn (trục thời gian mới)
    dens = 1/f*(1+.17*(g > .5)); mp = np.cumsum(dens)/SR; y2 = y2*10**((3.2*np.interp(np.arange(len(y2))/SR, mp, g)-.8)/20)
    return norm(y2)

DIR = json.load(open(R/'src/direction.json'))
scr = json.load(open(R/'src/script.json')); buf = [np.zeros(int(.12*SR), 'float32')]; pos = .12; tl = []
for s in scr['scenes']:
    sc = {'id': s['id'], 'title': s['title'], 'start': 0 if not tl else round(pos-.12, 3), 'cues': []}
    for i, l in enumerate(s['lines']):
        if l.get('off'): continue
        key = f"s{s['id']:02d}_{i}"; words = l['s'].replace('|', ' ').split(); best = None
        for p in sorted(glob.glob(str(R/'audio/takes'/f"{key}_t{picks.get(key, '*')}.wav"))):
            y = tidy(sf.read(p, dtype='float32')[0]); st, en, q, ws = align(y, words)
            worst = min(ws); rate = len(words)/(len(y)/SR); q2 = q+.12*worst-(0.3 if not 2.8 < rate < 6.2 else 0)
            if best is None or q2 > best[0]: best = (q2, p, y, q, worst, words[ws.index(worst)], rate)
        y = direct(best[2], words, DIR[key]); st, en, *_ = align(y, words)
        print(key, pathlib.Path(best[1]).stem[-2:], 'fit %.2f worst %.2f(%s) rate %.1f dur %.2f' % (*best[3:], len(y)/SR))
        k = 0; D = l['d'].split('|'); P = l['s'].split('|')
        for d, pz in zip(D, P):
            n = len(pz.split()); w0, w1 = k, k+n; k = w1; dw = d.split(); b = [st[z] for z in range(w0, w1)]+[en[w1-1]]
            ts = [round(pos+float(np.interp(z/len(dw)*n, range(n+1), b)), 3) for z in range(len(dw))]
            sc['cues'].append({'t': round(pos+st[w0], 3), 'e': round(pos+en[w1-1], 3), 'd': d, 'w': ts})
        buf.append(y); g = .14 if i < len(s['lines'])-1 else .34
        buf.append(np.zeros(int(g*SR), 'float32')); pos += (len(y)+int(g*SR))/SR
    tl.append(sc); sc['end'] = round(pos-.12, 3)
tail = 1.3; buf.append(np.zeros(int(tail*SR), 'float32')); pos += tail; tl[-1]['end'] = round(pos, 3)
sf.write(R/'audio/voice.wav', np.concatenate(buf), SR)
open(R/'src/timeline.js', 'w').write('window.TIMELINE='+json.dumps({'duration': round(pos, 3), 'scenes': tl}, ensure_ascii=False, indent=1)+';\n')
print('TOTAL', round(pos, 2)); [print(s['id'], s['start'], s['end']) for s in tl]
