import subprocess
F="/root/.claude/uploads/006ebd5b-6217-55ca-870d-d94cbcf5ba61/fac31b2e-19576.mp4"
# one continuous recording; runs joined by 0.3s crossfade, speed changes inside a run
RUNS=[[(14.76,23,2.0),(23,38,1.5),(38,53,0.75),(53,58,2.0),(58,76,3.0),   # sảnh, phòng khách, lô gia view, đi sang master
       (76,86,2.0),(86,102,1.5),(102,117,2.5),(117,121,3.0),             # thay đồ, PN master, WC master
       (121,135,1.5),(135,155,3.0),(155,167,1.25),(167,175,3.0),         # bàn ăn, bếp, lô gia phụ view
       (175,189,2.5),(189,194,3.0),(194,208,2.5),(208,212,3.0),          # PN2, PN3
       (212,230,1.5),(230,240,1.25),(240,249,3.0),(249,263.5,2.0)],      # PN4, lô gia PN4 view, tủ áo & WC PN4
      [(292,301.8,1.5)]]                                                 # bỏ hành lang -> WC chung; về phòng khách, bỏ đoạn xoay cuối
XF=0.3; fc=[]; rd=[]; k=0
for r,segs in enumerate(RUNS):
    labs=""
    for a,b,sp in segs:
        fc.append(f"[0:v]trim={a}:{b},setpts=(PTS-STARTPTS)/{sp}"+(",minterpolate=fps=24:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1" if sp<1 else "")+f",fps=24,setsar=1[s{k}]"); labs+=f"[s{k}]"; k+=1
    fc.append(f"{labs}concat=n={len(segs)}:v=1:a=0,crop=1094:663:0:57,split[a{r}][b{r}]")
    fc.append(f"[b{r}]scale=-2:1920,crop=1080:1920,boxblur=38:2,eq=brightness=-0.10[bg{r}]")
    fc.append(f"[a{r}]scale=1080:-2:flags=lanczos,cas=0.8[fg{r}]")
    fc.append(f"[bg{r}][fg{r}]overlay=(W-w)/2:(H-h)/2,format=yuv420p,settb=1/24,fps=24[r{r}]")
    rd.append(sum((b-a)/sp for a,b,sp in segs))
cur="r0"; t=rd[0]
for r in range(1,len(RUNS)):
    off=t-XF; fc.append(f"[{cur}][r{r}]xfade=transition=fade:duration={XF}:offset={off:.3f}[x{r}]"); cur=f"x{r}"; t=off+rd[r]
subprocess.run(["ffmpeg","-v","error","-y","-i",F,"-filter_complex",";".join(fc),"-map",f"[{cur}]","-c:v","libx264","-crf","12","-preset","medium","-pix_fmt","yuv420p","-r","24","tour_v22.mp4"],check=True)
print("tour",round(t,2))
