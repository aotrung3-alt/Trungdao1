# clip 19768: put site-model footage on the green laptop / phone screens -> c19768.mp4
import cv2,numpy as np,subprocess
cv2.setNumThreads(4); W,H=720,1280
# (clip t, footage t, rate[, phone crop centre]); footage 1000+ = 19769, 2000+ = 19770
LP=[(0,2.5,1),(1.72,45.48,1.1),(3.6,52,1.6),(5.5,144.2,.2),(7.8,59.5,1.2),(10.0,8.2,1)]
PH=[(0,2002,.5,560),(12.8,228.6,.6,760),(14.3,1001.6,2,480),(16.6,2005,5.2,890),(18.0,1008.8,3.4,480)]
def pick(l,t):
    r=l[0]
    for x in l:
        if t>=x[0]: r=x
    return r
def green(f):
    f=f.astype(np.int16); b,g,r=f[...,0],f[...,1],f[...,2]
    return (g-np.maximum(b,r)).astype(np.float32)
def line(p,q): return np.cross([*p,1.],[*q,1.])
def quad(h):
    """hull -> 4 corners, repeatedly dropping the edge whose removal adds least area"""
    h=cv2.approxPolyDP(h,2.0,True).reshape(-1,2).astype(float)
    P=list(h)
    while len(P)>4:
        best=None
        m=len(P)
        for i in range(m):
            a,b,c,d=P[i-1],P[i],P[(i+1)%m],P[(i+2)%m]
            x=np.cross(line(a,b),line(c,d))
            if abs(x[2])<1e-9: continue
            x=x[:2]/x[2]
            if np.dot(x-b,b-a)<0 or np.dot(x-c,c-d)<0: continue
            ar=abs(np.cross(np.append(b-x,0),np.append(c-x,0))[2])/2
            if best is None or ar<best[0]: best=(ar,i,x)
        if best is None: return None
        _,i,x=best; j=(i+1)%m
        P[i]=x; P.pop(j)
    if len(P)<4: return None
    P=np.array(P); c=P.mean(0); a=np.arctan2(*(P-c).T[::-1]); P=P[np.argsort(a)]
    return np.roll(P,-np.argmin(P.sum(1)),0)      # TL TR BR BL

cap=cv2.VideoCapture('19768.mp4'); F=[]
while 1:
    ok,f=cap.read()
    if not ok: break
    F.append(f)
K=np.ones; per=[]
for i,f in enumerate(F):
    m=(green(f)>45).astype(np.uint8); m=cv2.morphologyEx(cv2.morphologyEx(m,cv2.MORPH_OPEN,K((5,5),np.uint8)),cv2.MORPH_CLOSE,K((7,7),np.uint8))
    late=i>12.5*24   # phone overlaps the laptop: stricter mask, no closing, so the two screens stay apart
    k,L,S,C=cv2.connectedComponentsWithStats(cv2.morphologyEx((green(f)>60).astype(np.uint8),cv2.MORPH_OPEN,K((5,5),np.uint8)) if late else m); d={}
    for j in sorted(range(1,k),key=lambda j:-S[j][4]):
        x,y,w,h,a=S[j]
        if a<4000: continue
        kd='lp' if x+w>=W-3 else 'ph'
        if kd in d or (kd=='ph' and i<10*24): continue
        q=quad(cv2.convexHull(max(cv2.findContours((L==j).astype(np.uint8),0,1)[0],key=cv2.contourArea)))
        if q is None: continue
        if kd=='lp':
            tw=np.linalg.norm(q[1]-q[0]); hl=np.linalg.norm(q[3]-q[0]); wd=max(tw,1.55*hl); u=(q[1]-q[0])/tw; e=(q[2]-q[3])/np.linalg.norm(q[2]-q[3]); q[1]=q[0]+u*wd; q[2]=q[3]+e*wd
        d[kd]=q
    per.append((m,d))
first=int(12.6*24)   # phone is in front of the laptop from here: hold its last clean outline
hold=np.median([per[i][1]['lp'] for i in range(first-10,first) if 'lp' in per[i][1]],0); print('hold from',first/24,hold.round().tolist())
for i in range(first,len(per)): per[i][1]['lp']=hold.copy()
for kd in('lp','ph'):
    idx=[i for i in range(len(per)) if kd in per[i][1]]; A={i:per[i][1][kd] for i in idx}
    for i in idx:
        w=[A[x] for x in range(i-4,i+5) if x in A]; per[i][1][kd]=np.median(w,0)
    A={i:per[i][1][kd] for i in idx}
    for i in idx:
        r=[x for x in range(i-2,i+3) if x in A]; g=np.array([np.exp(-(x-i)**2/3.) for x in r]); per[i][1][kd]=np.tensordot(g/g.sum(),np.array([A[x] for x in r]),1)
    print(kd,len(idx),idx[0]/24,idx[-1]/24)
S=[cv2.VideoCapture(x) for x in('B24.avi','B69.avi','B70.avi')]; cache={}
def src(t):
    if t not in cache:
        cache.clear(); c=S[int(t//1000)]; c.set(cv2.CAP_PROP_POS_FRAMES,int(t%1000*24)); cache[t]=c.read()[1]
    return cache[t]
P=subprocess.Popen('ffmpeg -v error -y -f rawvideo -pix_fmt bgr24 -s 720x1280 -r 24 -i - -c:v libx264 -crf 10 -preset veryfast -g 12 -pix_fmt yuv420p c19768.mp4'.split(),stdin=subprocess.PIPE)
for i,f in enumerate(F):
    t=i/24; m,d=per[i]; G=green(f); o=f.astype(np.float32); layer=np.zeros((H,W,3),np.float32); layer[:]=(24,20,16); poly=np.zeros((H,W),np.uint8)
    for kd in('lp','ph'):
        if kd not in d: continue
        q=d[kd]; r=pick(LP if kd=='lp' else PH,t); im=src(r[1]+int((t-r[0])*r[2]*24)/24)
        im=im[2:718,r[3]-169:r[3]+169] if kd=='ph' else im[2:718,2:1092]
        h,w=im.shape[:2]; s=min(1,1.2*np.linalg.norm(q[3]-q[0])/h); im=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); h,w=im.shape[:2]
        wr=cv2.warpPerspective(im,cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),np.float32(q)),(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        p=np.zeros((H,W),np.uint8); cv2.fillPoly(p,[np.int32(q.round())],1); z=cv2.dilate(p,K((11,11),np.uint8))>0
        layer[z]=wr[z]; poly|=z.astype(np.uint8)
    near=cv2.dilate(m,K((15,15),np.uint8)); near=near*np.maximum(poly,cv2.dilate(m,K((5,5),np.uint8)))
    al=cv2.GaussianBlur(np.clip((G-14)/40,0,1)*near,(3,3),0)
    nb=cv2.dilate(near,K((41,41),np.uint8))>0; lim=np.maximum(o[...,0],o[...,2]); g=o[...,1]; g[nb]=np.minimum(g,lim+3)[nb]; g[660:]=np.minimum(g,lim+2)[660:]
    P.stdin.write(np.clip(o*(1-al[...,None])+(layer*.97+4)*al[...,None],0,255).astype(np.uint8).tobytes())
P.stdin.close();P.wait();print('ok',len(F))
