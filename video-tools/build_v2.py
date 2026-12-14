#!/usr/bin/env python3
"""Generate render_v2.sh (speed-ramped film) + remapped SFX parameters."""
import json
segs = json.load(open('speed.json'))
L = 554.05
FILM0 = 6.0
# full segment list over film timeline
pieces, t = [], 0.0
for a, b, f in segs:
    if a > t: pieces.append((t, a, 1.0))
    pieces.append((a, b, f)); t = b
pieces.append((t, L, 1.0))
Lnew = sum((b - a) / f for a, b, f in pieces)
def T(x):
    out = 0.0
    for a, b, f in pieces:
        if x >= b: out += (b - a) / f
        else:
            out += (max(x, a) - a) / f; break
    return out
OUTRO0 = FILM0 + Lnew - 1.5
TOTAL = OUTRO0 + 9.0
json.dump({'pieces': pieces, 'Lnew': Lnew, 'OUTRO0': OUTRO0, 'TOTAL': TOTAL}, open('timeline.json', 'w'))
print(f'Lnew={Lnew:.3f} OUTRO0={OUTRO0:.3f} TOTAL={TOTAL:.3f}')

n = len(pieces)
vf = [f'[film]split={n}' + ''.join(f'[s{i}]' for i in range(n)) + ';']
af = [f'[fa]asplit={n}' + ''.join(f'[t{i}]' for i in range(n)) + ';']
for i, (a, b, f) in enumerate(pieces):
    d = (b - a) / f
    vf.append(f'[s{i}]trim={a:.4f}:{b:.4f},setpts=(PTS-STARTPTS)/{f}[p{i}];')
    tempo = f',atempo={f}' if f != 1.0 else ''
    af.append(f'[t{i}]atrim={a:.4f}:{b:.4f},asetpts=PTS-STARTPTS{tempo},apad,atrim=0:{d:.4f}[q{i}];')
vf.append(''.join(f'[p{i}]' for i in range(n)) + f'concat=n={n}:v=1:a=0,fps=30,$NORM[film2];')
af.append(''.join(f'[q{i}]' for i in range(n)) + f'concat=n={n}:v=0:a=1[fa2];')
open('speed_video.txt', 'w').write('\n'.join(vf))
open('speed_audio.txt', 'w').write('\n'.join(af))
# remapped event times for sfx
open('remap.py', 'w').write('import json\nP=json.load(open("/tmp/claude-0/s/710408272720/scratchpad/work/timeline.json"))["pieces"]\n'
 'def T(x):\n    out=0.0\n    for a,b,f in P:\n        if x>=b: out+=(b-a)/f\n        else:\n            out+=(max(x,a)-a)/f; break\n    return out\n')
