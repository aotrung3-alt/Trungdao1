"""Sinh giọng đọc từng câu (nhiều take). Mặc định: VieNeu-TTS v3 Turbo, giọng nam Bắc.
  python scripts/1_tts.py [--engine vieneu|edge] [--voice "Mạnh Dũng"] [--takes 2] [--only s02_1,...] [--shard 0/2]
Engine edge dùng vi-VN-NamMinhNeural +10% (cần mạng tới speech.platform.bing.com)."""
import argparse, zlib, json, pathlib, asyncio, subprocess
import numpy as np, soundfile as sf
R = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument('--engine', default='vieneu'); ap.add_argument('--voice', default=None)
ap.add_argument('--takes', type=int, default=2); ap.add_argument('--start', type=int, default=0)
ap.add_argument('--only', default=''); ap.add_argument('--shard', default='0/1')
ap.add_argument('--respell', default='Peak=Pích', help='thay cách viết để đọc rõ hơn, vd Peak=Pích')
a = ap.parse_args()
out = R/'audio'/'takes'; out.mkdir(parents=True, exist_ok=True)
lines = [(f"s{s['id']:02d}_{i}", l['s'].replace('|', ' '))
         for s in json.load(open(R/'src/script.json'))['scenes'] for i, l in enumerate(s['lines'])]
if a.only: lines = [x for x in lines if x[0] in a.only.split(',')]
k, n = map(int, a.shard.split('/')); lines = lines[k::n]
for r in filter(None, a.respell.split(',')):
    lines = [(key, txt.replace(*r.split('='))) for key, txt in lines]
if a.engine == 'edge':
    import edge_tts
    for key, txt in lines:
        mp3 = out/f'{key}_t0.mp3'
        asyncio.run(edge_tts.Communicate(txt, a.voice or 'vi-VN-NamMinhNeural', rate='+10%').save(str(mp3)))
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', mp3, '-ar', '48000', '-ac', '1', out/f'{key}_t0.wav'], check=True); mp3.unlink()
else:
    from vieneu import Vieneu
    tts = Vieneu()
    for key, txt in lines:
        for t in range(a.start, a.start+a.takes):
            np.random.seed(zlib.crc32(f'{key}{t}'.encode()))
            w = tts.infer(txt, voice=a.voice or 'Mạnh Dũng', temperature=0.8)
            sf.write(out/f'{key}_t{t}.wav', np.asarray(w, dtype='float32'), 48000)
            print(key, t, round(len(w)/48000, 2), flush=True)
