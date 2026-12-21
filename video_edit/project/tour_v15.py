import subprocess
SRC="tour_v15a.mp4"
D=float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",SRC],capture_output=True,text=True).stdout)
CUT=[(18.883, 21.283), (47.483, 48.783), (63.383, 65.083), (73.783, 74.383), (82.983, 83.483), (91.083, 92.483), (103.783, 104.283), (108.283, 108.883), (110.383, 111.283)]
keep=[];t=0
for a,b in CUT: keep.append((t,a)); t=b
keep.append((t,D))
XF=0.2; fc=[]
for i,(a,b) in enumerate(keep): fc.append(f"[0:v]trim={a}:{b},setpts=PTS-STARTPTS,settb=1/24,fps=24[k{i}]")
cur="k0"; tt=keep[0][1]-keep[0][0]
for i in range(1,len(keep)):
    off=tt-XF; fc.append(f"[{cur}][k{i}]xfade=transition=fade:duration={XF}:offset={off:.3f}[x{i}]"); cur=f"x{i}"; tt=off+keep[i][1]-keep[i][0]
subprocess.run(["ffmpeg","-v","error","-y","-i",SRC,"-filter_complex",";".join(fc),"-map",f"[{cur}]","-c:v","libx264","-crf","17","-preset","medium","-pix_fmt","yuv420p","-r","24","tour_v15.mp4"],check=True)
print("tour",round(tt,2))
