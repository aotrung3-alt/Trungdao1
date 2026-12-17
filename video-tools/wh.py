import json, scipy.io.wavfile as wf
from faster_whisper import WhisperModel
m = WhisperModel('medium.en', device='cpu', compute_type='int8', cpu_threads=4)
sr, au = wf.read('cls/a16.wav'); au = au.astype('float32') / 32768
segs, _ = m.transcribe(au, word_timestamps=True, beam_size=5, initial_prompt="History remembers your battles, but our hearts remember your sacrifice. On December 22nd, thank you to the soldiers who stood in the dark so that our generation could grow up in the light.")
out=[]
for s in segs:
    for w in s.words: out.append({'w':w.word,'s':w.start,'e':w.end}); print(f"{w.start:6.2f} {w.end:6.2f} {w.word}")
json.dump(out, open('cls/words.json','w'))
