import numpy as np,re
from scipy.signal import butter,sosfilt
from scipy.io import wavfile
SR=48000; rng=np.random.default_rng(7)
def env(n,a,d):  # attack seconds, exp decay time-constant
    t=np.arange(n)/SR; e=np.exp(-t/d); na=max(1,int(a*SR)); e[:na]*=np.linspace(0,1,na); return e
def db(x,peak_db): return x/np.max(np.abs(x))*10**(peak_db/20)
def pop():
    n=int(0.12*SR); t=np.arange(n)/SR
    f=650*np.exp(-t/0.03)+220; ph=2*np.pi*np.cumsum(f)/SR
    x=np.sin(ph)*env(n,0.002,0.035)+0.15*rng.standard_normal(n)*env(n,0.0005,0.004)
    return db(x,-15)
def tick():
    n=int(0.06*SR); t=np.arange(n)/SR
    x=(np.sin(2*np.pi*2400*t)+0.5*np.sin(2*np.pi*3600*t))*env(n,0.0005,0.008)
    return db(x,-17)
def sweep_noise(dur,f0,f1,f2,peak,shape=2.0):
    n=int(dur*SR); x=rng.standard_normal(n); out=np.zeros(n); blk=480; zi=None
    for i in range(0,n,blk):
        p=i/n; fc=f0+(f1-f0)*min(1,p*2) if p<0.5 else f1+(f2-f1)*(p-0.5)*2
        sos=butter(2,[max(80,fc*0.5),min(20000,fc*1.6)],btype="band",fs=SR,output="sos")
        if zi is None: zi=np.zeros((sos.shape[0],2))
        out[i:i+blk],zi=sosfilt(sos,x[i:i+blk],zi=zi)
    t=np.linspace(0,1,n); e=np.sin(np.pi*t)**shape
    return db(out*e,peak)
def whoosh(big=False):
    return sweep_noise(0.55 if big else 0.32, 400,3500 if big else 2500,700, -13 if big else -20)
def riser(dur=0.9):
    n=int(dur*SR); t=np.arange(n)/SR
    f=300+1500*(t/dur)**2; s=np.sin(2*np.pi*np.cumsum(f)/SR)
    nz=sweep_noise(dur,500,4000,6000,0,shape=1)
    e=(t/dur)**2.2
    return db((0.4*s+nz)*e,-19)
def bell(f,dur=1.2):
    n=int(dur*SR); t=np.arange(n)/SR
    x=sum(a*np.sin(2*np.pi*f*m*t)*np.exp(-t/(d)) for m,a,d in [(1,1,.45),(2.0,.5,.25),(2.76,.35,.18),(5.4,.15,.08)])
    return x*env(n,0.001,10)
def ding():
    a=bell(1318.5); b=bell(1760.0); off=int(0.09*SR)
    x=np.zeros(len(b)+off); x[:len(a)]+=a; x[off:off+len(b)]+=b
    return db(x,-11)
def buzz():
    n=int(0.13*SR); t=np.arange(n)/SR
    one=np.sign(np.sin(2*np.pi*150*t))*0.6+np.sin(2*np.pi*300*t)*0.4
    one=sosfilt(butter(2,2500,fs=SR,output="sos"),one)*env(n,0.003,0.2)*np.minimum(1,(n-np.arange(n))/(0.01*SR))
    gap=np.zeros(int(0.05*SR)); x=np.concatenate([one,gap,one])
    return db(x,-16)
def sparkle():
    n=int(1.2*SR); x=np.zeros(n)
    for k in range(9):
        st=int(rng.uniform(0,0.55)*SR); f=rng.uniform(2200,5200); m=int(0.5*SR)
        t=np.arange(m)/SR; seg=np.sin(2*np.pi*f*t)*np.exp(-t/0.12)*0.6**(k%3)
        x[st:st+m]+=seg[:n-st]
    return db(x+0.5*bell(2093,1.2)[:n],-14)
def flash():
    n=int(0.08*SR); x=rng.standard_normal(n)*env(n,0.0005,0.012)
    x=sosfilt(butter(2,3000,btype="high",fs=SR,output="sos"),x)
    return db(x,-20)
def swish():
    return sweep_noise(0.22,800,2200,1200,-26)
# ---------- events from subtitle file ----------
def tsec(s): h,m,x=s.split(":"); return int(h)*3600+int(m)*60+float(x)
E=[]
for L in open("v8.ass",encoding="utf-8"):
    if not L.startswith("Dialogue:"): continue
    p=L.split(",",9); st=tsec(p[1]); sty=p[3]; txt=p[9]
    if sty=="Cap": continue
    m=re.search(r"\\alpha&HFF&\\t\((\d+),",txt); d=int(m.group(1))/1000 if m else 0
    E.append((st+d,sty))
cues=[]
for t,sty in E:
    if sty=="Huge": cues+= [(t-0.9,"riser"),(t,"ding")]
    elif sty=="Huge2": cues.append((t,"sparkle"))
    elif sty=="BigRed": cues.append((t,"buzz"))
    elif sty=="Card": cues.append((t,"tick"))
    elif sty=="Feat": cues.append((t-0.30,"whoosh"))
    elif sty in("Big","Tag"): cues.append((t,"pop"))
    # Sub / TagDark: silent (accompany others)
cues+=[(58.53-0.45,"whoosh_big"),(58.53,"flash"),(85.67-0.45,"whoosh_big")]
# soft swish on zoom cuts in talking section, if nothing else nearby
for t in (6.39,11.63,15.26,22.18,24.09,33.5,42.05,46.995,49.36):
    cues.append((t-0.06,"swish"))
cues.sort()
# de-duplicate: drop a cue if another (non-swish) cue is within 0.18s; drop feat whoosh replaced by big whoosh
keep=[]
pri={"riser":0,"whoosh_big":0,"flash":0,"ding":0,"sparkle":0,"buzz":1,"tick":2,"whoosh":3,"pop":4,"swish":5}
for c in sorted(cues,key=lambda c:pri[c[1]]):
    if c[1] in("riser","flash"): keep.append(c); continue
    win=0.6 if c[1]=="swish" else 0.35
    if any(abs(c[0]-k[0])<win and (k[1]!="flash" or c[1]=="swish") for k in keep): continue
    keep.append(c)
keep.sort()
keep+=[(86.67,'eding'),(87.61,'edoor')]
def eding():
    n=int(1.6*SR); t=np.arange(n)/SR; f=1046.5
    x=sum(a*np.sin(2*np.pi*f*m*t)*np.exp(-t/d) for m,a,d in [(1,1,.9),(2.0,.25,.4),(3.0,.12,.25),(4.2,.05,.12)])
    a=int(0.004*SR); x[:a]*=np.linspace(0,1,a)
    return db(x,-12)
def edoor():
    n=int(1.5*SR); t=np.arange(n)/SR
    nz=sosfilt(butter(2,[120,900],btype="band",fs=SR,output="sos"),rng.standard_normal(n))
    hum=0.5*np.sin(2*np.pi*95*t)+0.25*np.sin(2*np.pi*190*t)
    e=np.clip(t/0.15,0,1)*np.clip((1.25-t)/0.25,0,1)
    x=(nz*0.8+hum*0.35)*e
    th=np.zeros(n); i=int(1.22*SR); m=int(0.15*SR); tt=np.arange(m)/SR
    th[i:i+m]=np.sin(2*np.pi*70*tt)*np.exp(-tt/0.04)*0.9
    return db(x+th,-15)
GEN={"eding":eding,"edoor":edoor,"pop":pop,"tick":tick,"whoosh":whoosh,"whoosh_big":lambda:whoosh(True),"riser":riser,"ding":ding,"buzz":buzz,"sparkle":sparkle,"flash":flash,"swish":swish}
DUR=95.0; out=np.zeros(int(DUR*SR)+SR)
for t,k in keep:
    x=GEN[k](); i=int(max(0,t)*SR); out[i:i+len(x)]+=x[:len(out)-i]
    print(f"{t:6.2f} {k}")
st=np.stack([out,out],1)
wavfile.write("sfx_v13.wav",SR,(np.clip(st,-1,1)*32767).astype(np.int16))
print(len(keep),"cues")
