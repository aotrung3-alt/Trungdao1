import subprocess
U="/root/.claude/uploads/006ebd5b-6217-55ca-870d-d94cbcf5ba61/"
A,B,C="607c2994-19527","1df58d20-19526","8a0414f5-19525"
# runs of continuous footage: (clip, [(start,end,speed),...]); runs joined by 0.3s crossfade
RUNS=[(A,[(4.0,8.5,2.0),(8.5,14.0,1.0),(14.0,24.8,1.5)]),                       # sảnh -> phòng khách
      (A,[(43.3,55,2.0),(55,63,3.0),(63,69,1.5),(69,74,2.0),(74,87,1.5),(87,98,2.0),(98,104,1.5),(104,108,3.0)]),  # thay đồ, PN master, WC master
      (B,[(1.0,7.0,1.5),(7.0,20.5,2.0),(20.5,26.8,1.5)]),                       # bàn ăn & bếp
      (B,[(40,46,3.0),(46,48,2.0),(48,58,1.5),(58,66,3.0),(66,80.4,2.0)]),      # PN2, PN3
      (C,[(0.5,4,2.0),(4,14.5,1.5)]),                                           # PN4
      (C,[(33.5,48,2.0),(48,56,1.5),(56,70,3.0),(70,78,3.0),(78,84,1.5),(84,97.9,1.5)])]  # tủ áo, WC, về phòng khách
XF=0.3
CROP={A:"1076:648:56:64",B:"1076:648:56:64",C:"1008:604:52:60"}
files=[A,B,C]; args=["ffmpeg","-v","error","-y"]
for f in files: args+=["-i",U+f+".mp4"]
fc=[];rd=[]
k=0
for r,(f,segs) in enumerate(RUNS):
    i=files.index(f); labs=""
    for (a,b,sp) in segs:
        fc.append(f"[{i}:v]trim={a}:{b},setpts=(PTS-STARTPTS)/{sp},fps=24,setsar=1[s{k}]"); labs+=f"[s{k}]"; k+=1
    fc.append(f"{labs}concat=n={len(segs)}:v=1:a=0,crop={CROP[f]},split[a{r}][b{r}]")
    fc.append(f"[b{r}]scale=-2:1280,crop=720:1280,boxblur=25:2,eq=brightness=-0.10[bg{r}]")
    fc.append(f"[a{r}]scale=900:-2,crop=720:ih[fg{r}]")
    fc.append(f"[bg{r}][fg{r}]overlay=(W-w)/2:(H-h)/2,format=yuv420p,settb=1/24,fps=24[r{r}]")
    rd.append(sum((b-a)/sp for a,b,sp in segs))
cur="r0"; t=rd[0]
for r in range(1,len(RUNS)):
    off=t-XF; fc.append(f"[{cur}][r{r}]xfade=transition=fade:duration={XF}:offset={off:.3f}[x{r}]"); cur=f"x{r}"; t=off+rd[r]
fc.append(f"[{cur}]fade=t=in:st=0:d=0.22:color=white[v]")
args+=["-filter_complex",";".join(fc),"-map","[v]","-c:v","libx264","-crf","18","-preset","medium","-pix_fmt","yuv420p","-r","24","tour_v13b.mp4"]
subprocess.run(args,check=True); print("tour est",round(t,2),"runs",[round(x,1) for x in rd])
