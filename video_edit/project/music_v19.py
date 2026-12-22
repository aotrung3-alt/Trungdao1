import numpy as np,sys
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=44100; BPM=118; BEAT=60/BPM; BAR=4*BEAT
DUR=float(sys.argv[1]); T_TOUR=float(sys.argv[2]); T_OUT=float(sys.argv[3])
rng=np.random.default_rng(7)
N=int((DUR+1)*SR); L=np.zeros(N); R=np.zeros(N)
def hz(m): return 440*2**((m-69)/12)
def add(x,t,pan=0.0,gain=1.0):
    i=int(t*SR)
    if i>=N: return
    x=x[:N-i]*gain; L[i:i+len(x)]+=x*np.sqrt(0.5*(1-pan)); R[i:i+len(x)]+=x*np.sqrt(0.5*(1+pan))
def env(n,a,dec):
    t=np.arange(n)/SR; e=np.exp(-t/dec); A=int(a*SR); e[:A]*=np.linspace(0,1,A); return e
def keys(m,dur):
    n=int((dur+0.4)*SR); t=np.arange(n)/SR; f=hz(m)
    x=np.sin(2*np.pi*f*t+1.2*np.exp(-t/0.15)*np.sin(2*np.pi*f*t))+0.2*np.sin(2*np.pi*2*f*t)
    e=env(n,0.003,0.5); e[int(dur*SR):]*=np.linspace(1,0,n-int(dur*SR)); return x*e
def pluck(m):
    n=int(0.5*SR); t=np.arange(n)/SR; f=hz(m)
    x=np.sign(np.sin(2*np.pi*f*t))*0.3+np.sin(2*np.pi*f*t)
    x=sosfilt(butter(2,3500,fs=SR,output="sos"),x); return x*env(n,0.002,0.12)
def bass(m,dur):
    n=int((dur+0.05)*SR); t=np.arange(n)/SR; f=hz(m)
    x=np.sin(2*np.pi*f*t)+0.3*np.sin(2*np.pi*2*f*t); e=env(n,0.004,0.35); e[-int(0.04*SR):]*=np.linspace(1,0,int(0.04*SR)); return x*e
def kick():
    n=int(0.3*SR); t=np.arange(n)/SR; f=50+110*np.exp(-t/0.03)
    return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/0.11)
def noise(n,lo,hi): return sosfilt(butter(2,[lo,hi],btype="band",fs=SR,output="sos"),rng.standard_normal(n))
def clap():
    n=int(0.25*SR); t=np.arange(n)/SR; x=noise(n,900,6000)*np.exp(-t/0.06)
    for d in (0.008,0.016): x[:int(d*SR)]*=0.6
    return x
def hat(op=False):
    n=int((0.15 if op else 0.04)*SR); t=np.arange(n)/SR
    return noise(n,7000,15000)*np.exp(-t/(0.05 if op else 0.01))
# C major, bright pop: C  G  Am  F
prog=[(36,[60,64,67,72]),(43,[59,62,67,71]),(45,[60,64,69,72]),(41,[60,65,69,72])]
mel=[[79,76,79,81,79,76,74,76],[74,79,78,79,74,71,74,76],[76,72,76,79,81,79,76,72],[77,76,74,72,74,76,77,79]]
nb=int(DUR/BAR)+1
for b in range(nb):
    t0=b*BAR
    if t0>DUR: break
    root,ch=prog[b%4]; tour=T_TOUR<=t0<T_OUT; intro=t0<4*BAR
    # offbeat key stabs (bouncy)
    for e in range(8):
        if e%2==1 or e==0:
            for j,m in enumerate(ch): add(keys(m,BEAT*0.35),t0+e*BEAT/2+j*0.004,pan=(j-1.5)*0.2,gain=0.07 if e else 0.09)
    # bass: root on eighths with octave pops
    if not intro:
        for e in range(8): add(bass(root+(12 if e in (3,7) else 0),BEAT*0.42),t0+e*BEAT/2,gain=0.26 if e%2==0 else 0.18)
    else: add(bass(root,BAR*0.9),t0,gain=0.2)
    # drums
    if not intro:
        for k in range(4): add(kick(),t0+k*BEAT,gain=0.34)
        for k in (1,3): add(clap(),t0+k*BEAT,gain=0.16,pan=0.05)
        for e in range(8): add(hat(e%2==1 and tour),t0+e*BEAT/2+(0.01 if e%2 else 0),pan=0.3,gain=0.05 if e%2 else 0.035)
    else:
        for e in range(8): add(hat(),t0+e*BEAT/2,pan=0.3,gain=0.03)
    # melody pluck: whole song, extra octave layer in the apartment tour
    if not intro:
        for e,m in enumerate(mel[b%4]):
            if (b//4)%2==0 or e%2==0 or tour:
                add(pluck(m),t0+e*BEAT/2,pan=-0.3,gain=0.06)
                if tour: add(pluck(m+12),t0+e*BEAT/2+0.003,pan=0.35,gain=0.03)
ir_n=int(1.2*SR); ir=rng.standard_normal(ir_n)*np.exp(-np.arange(ir_n)/SR/0.3); ir/=np.sqrt(np.sum(ir**2))
Lw=L+0.18*fftconvolve(L,ir)[:N]; Rw=R+0.18*fftconvolve(R,np.roll(ir,131))[:N]
# level plan: low under voice, louder in the apartment tour, low under outro voice, fade out
t=np.arange(N)/SR
def ramp(x,a,b): return np.clip((x-a)/(b-a),0,1)
g=0.16+(0.62-0.16)*ramp(t,T_TOUR-0.8,T_TOUR+1.2)-(0.62-0.16)*ramp(t,T_OUT-1.0,T_OUT+0.2)
g*=np.clip((DUR-t)/2.0,0,1)*np.clip(t/1.5,0,1)
y=np.stack([Lw*g,Rw*g],1); y/=np.max(np.abs(np.stack([Lw,Rw],1)))
wavfile.write("music_v19.wav",SR,(y[:int(DUR*SR)]*0.85*32767).astype(np.int16))
print("ok")
