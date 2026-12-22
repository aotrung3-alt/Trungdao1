import json,math,subprocess,sys,numpy as np
from PIL import Image,ImageFilter
B=json.load(open("icon_boxes.json"))
IC={0.0:"1f468-200d-1f469-200d-1f467-200d-1f466",6.4:"1f6ab",9.1:"1f451",11.64:"1f381",15.6:"1f525",22.22:"26a0",24.1:"2705",
25.54:"1f4cd",27.86:"1f3e2",33.44:"1f46a",42.06:"1f4dd",47.46:"1f3c4",49.44:"1f512",54.2:"1f645",56.64:"1f5fa",58.53:"1f504",
61.1:"1f307",63.45:"1f4ca",68.05:"2696",73.85:"1f305",76.45:"1f3d9",78.45:"2600",81.15:"1f4cf",85.67:"1f6cb",92.04:"1f3e0"}
RIGHT={15.6:"1f4b8",92.04:"1f6cf"}
SZ={"Big":125,"BigRed":125,"Feat":110,"Tag":100,"Huge":170,"Huge2":160}
cache={}
def icon(code,s):
    k=(code,s)
    if k not in cache:
        im=Image.open(f"emoji/{code}.png").convert("RGBA").resize((s,s),Image.LANCZOS)
        pad=s//4; c=Image.new("RGBA",(s+2*pad,s+2*pad),(0,0,0,0))
        sh=Image.new("RGBA",c.size,(0,0,0,0)); a=im.split()[3].point(lambda v:v*0.45)
        sh.paste((0,0,0,255),(pad+4,pad+6),a); sh=sh.filter(ImageFilter.GaussianBlur(6))
        c=Image.alpha_composite(sh,c); c.alpha_composite(im,(pad,pad)); cache[k]=c
    return cache[k]
items=[]
for b in B:
    x0,y0,x1,y1=b["box"]; nl=b["txt"].count("\\N")+1
    s=SZ[b["st"]]+(25 if nl>1 and b["st"] in("Big","BigRed") else 0)
    yc=(y0+y1)/2+6; t0=b["t0"]+b["dl"]+0.06; t1=b["t1"]
    items.append((t0,t1,IC[round(b["t0"],2)],s,max(s/2+12,x0-(44 if b["st"] in ("Huge","Huge2") else 32)-s/2),yc,0))
    rc=RIGHT.get(round(b["t0"],2))
    if rc: items.append((t0+0.08,t1,rc,s,min(1080-s/2-12,x1+44+s/2),yc,1))
    else:  items.append((t0+0.12,t1,"2728",int(s*0.62),min(1080-s*0.31-12,x1+26+s*0.31),y0+8,2))
W,HH,FPS=1080,560,24; NF=int(95.5*FPS)
def back(u):  # easeOutBack
    c=1.9; u=u-1; return 1+(c+1)*u**3+c*u**2
out=sys.stdout.buffer
for f in range(NF):
    t=f/FPS; fr=Image.new("RGBA",(W,HH),(0,0,0,0))
    for (t0,t1,code,s,xc,yc,kind) in items:
        if not(t0<=t<t1): continue
        u=min(1,(t-t0)/0.32); sc=max(0.05,back(u)); al=min(1,(t-t0)/0.1)*min(1,(t1-t)/0.15)
        ph=(t-t0)
        if kind==2: sc*=1+0.12*math.sin(ph*2*math.pi/0.9); rot=ph*40
        else: rot=7*math.sin(ph*2*math.pi/1.6+(math.pi if kind else 0))
        bob=4*math.sin(ph*2*math.pi/1.3+kind)
        im=icon(code,s); ss=max(4,int(im.width*sc))
        im2=im.resize((ss,ss),Image.BILINEAR).rotate(rot,resample=Image.BICUBIC,expand=True)
        if al<1: a=im2.split()[3].point(lambda v:int(v*al)); im2.putalpha(a)
        fr.alpha_composite(im2,(max(0,int(xc-im2.width/2)),max(0,int(yc+bob-im2.height/2))))
    out.write(fr.tobytes())
