import json,subprocess,re,numpy as np
from scipy.io import wavfile
U="/root/.claude/uploads/006ebd5b-6217-55ca-870d-d94cbcf5ba61/50592ba4-19528.mp4"
A,B=1.01,8.49; D=B-A
W=list(json.load(open("words_new4.json")).values())[0]
W=[[w[0]-A,w[1]-A,w[2].strip()] for w in W]
# merge ".com" into domain, fix words
out=[]
for w in W:
    if w[2]==".com" and out: out[-1][2]+=".com"; out[-1][1]=w[1]; continue
    out.append(w)
W=out
for i,w in enumerate(W):
    if w[2]=="xa": w[2]="sa"
    if w[2]=="chung": w[2]="Trung"
    if w[2]=="kèm": w[2]="kèm,"
W[0][0]=max(W[0][0],0.0)
hdr=open("ass_v8.py").read().split('hdr="""')[1].split('"""')[0]
def ts(t): t=max(0,t); return f"0:{int(t//60):02d}:{t%60:05.2f}"
ev=[]
chunks=[];cur=[]
for w in W:
    cur.append(w)
    if re.search(r"[.,!?]$",w[2]) or len(cur)>=4 or len(" ".join(x[2] for x in cur))>=18 or w[2].endswith(".com"):
        chunks.append(cur);cur=[]
if cur: chunks.append(cur)
for ci,c in enumerate(chunks):
    nxt=chunks[ci+1][0][0] if ci+1<len(chunks) else D
    cend=min(c[-1][1]+0.35,nxt)
    for wi,w in enumerate(c):
        st=w[0]; en=c[wi+1][0] if wi+1<len(c) else cend
        parts=[(r"{\c&H0000E5FF&}"+x[2]+r"{\c&H00FFFFFF&}") if j==wi else x[2] for j,x in enumerate(c)]
        pre=r"{\an5\pos(360,985)"+(r"\fscx85\fscy85\t(0,90,\fscx100\fscy100)" if wi==0 else "")
        ev.append((st,en,"Cap",pre+"}"+" ".join(parts)))
ev.sort(key=lambda e:e[0])
for i in range(len(ev)-1): ev[i]=(ev[i][0],min(ev[i][1],ev[i+1][0]),ev[i][2],ev[i][3])
POP=r"\fscx60\fscy60\alpha&HFF&\t(0,110,\fscx108\fscy108\alpha&H00&)\t(110,190,\fscx100\fscy100)"
tw=lambda s:[w for w in W if w[2].startswith(s)][0][0]
t_dom=tw("trungdao"); t_nhan=tw("nhắn")
ev.append((0.0,D,"Tag",r"{\an5\pos(360,120)%s}SA BÀN ẢO 3D + CHÍNH SÁCH BÁN HÀNG"%POP))
ev.append((t_dom-0.1,D,"Huge2",r"{\an5\pos(360,215)\fs62\fscx40\fscy40\alpha&HFF&\t(0,140,\fscx112\fscy112\alpha&H00&)\t(140,260,\fscx100\fscy100)}trungdaoproperty.com"))
ev.append((t_nhan-0.05,D,"Card",r"{\an5\pos(360,320)%s}hoặc nhắn trực tiếp cho Trung"%POP))
L=[hdr]+[f"Dialogue: {0 if s=='Cap' else 1},{ts(a)},{ts(b)},{s},,0,0,0,,{t}\n" for a,b,s,t in ev]
open("outro.ass","w").write("".join(L))
# SFX: pull from v9 sfx track (pop @0.00, ding @15.60, flash @85.67) to keep identical sounds
SR,sfx=wavfile.read("sfx_v9.wav"); sfx=sfx.astype(float)/32767
def grab(t,d): return sfx[int(t*SR):int((t+d)*SR)]
o=np.zeros((int((D+0.5)*SR),2))
def put(x,t):
    i=int(max(0,t)*SR); n=min(len(x),len(o)-i); o[i:i+n]+=x[:n]
put(grab(85.67,0.25),0.0)          # flash at cut-in
put(grab(0.0,0.2),0.02)            # pop: top tag
put(grab(15.60,1.3),t_dom-0.1)     # ding: website
put(grab(0.0,0.2),t_nhan-0.05)     # pop: "nhắn cho Trung"
wavfile.write("outro_sfx.wav",SR,(np.clip(o,-1,1)*32767).astype(np.int16))
# video: zoom 1.15 on face, captions, flash-in
z=1.15; w=round(720/z/2)*2; h=round(1280/z/2)*2; x=max(0,300-w//2); y=max(0,int(430-0.36*h))
fc=(f"[0:v]trim={A}:{B},setpts=PTS-STARTPTS,fps=24,crop={w}:{h}:{x}:{y},scale=1080:1920:flags=lanczos,cas=0.7,setsar=1,"
    f"fade=t=in:st=0:d=0.22:color=white,ass=outro.ass:fontsdir=/root/.fonts,fade=t=out:st={D-0.4:.2f}:d=0.4[v];"
    f"[0:a]atrim={A}:{B},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=0.01,afade=t=out:st={D-0.15:.2f}:d=0.15[va];"
    f"[1:a]aresample=48000,volume=5dB[sx];[va][sx]amix=inputs=2:duration=first:normalize=0[a]")
subprocess.run(["ffmpeg","-v","error","-y","-i",U,"-i","outro_sfx.wav","-filter_complex",fc,"-map","[v]","-map","[a]","-c:v","libx264","-crf","12","-preset","medium","-pix_fmt","yuv420p","-r","24","-c:a","aac","-b:a","192k","outro_v16.mp4"],check=True)
print("outro",D,"dom@",t_dom,"nhan@",t_nhan)
