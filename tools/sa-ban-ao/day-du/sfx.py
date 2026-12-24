# synthesised sound effects placed on the edit timeline -> sfx.wav (stereo)
import numpy as np,wave
from scipy.signal import butter,sosfilt
from edit import T,SP,segs,TOT,otime
R=48000; rng=np.random.default_rng(7); buf=np.zeros((TOT*2000+R*3,2))
tt=lambda d:np.arange(int(d*R))/R
def bp(x,l,h): return sosfilt(butter(2,[l,h],'band',fs=R,output='sos'),x)
def lp(x,h): return sosfilt(butter(2,h,fs=R,output='sos'),x)
norm=lambda x:x/np.abs(x).max()
def whoosh(d=.45,up=True):
    t=tt(d); n=rng.standard_normal(len(t)); y=0; F=[300,600,1200,2400,4800]
    for i,f in enumerate(F if up else F[::-1]): y=y+norm(bp(n,f*.7,f*1.4))*np.exp(-((t/d-(.25+.12*i))/.16)**2)*(.9-.12*i)
    return norm(y*np.sin(np.pi*t/d)**.7)
def pop(f=480): t=tt(.11); return norm(np.sin(2*np.pi*(f*t+f*4*t*t))*np.exp(-t*38)*np.minimum(1,t*600))
def click():
    t=tt(.12); n=rng.standard_normal(len(t)); g=lambda s,a:a*np.where(t>=s,np.exp(-np.maximum(t-s,0)*420),0)
    return norm(bp(n,1500,7000)*(g(0,1)+g(.07,.6)))
def tick(f=2200): t=tt(.05); return norm(np.sin(2*np.pi*f*t)*np.exp(-t*130))
def bell(f=1046,d=1.1):
    t=tt(d); return norm(sum(a*np.sin(2*np.pi*f*m*t)*np.exp(-t*k) for m,a,k in((1,1,4),(2.01,.4,7),(3.0,.18,10)))*np.minimum(1,t*300))
def chime(fs=(784,988,1175,1568),gap=.08):
    y=np.zeros(int(1.9*R))
    for i,f in enumerate(fs): b=bell(f,1.5)*.6; s=int(i*gap*R); y[s:s+len(b)]+=b
    return norm(y)
def firework():
    t=tt(1.5); n=rng.standard_normal(len(t)); y=.18*np.sin(2*np.pi*(900*t+1100*t*t))*(t<.22)*np.sin(np.pi*np.minimum(t/.22,1))
    s=np.maximum(t-.24,0); y+=(t>.24)*(norm(lp(n,170))*np.exp(-s*6)+.35*norm(bp(n,500,2500))*np.exp(-s*14))
    c=(rng.random(len(t))<.0009)*rng.random(len(t)); y+=.5*norm(bp(np.convolve(c,np.exp(-np.arange(300)/50),'same'),2500,9000))*np.exp(-s*3)*(t>.4)
    return norm(y)
def keys(k=4):
    y=np.zeros(int(.7*R))
    for i in range(k): c=click()*(.7+.3*rng.random()); s=int(i*.11*R); y[s:s+len(c)]+=c
    return norm(lp(y,5000))
log=[]
def put(at,x,db,pan=0,name=''):
    db+={'click':7,'keys':8,'tick':5,'slider':5,'pop':3,'ok':3,'firework':3}.get(name,0); g=10**(db/20); s=max(0,int(at*R)); x=x*g; buf[s:s+len(x),0]+=x*min(1,1-pan); buf[s:s+len(x),1]+=x*min(1,1+pan); log.append((round(at,2),name,db))
# scene changes
prev=None; ph=''
for (k,a,b,_,LL),sp,(f0,n) in zip(T,SP,segs):
    L=[x for x in LL if x[0]<=a+1e-6][-1:]+[x for x in LL if x[0]>a+1e-6]
    for x in L:
        at=f0/24+(max(x[0],a)-a)/sp; kd=x[1]
        if prev and (kd!=prev or (kd not in 'AS' and x[5]!=ph)):
            up=kd!='A'; put(max(0,at-.2),whoosh(.45 if up else .34,up),(-18 if len(log)%2 else -21) if up else -24,.25*(-1)**len(log),'whoosh')
        prev=kd; ph=x[5] if kd not in 'AS' else ''
E=lambda k,t,x,db,nm,pan=0:put(otime(k,t),x,db,pan,nm)
E('19765',4.65,pop(480),-18,'pop'); E('19765',5.9,pop(560),-18,'pop'); E('19765',13.95,pop(520),-19,'pop'); E('19765',18.4,bell(880,.9),-22,'bell')
for i,t in enumerate((20.6,21.0,21.5,22.0)): E('19765',t,tick(1500-90*i),-23,'slider')
E('19768',2.5,click(),-14,'click')
for i,t in enumerate((3.95,4.2,4.45,4.7)): E('19768',t,pop(480+90*i),-20,'pop',-.4+.27*i)
for t in(5.7,6.45): E('19768',t,tick(1800),-20,'tick')
E('19768',9.1,chime((1046,1568),.09),-21,'ok'); E('19768',11.05,pop(420),-18,'pop'); E('19768',11.6,pop(620),-18,'pop'); E('19768',13.15,click(),-15,'click')
for i,t in enumerate((17.0,17.25,17.5,17.75)): E('19768',t,click(),-16,'click'); E('19768',t+.03,tick(900+150*i),-22,'tick')
for i in range(7): E('19768',18.1+i*.13,tick(1500-70*i),-23,'slider')
E('19738',24.5,pop(420),-17,'pop')
for t in(21.6,21.85): E('19676',t,click(),-15,'click')
E('19676',23.4,pop(560),-18,'pop')
for t,f in((.5,1046),(1.2,880),(1.9,659)): E('19679',t,bell(f,.8),-23,'bell')
E('19679',2.6,firework(),-13,'firework',-.3); E('19679',3.15,firework(),-12,'firework',.35)
E('19678',.9,click(),-14,'click')
for t in(2.55,3.35,4.4): E('19678',t,tick(1800),-21,'tick')
E('19678',7.65,keys(),-18,'keys'); E('19678',9.0,chime((1046,1568),.09),-20,'ok')
E('19677',.94,pop(500),-19,'pop')
E('19682',6.15,click(),-15,'click'); E('19682',6.7,bell(1318,1.3),-17,'elevator')
E('19681',3.42,click(),-15,'click'); E('19681',5.1,pop(600),-18,'pop'); E('19681',8.95,click(),-14,'click')
E('19764',2.95,pop(480),-13,'pop'); E('19764',3.0,bell(1568,1.),-23,'bell'); E('19764',8.1,chime(),-18,'end')
y=np.clip(buf[:TOT*2000],-1,1); y[-9600:]*=np.linspace(1,0,9600)[:,None]
w=wave.open('sfx.wav','wb'); w.setparams((2,2,R,0,'NONE','')); w.writeframes((y*32767).astype(np.int16).tobytes()); w.close()
print(len(log),'sfx'); print(sorted(log))
