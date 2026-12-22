import json,subprocess,numpy as np
G=json.load(open("icon_groups.json"))
G=[g for g in G if not all(l[0]=="Sub" for l in g["lines"])]
A={"Feat":1,"Huge":1,"Huge2":1,"Big":2,"BigRed":2,"Tag":3,"TagDark":4}
W,H=1080,1920
res=[]
for g in G:
    an=min([l for l in g["lines"] if l[0] in A],key=lambda l:A[l[0]])
    t=g["t0"]+an[2]+0.5
    raw=subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i",f"color=black:s={W}x{H}:d=200:r=24","-ss",f"{t:.2f}","-vf","ass=v8.ass:fontsdir=/root/.fonts","-frames:v","1","-f","rawvideo","-pix_fmt","gray","-"],capture_output=True).stdout
    im=np.frombuffer(raw,np.uint8).reshape(H,W)
    yc=an[1]*1.5; nl=an[3].count("\\N")+1
    hh={"Tag":40,"TagDark":36,"Feat":50,"Big":52,"BigRed":52,"Huge":100,"Huge2":62}[an[0]]*1.5*nl/2+10
    sub=im[int(yc-hh):int(yc+hh)]
    ys,xs=np.nonzero(sub>40)
    box=(int(xs.min()),int(ys.min()+yc-hh),int(xs.max()),int(ys.max()+yc-hh))
    res.append(dict(t0=g["t0"],t1=g["t1"],st=an[0],dl=an[2],txt=an[3],box=box))
    print(round(g["t0"],2),an[0],box,an[3][:25])
json.dump(res,open("icon_boxes.json","w"),ensure_ascii=False)
