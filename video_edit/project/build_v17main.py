import subprocess
exec(open("build_v4.py").read().split("files=list")[0])   # -> segs (talking timeline)
exec(open("overlay_v13.py").read().split("keys=list")[0])  # -> P, SRC, END, BASE
SRC["N"]="/root/.claude/uploads/006ebd5b-6217-55ca-870d-d94cbcf5ba61/fac31b2e-19576.mp4"
P[10]=(85.67,"N",8.26,1)   # elevator 33->34 from the new continuous tour recording
END=85.67+6.89
TH=[s for s in segs][:11]                                  # talking-head segments up to 58.53
assert abs(sum(b-a for _,a,b in TH)-P[0][0])<0.01
ZOOM=[1.0,1.3,1.0,1.18,1.35,1.0,1.2,1.0,1.32,1.32,1.12]    # punch-ins alternate at each cut
FX,FY=300,430
U="/root/.claude/uploads/006ebd5b-6217-55ca-870d-d94cbcf5ba61/"
inputs=[BASE]+list(dict.fromkeys([U+f for f,_,_ in TH]))+[SRC[k] for k in "ABCN"]
ix={p:i for i,p in enumerate(inputs)}
fc=[];cat=""
for n,((f,a,b),z) in enumerate(zip(TH,ZOOM)):
    w=round(720/z/2)*2; h=round(1280/z/2)*2
    x=min(max(0,FX-w//2),720-w); y=min(max(0,int(FY-0.36*h)),1280-h)
    fc.append(f"[{ix[U+f]}:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS,fps=24,crop={w}:{h}:{x}:{y},scale=1080:1920:flags=lanczos,cas=0.7,setsar=1[t{n}]")
    cat+=f"[t{n}]"
for n,(t0,k,s,sp) in enumerate(P):
    t1=P[n+1][0] if n+1<len(P) else END; d=t1-t0; e=s+d*sp+0.3; F=max(1,round(d*24))
    i=ix[SRC[k]]
    fc.append(f"[{i}:v]trim=start={s}:end={e},setpts=(PTS-STARTPTS)/{sp},fps=24,tpad=stop_mode=clone:stop_duration=0.5,trim=duration={d:.4f},setsar=1,split[p{n}a][p{n}b]")
    if n==10:   # elevator: same framing as the tour (no top bar, 900px zoom)
        fc[-1]=fc[-1].replace(",split[",",crop=1094:663:0:57,split[")
        fc.append(f"[p{n}b]scale=-2:1920,crop=1080:1920,boxblur=38:2,eq=brightness=-0.10[p{n}bg]")
        fc.append(f"[p{n}a]scale=1350:-2:flags=lanczos,crop=1080:ih,cas=0.8[p{n}fg]")
    else:
        fc.append(f"[p{n}b]scale=-2:1920,crop=1080:1920,boxblur=38:2,eq=brightness=-0.10[p{n}bg]")
        fc.append(f"[p{n}a]scale=1080:-2:flags=lanczos,cas=0.8[p{n}fg]")
    flash=",fade=t=in:st=0:d=0.22:color=white" if n in (0,) else ""
    fc.append(f"[p{n}bg][p{n}fg]overlay=(W-w)/2:(H-h)/2,scale=2160:3840,zoompan=z='1+{0 if n==10 else 0.05}*on/{F}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps=24,setsar=1{flash},setpts=PTS-STARTPTS[p{n}]")
    cat+=f"[p{n}]"
fc.append(f"{cat}concat=n={len(TH)+len(P)}:v=1:a=0[v]")
args=["ffmpeg","-v","error","-y"]
for p in inputs: args+=["-i",p]
args+=["-filter_complex",";".join(fc),"-map","[v]","-map","0:a","-c:v","libx264","-crf","12","-preset","medium","-pix_fmt","yuv420p","-r","24","-c:a","copy","-shortest","-movflags","+faststart","/home/user/Trungdao1/video_edit/main_v17.tmp.mp4"]
subprocess.run(args,check=True); print("done")
