import json,subprocess
U="/root/.claude/uploads/006ebd5b-6217-55ca-870d-d94cbcf5ba61/"
old={c[0]:c for c in json.load(open("cuts.json"))}
cuts=json.load(open("cuts_new.json"))+json.load(open("cuts_new2.json"))+[old["19510"],old["19513"],old["19514"]]+json.load(open("cuts_new3.json"))
# removals: (cut_from, resume_at). Long pauses (>=0.7s) -> ~0.35s; 19521 stutter "trăm trăm" removed exactly.
P=lambda g0,g1:(g0+0.15,g1-0.2)
rm={"19517":[P(5.81,6.54)],"19518":[P(7.61,8.32)],"19521":[(5.495,5.725),P(6.04,6.99)],"19513":[P(6.46,7.54)]}
segs=[]
for n,f,s,e in cuts:
    t=s
    for a,b in rm.get(n,[]): segs.append((f,t,a)); t=b
    segs.append((f,t,e))
files=list(dict.fromkeys(f for f,_,_ in segs)); idx={f:i for i,f in enumerate(files)}
args=["ffmpeg","-v","error","-y"]
for f in files: args+=["-i",U+f]
fc=[];cat=""
for k,(f,a,b) in enumerate(segs):
    i=idx[f]; d=b-a
    fc.append(f"[{i}:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS[v{k}]")
    fc.append(f"[{i}:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.01,afade=t=out:st={d-0.01:.3f}:d=0.01[a{k}]")
    cat+=f"[v{k}][a{k}]"
fc.append(f"{cat}concat=n={len(segs)}:v=1:a=1[v][a]")
args+=["-filter_complex",";".join(fc),"-map","[v]","-map","[a]","-c:v","libx264","-crf","18","-preset","slow","-pix_fmt","yuv420p","-r","24","-c:a","aac","-b:a","192k","-movflags","+faststart","/home/user/Trungdao1/video_edit/masterise_coloa_cut_v4.mp4"]
subprocess.run(args,check=True)
print(len(segs),"segments",round(sum(b-a for _,a,b in segs),2),"s")
