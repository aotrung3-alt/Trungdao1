import subprocess
U="/root/.claude/uploads/006ebd5b-6217-55ca-870d-d94cbcf5ba61/"
D="/home/user/Trungdao1/video_edit/"
def dur(p): return float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",p],capture_output=True,text=True).stdout)
C=[("607c2994-19527",(24.8,43.3)),("1df58d20-19526",(26.8,40.0)),("8a0414f5-19525",(14.5,33.5))]
pieces=[]
for f,(a,b) in C:
    d=dur(U+f+".mp4"); pieces+= [(f,0.0,a),(f,b,d-0.05)]
XF=0.3
fc=[];args=["ffmpeg","-v","error","-y"]
files=[f for f,_ in C]
for f in files: args+=["-i",U+f+".mp4"]
for n,(f,a,b) in enumerate(pieces):
    i=files.index(f)
    fc.append(f"[{i}:v]trim={a}:{b},setpts=PTS-STARTPTS,fps=24,setsar=1,split[a{n}][b{n}]")
    fc.append(f"[b{n}]scale=-2:1280,crop=720:1280,boxblur=25:2,eq=brightness=-0.10[bg{n}]")
    fc.append(f"[a{n}]scale=720:-2[fg{n}]")
    fc.append(f"[bg{n}][fg{n}]overlay=(W-w)/2:(H-h)/2,format=yuv420p,settb=1/24[p{n}]")
# chain xfades
cur="p0"; t=pieces[0][2]-pieces[0][1]
for n in range(1,len(pieces)):
    off=t-XF
    fc.append(f"[{cur}][p{n}]xfade=transition=fade:duration={XF}:offset={off:.3f}[x{n}]")
    cur=f"x{n}"; t=off+(pieces[n][2]-pieces[n][1])
fc.append(f"[{cur}]fade=t=in:st=0:d=0.22:color=white[v]")
args+=["-filter_complex",";".join(fc),"-map","[v]","-c:v","libx264","-crf","18","-preset","medium","-pix_fmt","yuv420p","-r","24","-video_track_timescale","12288",S+"tour.mp4"] if False else ["-filter_complex",";".join(fc),"-map","[v]","-c:v","libx264","-crf","18","-preset","medium","-pix_fmt","yuv420p","-r","24","tour_v11.mp4"]
subprocess.run(args,check=True); print("tour",round(t,2),"s")
