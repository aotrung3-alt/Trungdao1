"""Bilingual karaoke subtitle strip for the class 4A1 clip (clip trimmed from CLS0 s)."""
import json, subprocess, numpy as np, sys
ARGS = sys.argv[1:]; sys.argv = sys.argv[:1]
import subvideo as sv
CLS0, DUR = 1.8, 24.5
ws = json.load(open('cls/words.json'))
T = [w['s'] - CLS0 for w in ws]
EN = [
 ("History remembers your battles,", "Lịch sử ghi nhớ những trận chiến của các chú,"),
 ("but our hearts remember your sacrifice.", "nhưng trái tim chúng em ghi nhớ sự hy sinh của các chú."),
 ("On December 22nd, thank you to the soldiers", "Nhân ngày 22 tháng 12, chúng em cảm ơn những người lính"),
 ("who stood in the dark", "đã đứng giữa bóng tối"),
 ("so that our generation could grow up in the light.", "để thế hệ chúng em được lớn lên trong ánh sáng."),
]
cues, k = [], 0
for en, vi in EN:
    n = len(en.split()); cues.append({"en": en.split(), "t": T[k:k+n], "vi": vi}); k += n
assert k == len(T), (k, len(T))
for i, q in enumerate(cues):
    nxt = cues[i+1]["t"][0] if i + 1 < len(cues) else DUR - 0.2
    q["start"] = q["t"][0] - 0.2; q["end"] = min(nxt - 0.25, q["t"][-1] + 1.6) if i + 1 < len(cues) else DUR - 0.6
sv.cues = cues; sv.CX = 960
if ARGS: from PIL import Image; Image.fromarray(sv.frame(float(ARGS[0]))).save(ARGS[1]); sys.exit()
p = subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgba','-s','1920x360','-r','30','-i','-',
                      '-c:v','ffv1','-pix_fmt','bgra','cls_subs.mkv'], stdin=subprocess.PIPE)
for n in range(int(DUR * 30)): p.stdin.write(sv.frame(n / 30).tobytes())
p.stdin.close(); p.wait()
