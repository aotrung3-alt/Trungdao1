# drop frames 553-555 of clip 19738 (the word "không") with a phase-matched audio join -> 19738b.mp4
import subprocess,numpy as np
R=48000; x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i','19738.mp4','-ac','1','-ar','48000','-f','f32le','-'],capture_output=True,check=True).stdout,np.float32)
a=round(553/24*R); N=3*2000; m=576
best=max(range(-400,401),key=lambda d:np.corrcoef(x[a-m:a+m],x[a+N+d-m:a+N+d+m])[0,1]); b=a+N+best
print('join corr',np.corrcoef(x[a-m:a+m],x[b-m:b+m])[0,1],'shift ms',best/48)
f=np.linspace(0,1,2*m); y=np.concatenate([x[:a-m],x[a-m:a+m]*(1-f)+x[b-m:b+m]*f,x[b+m:]])
subprocess.run(['ffmpeg','-v','error','-y','-i','19738.mp4','-f','f32le','-ar','48000','-ac','1','-i','-','-map','0:v','-map','1:a','-vf',"select='not(between(n,553,555))',setpts=N/24/TB",'-r','24','-c:v','libx264','-crf','10','-preset','fast','-c:a','pcm_s16le','-f','mov','19738b.mp4'],input=y.astype(np.float32).tobytes(),check=True)
