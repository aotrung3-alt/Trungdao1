import json,time,sys,wave,numpy as np
def rd(p):
    return np.frombuffer(wave.open(p).readframes(10**9),np.int16).astype(np.float32)/32768
from faster_whisper import WhisperModel
t=time.time()
m=WhisperModel("deepdml/faster-whisper-large-v3-turbo-ct2",device="cpu",compute_type="int8",cpu_threads=2)
print("load",time.time()-t,flush=True)
o={}
for n in map(int,sys.argv[1:]):
    s,_=m.transcribe(rd(f"{n}.wav"),language="vi",word_timestamps=True,beam_size=2,condition_on_previous_text=False,initial_prompt="Trung Đào giới thiệu sa bàn ảo 3D bất động sản, căn hộ, dự án.")
    o[n]=[dict(w=w.word,s=float(w.start),e=float(w.end)) for x in s for w in x.words]
    print(n,round(time.time()-t),"".join(w['w'] for w in o[n]),flush=True)
json.dump(o,open(f"tr_{sys.argv[1]}.json","w"),ensure_ascii=False,indent=0)
