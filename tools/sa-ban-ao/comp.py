# green-screen replacement: python3 comp.py CLIP [preview]
import cv2,numpy as np,sys,subprocess
cv2.setNumThreads(1)
n=sys.argv[1]; W,H=720,1280; FPS=24
# (clip t, sa-ban t, rate); phone crop centre x in source
MAP={
'19676':dict(ph=[(0,16,.5),(26,12,2)],lp=[(0,12,1)],cx=[(0,600)]),
'19677':dict(ph=[(0,204,1),(4.6,204,3),(7.2,226.5,1)],lp=[(0,107,1.5)],cx=[(0,700),(7.2,480)]),
'19678':dict(ph=[(0,65,.8)],lp=[(0,150.5,.4),(3,152,.1)],cx=[(0,430)]),
'19679':dict(ph=[(0,17.6,4)],lp=[(0,50,1.2)],cx=[(0,600)]),
'19681':dict(ph=[(0,290,1)],lp=[(0,290.5,2.1)],cx=[(0,600)]),
'19682':dict(ph=[(0,236,3)],lp=[(0,290.5,1)],cx=[(0,480)]),
}[n]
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
cap=cv2.VideoCapture(n+'.mp4'); F=[]
while 1:
    ok,f=cap.read()
    if not ok: break
    F.append(f)
tracks=[]; per=[]
for i,f in enumerate(F):
    m=(green(f)>45).astype(np.uint8)
    m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8))
    k,L,S,C=cv2.connectedComponentsWithStats(m); out=[]
    for j in range(1,k):
        x,y,w,h,a=S[j]
        if a<500: continue
        ct=max(cv2.findContours((L==j).astype(np.uint8),0,1)[0],key=cv2.contourArea)
        q=quad(cv2.convexHull(ct)); 
        if q is None: continue
        tw=np.linalg.norm(q[1]-q[0]);lh=(np.linalg.norm(q[3]-q[0])+np.linalg.norm(q[2]-q[1]))/2
        R=x+w>=W-3; Lf=x<=2
        dark=np.median(f[...,1][L==j])
        kind='lp'
        if lh>1.5*tw and not R and a>5000: kind='ph'
        elif a<9000 and (n!='19677' or y>820) or (lh<.62*tw and a<16000): kind='tb'
        if n=='19676' and x<200 and y>400 and kind!='ph': kind='lid'
        if n=='19682' and i>70 and y>980 and x<150: kind='tb'
        if n=='19682' and kind=='ph' and i>63: kind='lp' if x>250 else 'tb'
        if n=='19682' and i<=63 and x>350: kind='lp'
        if n=='19676' and y>1000 or n=='19679' and x<10 and y>700 and a<20000: kind='tb'
        if n=='19677' and i>=88 and x<230 and y<860 and a>9000 and lh>1.2*tw: kind='ph'
        if kind=='lp':   # screen cut by the frame edge: extend to its real width
            if R and not Lf:
                hl=np.linalg.norm(q[3]-q[0]); d=(q[1]-q[0])/tw; wd=max(tw,1.5*hl)
                e=(q[2]-q[3])/max(1,np.linalg.norm(q[2]-q[3])); q[1]=q[0]+d*wd; q[2]=q[3]+e*wd
            elif Lf and not R:
                hr=np.linalg.norm(q[2]-q[1]); wd=max(tw,1.5*hr)
                d=(q[0]-q[1])/tw; e=(q[3]-q[2])/max(1,np.linalg.norm(q[3]-q[2])); q[0]=q[1]+d*wd; q[3]=q[2]+e*wd
        out.append(dict(kind=kind,q=q,j=j,a=a))
    # biggest wins per kind, others become 'tb'
    for kd in('ph','lp'):
        c=sorted([o for o in out if o['kind']==kd],key=lambda o:-o['a'])
        for o in c[1:]: o['kind']='tb' if n!='19677' else 'lp2'
    per.append((L.astype(np.uint8),out))
# temporal smoothing of corners
for kd in('ph','lp'):
    run=[]
    def flush(run):
        if len(run)<5: return
        A=np.array([o['q'] for _,o in run]); B=A.copy(); r=3
        M=np.array([np.median(A[max(0,i-3):i+4],0) for i in range(len(A))])
        g=np.exp(-np.arange(-r,r+1)**2/4.)
        for i in range(len(A)):
            s=range(-min(r,i,len(A)-1-i),min(r,i,len(A)-1-i)+1); w=np.array([g[x+r] for x in s]); B[i]=np.tensordot(w/w.sum(),M[[i+x for x in s]],1)
        for (_,o),q in zip(run,B): o['q']=q
    for i,(_,o) in enumerate(per):
        c=[x for x in o if x['kind']==kd]
        if c and (not run or (i==run[-1][0]+1 and np.abs(c[0]['q']-run[-1][1]['q']).max()<90)): run.append((i,c[0]))
        else:
            flush(run); run=[(i,c[0])] if c else []
    flush(run)
S=cv2.VideoCapture('B24.avi'); cache={}
def src(t):
    k=int(t*24)
    if k not in cache:
        cache.clear(); S.set(cv2.CAP_PROP_POS_FRAMES,k); cache[k]=S.read()[1]
    return cache[k]
P=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s','720x1280','-r','24','-i','-','-c:v','libx264','-crf','10','-preset','veryfast','-g','12','-threads','1','-pix_fmt','yuv420p',f'c{n}.mp4'],stdin=subprocess.PIPE)
for i,f in enumerate(F):
    t=i/24; L,out=per[i]; G=green(f); o=f.astype(np.float32)
    near=np.zeros((H,W),np.uint8)
    for c in out: near|=(L==c['j']).astype(np.uint8)
    near=cv2.dilate(near,np.ones((17,17),np.uint8))
    layer=np.zeros((H,W,3),np.float32); layer[:]=(24,20,16)
    for c in sorted(out,key=lambda c:c['kind']=='ph'):
        k=c['kind']
        zone=cv2.dilate((L==c['j']).astype(np.uint8),np.ones((13,13),np.uint8))>0
        if k in('tb',):
            continue
        if k=='lid': layer[zone]=(178,186,190); continue
        mp=MAP['ph' if k=='ph' else 'lp']; m=pick(mp,t); im=src(m[1]+(t-m[0])*m[2])
        if k=='ph':
            cx=pick(MAP['cx'],t)[1]; w=int(720*.47); im=im[:,cx-w//2:cx+w//2]
        else: im=im[2:718,2:1092]
        q=c['q']; h,w=im.shape[:2]
        s=min(1,1.2*np.linalg.norm(q[3]-q[0])/h)
        if s<1: im=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); h,w=im.shape[:2]
        M=cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),np.float32(q))
        wr=cv2.warpPerspective(im,M,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        if n=='19677' and k!='ph' and i>120: wr=cv2.GaussianBlur(wr,(0,0),4)
        layer[zone]=wr[zone]
    al=np.clip((G-14)/40,0,1)*near; al=cv2.GaussianBlur(al,(3,3),0)
    # small specks (cursor dots) inside a screen
    hole=cv2.morphologyEx((al>.5).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((11,11),np.uint8))
    if n in('19681','19679'): al=np.maximum(al,cv2.erode(hole,np.ones((5,5),np.uint8)))
    nb=cv2.dilate(near,np.ones((31,31),np.uint8))>0
    lim=np.maximum(o[...,0],o[...,2]); g=o[...,1]; g[nb]=np.minimum(g,lim+3)[nb]
    wy=np.clip((np.arange(H)-640)/120,0,1)[:,None]; g[:]=g*(1-wy)+np.minimum(g,lim+2)*wy
    r=o*(1-al[...,None])+(layer*.97+4)*al[...,None]
    P.stdin.write(np.clip(r,0,255).astype(np.uint8).tobytes())
P.stdin.close();P.wait(); print(n,'ok',len(F))
