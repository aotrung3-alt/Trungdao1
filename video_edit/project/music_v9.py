import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=44100; BPM=96; BEAT=60/BPM; BAR=4*BEAT; DUR=95.2
rng=np.random.default_rng(3)
N=int(DUR*SR); L=np.zeros(N); R=np.zeros(N)
def hz(m): return 440*2**((m-69)/12)
def add(x,t,pan=0.0,gain=1.0):
    i=int(t*SR); 
    if i>=N: return
    x=x[:N-i]*gain; L[i:i+len(x)]+=x*np.sqrt(0.5*(1-pan)); R[i:i+len(x)]+=x*np.sqrt(0.5*(1+pan))
def adsr(n,a,d,s,r,hold):
    e=np.zeros(n); A=int(a*SR); D=int(d*SR); H=int(hold*SR); Rl=int(r*SR)
    seg=[np.linspace(0,1,A,endpoint=False),np.linspace(1,s,D,endpoint=False)]
    body=np.concatenate(seg); e[:min(n,len(body))]=body[:n]
    if H>len(body): e[len(body):min(n,H)]=s
    if H<n: e[H:min(n,H+Rl)]=np.linspace(e[H-1] if H>0 else s,0,min(n,H+Rl)-H)
    return e
def rhodes(m,dur,vel=1.0):
    n=int((dur+1.2)*SR); t=np.arange(n)/SR; f=hz(m)
    mod=np.sin(2*np.pi*f*t)*(1.8*np.exp(-t/0.25))
    x=np.sin(2*np.pi*f*t+mod)+0.25*np.sin(2*np.pi*2*f*t)*np.exp(-t/0.4)
    return x*adsr(n,0.004,1.2,0.35,0.6,dur)*np.exp(-t/2.5)*vel
def pad(m,dur):
    n=int((dur+1.5)*SR); t=np.arange(n)/SR; f=hz(m); x=0
    for dt in(-0.08,0.0,0.07): x=x+ (2*((f*(1+dt/12)*t)%1)-1)
    x=sosfilt(butter(2,1400,fs=SR,output="sos"),x)
    return x*adsr(n,0.8,0.5,0.8,1.4,dur)*0.33
def pluck(m,vel=1.0):
    n=int(0.6*SR); t=np.arange(n)/SR; f=hz(m)
    x=(np.sin(2*np.pi*f*t)+0.3*np.sin(2*np.pi*3*f*t)*np.exp(-t/0.05))*np.exp(-t/0.18)
    a=int(0.003*SR); x[:a]*=np.linspace(0,1,a); return x*vel
def bass(m,dur):
    n=int((dur+0.2)*SR); t=np.arange(n)/SR; f=hz(m)
    x=np.sin(2*np.pi*f*t)+0.15*np.sin(2*np.pi*2*f*t)
    return x*adsr(n,0.01,0.3,0.7,0.15,dur)
def kick():
    n=int(0.35*SR); t=np.arange(n)/SR; f=48+90*np.exp(-t/0.035)
    return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/0.12)
def hat(op=False):
    n=int((0.18 if op else 0.05)*SR); t=np.arange(n)/SR
    x=sosfilt(butter(2,7000,btype="high",fs=SR,output="sos"),rng.standard_normal(n))
    return x*np.exp(-t/(0.06 if op else 0.012))
def snap():
    n=int(0.2*SR); t=np.arange(n)/SR
    x=sosfilt(butter(2,[1200,5000],btype="band",fs=SR,output="sos"),rng.standard_normal(n))*np.exp(-t/0.05)
    return x+0.3*np.sin(2*np.pi*190*t)*np.exp(-t/0.04)
# progression (F major): Fmaj9, Dm9, Bbmaj9, Csus/C
prog=[(41,[53,57,60,64,67]),(38,[50,53,57,60,64]),(34,[46,50,53,57,60]),(36,[48,53,55,60,62])]
arp=[[72,76,79,77],[69,72,76,74],[70,74,77,76],[67,72,74,72]]
DRUMS_ON=58.53-BAR*0.5; ENDT=94.6
nbars=int(DUR/BAR)+1
for b in range(nbars):
    t0=b*BAR
    if t0>ENDT: break
    root,ch=prog[b%4]
    last = t0+BAR>ENDT-0.5
    for m in ch[1:]: add(pad(m,BAR),t0,pan=rng.uniform(-0.3,0.3),gain=0.18)
    for k,beat in enumerate([0,1.5,2.5] if not last else [0]):
        for j,m in enumerate(ch[1:]):
            add(rhodes(m,BEAT*(1.4 if k else 1.4),0.9 if k==0 else 0.6),t0+beat*BEAT+j*0.006,pan=(j-2)*0.15,gain=0.10)
    add(bass(root,BAR*0.45),t0,gain=0.30); 
    if not last: add(bass(root+12 if b%2 else root+7,BAR*0.2),t0+2.5*BEAT,gain=0.22)
    if t0>=6.0 and not last:
        for e in range(8):
            if e%2==0 or rng.random()<0.6:
                add(pluck(arp[b%4][e%4],0.8 if e%2==0 else 0.5),t0+e*BEAT/2,pan=0.4 if e%2 else -0.4,gain=0.05)
    if t0>=DRUMS_ON and not last:
        for beat in (0,2): add(kick(),t0+beat*BEAT,gain=0.32)
        if b%4==3: add(kick(),t0+3.5*BEAT,gain=0.2)
        for beat in (1,3): add(snap(),t0+beat*BEAT,gain=0.10)
        for e in range(8): add(hat(e==7),t0+e*BEAT/2+ (0.012 if e%2 else 0),pan=0.25,gain=0.05 if e%2 else 0.07)
    elif t0>=11.6 and not last:  # light shaker in first half
        for e in range(8): add(hat(),t0+e*BEAT/2,pan=0.3,gain=0.03 if e%2 else 0.045)
# final chord ring-out
add(pad(65,2.5),ENDT-2.0,gain=0.15); 
# reverb
ir_n=int(1.8*SR); ir=rng.standard_normal(ir_n)*np.exp(-np.arange(ir_n)/SR/0.45); ir/=np.sqrt(np.sum(ir**2))
ir=sosfilt(butter(1,5000,fs=SR,output="sos"),ir)
Lw=fftconvolve(L,ir)[:N]; Rw=fftconvolve(R,np.roll(ir,97))[:N]
L2=L+0.35*Lw; R2=R+0.35*Rw
st=np.stack([L2,R2],1)
# gentle master: highpass, normalize, fade in/out
st=sosfilt(butter(2,35,btype="high",fs=SR,output="sos"),st,axis=0)
st/=np.max(np.abs(st))/0.8
fi=int(1.0*SR); st[:fi]*=np.linspace(0,1,fi)[:,None]
fo_s=int((ENDT-1.2)*SR); fo_e=min(N,int((ENDT+0.6)*SR)); st[fo_s:fo_e]*=np.linspace(1,0,fo_e-fo_s)[:,None]; st[fo_e:]=0
wavfile.write("music_v9.wav",SR,(st*32767).astype(np.int16)); print("ok")
