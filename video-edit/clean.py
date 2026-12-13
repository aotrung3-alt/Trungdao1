import cv2, numpy as np, sys
V = "/tmp/claude-0/s/604722660063/scratchpad/v/full.mov"
OUT = "/tmp/claude-0/s/604722660063/scratchpad/v/patch"
FPS = 30
REF_T, T0, T1 = 183.9, 184.0, 191.5   # clean ref frame, processing range
DIS0 = float(sys.argv[1]) if len(sys.argv) > 1 else 190.4   # dissolve start
DIS1 = float(sys.argv[2]) if len(sys.argv) > 2 else 191.2   # dissolve end
ZX0, ZX1, ZY0, ZY1 = 270, 1010, 565, 700  # text zone (720p)

cap = cv2.VideoCapture(V)
def frame(i):
    cap.set(cv2.CAP_PROP_POS_FRAMES, i)
    ok, f = cap.read(); assert ok, i
    return f

R = frame(round(REF_T * FPS)).astype(np.float32)
H, W = R.shape[:2]
emask = np.zeros((H, W), np.uint8); emask[430:H, :] = 255
emask[ZY0 - 20:ZY1 + 10, ZX0 - 30:ZX1 + 30] = 0
g = lambda im: cv2.GaussianBlur(cv2.cvtColor(im.astype(np.uint8), cv2.COLOR_BGR2GRAY), (5, 5), 0).astype(np.float32)
Rg = g(R)
warp = np.eye(2, 3, dtype=np.float32)
crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 100, 1e-5)
last = None
import os; os.makedirs(OUT, exist_ok=True)
i0, i1 = round(T0 * FPS), round(T1 * FPS)
for i in range(i0, i1 + 1):
    t = i / FPS
    F = frame(i).astype(np.float32)
    if t < DIS0:
        try:
            _, warp = cv2.findTransformECC(Rg, g(F), warp, cv2.MOTION_AFFINE, crit, emask, 5)
        except cv2.error:
            pass
        Rw = cv2.warpAffine(R, warp, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
        # exposure match on ring around zone
        ring = np.zeros((H, W), bool); ring[ZY0 - 25:ZY1 + 15, ZX0 - 40:ZX1 + 40] = True
        ring[ZY0:ZY1, ZX0:ZX1] = False
        off = (F[ring] - Rw[ring]).mean(0)
        Rw = Rw + off
        d = np.abs(F - Rw).max(2)
        m = np.zeros((H, W), np.uint8)
        z = d[ZY0:ZY1, ZX0:ZX1]
        m[ZY0:ZY1, ZX0:ZX1] = (z > 28).astype(np.uint8) * 255
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
        mf = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 3)[..., None]
        out = F * (1 - mf) + Rw * mf
        last = (Rw, F, mf)
    else:
        # inside the cross-dissolve: remove the (fading) text layer
        Rw, Fl, mf = last
        T = (Fl - Rw) * mf                      # text layer as it was before the dissolve
        hp = lambda x: x - cv2.GaussianBlur(x, (0, 0), 4)
        hT, hF = hp(T), hp(F * mf)
        sl = (slice(ZY0, ZY1), slice(ZX0, ZX1))
        hL = hp(Fl * mf)
        aref = (hL[sl] * hT[sl]).sum() / ((hT[sl] ** 2).sum() + 1e-6)
        a = float(np.clip((hF[sl] * hT[sl]).sum() / ((hT[sl] ** 2).sum() + 1e-6) / aref, 0, 1))
        print(f"{t:.3f} text-alpha {a:.2f}")
        out = F - a * T
    cv2.imwrite(f"{OUT}/{i:06d}.png", np.clip(out, 0, 255).astype(np.uint8))
print("frames", i0, i1)
