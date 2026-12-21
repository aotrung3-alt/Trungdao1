import subprocess,re,json,sys
U="/root/.claude/uploads/006ebd5b-6217-55ca-870d-d94cbcf5ba61/"
res={}
for f in ["607c2994-19527","1df58d20-19526","8a0414f5-19525"]:
    d=float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",U+f+".mp4"],capture_output=True,text=True).stdout)
    n=f[-5:]
    subprocess.run(["ffmpeg","-v","error","-y","-i",U+f+".mp4","-vf","fps=2,crop=iw*0.55:ih*0.06:iw*0.2:ih*0.915,scale=iw*3:-1,format=gray,negate",f"ocr/{n}_%04d.png"],check=True)
    import glob
    seq=[]
    for p in sorted(glob.glob(f"ocr/{n}_*.png")):
        i=int(p[-8:-4])-1; t=i/2
        txt=subprocess.run(["tesseract",p,"-","-l","vie","--psm","7"],capture_output=True,text=True).stdout
        m=re.search(r"(\d{1,2})\s*/\s*16\s*[·.\-]?\s*(.+)",txt)
        seq.append((t,m.group(1)+" "+m.group(2).strip() if m else ""))
    # compress
    runs=[]
    for t,s in seq:
        k=s.split(" ")[0] if s else ""
        if not runs or (k and k!=runs[-1][2]):
            if k or not runs: runs.append([t,t,k,s])
        else: runs[-1][1]=t
    res[n]=runs
    for r in runs: print(n,f"{r[0]:6.1f}-{r[1]:6.1f}",r[3])
json.dump(res,open("steps.json","w"),ensure_ascii=False)
