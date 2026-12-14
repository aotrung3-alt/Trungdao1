import sys, json, numpy as np
e = json.load(open('/tmp/claude-0/s/710408272720/scratchpad/work/edl.json'))
offs = np.array(e['offs']); N = e['N']
t = np.arange(N) / 30
src = np.floor((t + offs) * 25 + 1e-6).astype(int)
fs = 1280 * 676 * 3
cur = -1; buf = None
for k in range(N):
    while cur < src[k]:
        b = sys.stdin.buffer.read(fs)
        if len(b) < fs: break
        buf = b; cur += 1
    sys.stdout.buffer.write(buf)
print('done', N, cur, file=sys.stderr)
