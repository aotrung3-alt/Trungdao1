"""Chọn take tốt nhất + cắt lặng + chỉnh tempo + forced-alignment (MMS CTC) -> audio/voice.wav, src/timeline.js
  python scripts/2_align.py [--tempo 1.2] [--fa /opt/fa]   (thư mục fa chứa m.onnx + vocab.json)"""
import argparse, json, pathlib, re, subprocess, unicodedata, glob
import numpy as np, soundfile as sf, onnxruntime as ort
from scipy.signal import resample_poly
R = pathlib.Path(__file__).resolve().parent.parent; SR = 48000
ap = argparse.ArgumentParser(); ap.add_argument('--tempo', type=float, default=1.2); ap.add_argument('--fa', default='/opt/fa')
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
def tempo(y):
    sf.write(tmp/'i.wav', y, SR, subtype='FLOAT')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', tmp/'i.wav', '-af', f'rubberband=tempo={a.tempo}:transients=crisp:formant=preserved', '-c:a', 'pcm_f32le', tmp/'o.wav'], check=True)
    y = sf.read(tmp/'o.wav', dtype='float32')[0]
    r = np.sqrt(np.mean(y[np.abs(y) > 0.01]**2)); return y*0.12/r

scr = json.load(open(R/'src/script.json')); buf = [np.zeros(int(.12*SR), 'float32')]; pos = .12; tl = []
for s in scr['scenes']:
    sc = {'id': s['id'], 'title': s['title'], 'start': 0 if not tl else round(pos-.12, 3), 'cues': []}
    for i, l in enumerate(s['lines']):
        key = f"s{s['id']:02d}_{i}"; words = l['s'].replace('|', ' ').split(); best = None
        for p in sorted(glob.glob(str(R/'audio/takes'/f"{key}_t{picks.get(key, '*')}.wav"))):
            y = tidy(sf.read(p, dtype='float32')[0]); st, en, q, ws = align(y, words)
            worst = min(ws); rate = len(words)/(len(y)/SR); q2 = q+.12*worst-(0.3 if not 2.8 < rate < 6.2 else 0)
            if best is None or q2 > best[0]: best = (q2, p, y, q, worst, words[ws.index(worst)], rate)
        y = tempo(best[2]); st, en, *_ = align(y, words)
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
