import cv2,numpy as np,json,sys,subprocess,wave
from PIL import Image,ImageDraw,ImageFont
cv2.setNumThreads(1); W,H=1080,1920; PH=720
TR={}
for f in('tr_19676.json','tr_19678.json','tr_19683.json'): TR.update(json.load(open(f)))
Full=(2,2,1090)
# (clip,in,out,face_y0,[(t,kind,Btime,rate,crop(x,y,w),heading)...])
A=('A',)
def S(b,r,c=Full): return ('S',b,r,c,'')
def C(b,r,h,c=Full): return ('C',b,r,c,h)
T=[
('19676',.35,3.12,75,[(0,)+A,(1.05,)+S(8.4,1.4)]),
('19676',3.42,4.36,75,[(0,)+A]),
('19676',5.04,8.75,75,[(0,)+A]),
('19676',10.3,15.95,75,[(0,)+S(54,1.6,(0,170,790)),(14.3,)+S(222,1.2)]),
('19676',16.65,19.75,75,[(0,)+A]),
('19676',20.45,24.95,75,[(0,)+C(63.2,1.0,'CHỈ VÀI CLICK'),(23.0,)+C(2.2,1.05,'SA BÀN ẢO 3D')]),
('19676',25.9,28.6,75,[(0,)+C(4.25,1.6,'SA BÀN ẢO 3D'),(27.0,)+C(8.2,1.1,'GHI TÊN TỪNG VỊ TRÍ',(150,20,880))]),
('19679',0,3.95,0,[(0,)+A,(1.75,)+C(24,2,'NGÀY · HOÀNG HÔN · ĐÊM'),(2.5,)+C(33.3,2.2,'BẮN PHÁO HOA',(80,0,900))]),
('19679',4.6,9.5,0,[(0,)+C(45.48,1.0,'VÀO BẢNG HÀNG'),(5.85,)+C(52,1.5,'CĂN CÒN SÁNG LÊN',(0,150,800)),(6.95,)+C(57.5,.6,'GIÁ GHI NGAY TRONG Ô',(110,290,600)),(8.15,)+C(60,1.2,'MỖI MÀU MỘT LOẠI CĂN',(0,170,790))]),
('19678',.3,6.95,60,[(0,)+A,(2.45,)+S(66.2,.4),(3.25,)+S(150.9,.6,(20,330,560)),(5.05,)+S(152.3,.25,(20,330,560))]),
('19678',7.2,9.85,60,[(0,)+S(151.5,.25,(465,280,570)),(8.7,)+A]),
('19677',0,4.15,60,[(0,)+A,(2.35,)+C(106,3.2,'SO SÁNH TỐI ĐA 4 CĂN',(140,130,830))]),
('19677',4.55,9.65,60,[(0,)+A,(5.9,)+C(205.5,8,'ĐỔI VIEW TỪNG TẦNG'),(7.25,)+C(227,2.6,'KHOẢNG CÁCH THỰC TẾ',(200,130,770))]),
('19682',0,3.05,60,[(0,)+A,(1.2,)+S(237,4.2)]),
('19682',3.9,9.45,60,[(0,)+A,(6.05,)+S(275.7,3.0),(7.85,)+A]),
('19681',0,6.0,0,[(0,)+A,(4.65,)+C(296,1.6,'SƠ ĐỒ Ở GÓC MÀN HÌNH',(500,20,590))]),
('19681',6.55,9.65,0,[(0,)+C(305,1.5,'NỘI THẤT / BÀN GIAO'),(8.05,)+A]),
('19683',.22,3.62,75,[(0,)+A]),
('19683',4.2,9.5,75,[(0,)+S(2.2,1.6),(5.2,)+A]),
]
SP=[1.1,1.1,1.1,1.1,1.1,1.1,1.1,1.0,1.05,1.15,1.05,1.0,1.05,1.0,1.05,1.12,1.1,1.15,1.15]
assert len(SP)==len(T)
CAP={
'19676':"LUMIÈRE Essence Peak|2028 bàn giao,|chưa có nhà mẫu.|Muốn ưu đãi 20%|thì 31 tháng 1|phải ký.|Cùng một trục căn|lên mấy tầng,|chênh mấy trăm triệu,|view hồ lại giá khác.|Bỏ từng ấy tiền|không được xem thật|thì ai chẳng lăn tăn.|Giờ chỉ cần|vài click trên laptop|hay mở điện thoại|là xem trọn dự án.|Xoay mọi góc,|có gì đều ghi tên hết.",
'19677':"Phân vân thì đặt|4 căn cạnh nhau,|ưu nhược điểm|và giá ghi hết.|Đứng ban công|bấm từng tầng|đổi view,|bật khoảng cách|hiện rõ bao nhiêu mét.",
'19678':"Bấm vào căn nào|ra mặt bằng căn đấy.|Diện tích,|hướng ban công, view,|giá niêm yết,|giá thanh toán sớm.|Nhập năm sinh|xem tuổi|báo hợp hay không.",
'19679':"Đổi được ban ngày,|hoàng hôn, ban đêm,|thích thì bắn|cả pháo hoa.|Vào bảng hàng,|căn còn sáng lên,|giá ghi luôn trong ô,|mỗi màu một loại căn.",
'19683':"20%|cho cư dân Masterise|Global Gate|và người thân.|Xem sa bàn ảo tại|trungdaoproperty.com|hoặc liên hệ hotline nhé.",
'19681':"Tự đi từng phòng,|xoay 360 độ|hoặc bấm tự chạy|dẫn đi,|có sơ đồ ở góc,|xem đủ nội thất|hay lúc bàn giao|thì bấm đổi.",
'19682':"Kéo giờ|từ sáng tới tối|xem nắng với trời|ra sao.|Chưa có nhà mẫu|thì chọn căn, bấm vào,|đi trong nhà,|y như đi xem|căn hộ mẫu."}
KEY='trungdaoproperty.com'
GOLD=(255,205,90)
HL={'20%','2028','31','tháng','1','triệu,','4','360','độ','laptop','điện','thoại','trọn','hồ',KEY,'Essence','Peak','LUMIÈRE','mặt','bằng','pháo','hoa.','view,','mét.','hotline','mẫu.'}
F=lambda s,w='ExtraBold':ImageFont.truetype(f'fonts/BeVietnamPro-{w}.ttf',s)
def words(k):
    o=[]
    for w in TR[k]:
        if w['w'].strip() in('%','.com'): o[-1]['e']=w['e']; continue
        o.append(dict(w))
    return o
def rgba(im): return np.array(im).astype(np.float32)
def shadow(draw):
    a=Image.new('RGBA',(W,H)); draw(ImageDraw.Draw(a),1); return a
_c={}
def cap_img(txt):
    if txt in _c: return _c[txt]
    im=Image.new('RGBA',(W,150)); d=ImageDraw.Draw(im); f=F(70); ws=txt.split(); sp=d.textlength(' ',font=f)
    while sum(d.textlength(w,font=f) for w in ws)+sp*(len(ws)-1)>960: f=F(f.size-2); sp=d.textlength(' ',font=f)
    x=(W-sum(d.textlength(w,font=f) for w in ws)-sp*(len(ws)-1))/2
    for w in ws:
        d.text((x,75),w,font=f,anchor='lm',fill=GOLD if w in HL else (255,255,255),stroke_width=7,stroke_fill=(8,14,28)); x+=d.textlength(w,font=f)+sp
    _c[txt]=rgba(im); return _c[txt]
def head_img(t):
    k='h'+t
    if k in _c: return _c[k]
    im=Image.new('RGBA',(W,150)); d=ImageDraw.Draw(im); f=F(66)
    while d.textlength(t,font=f)>980: f=F(f.size-2)
    d.text((W/2,60),t,font=f,anchor='mm',fill=GOLD); d.rectangle((W/2-60,124,W/2+60,129),fill=GOLD); _c[k]=rgba(im); return _c[k]
def box_img(l1,l2):
    k='b'+l1
    if k in _c: return _c[k]
    im=Image.new('RGBA',(W,230)); d=ImageDraw.Draw(im); f1,f2=F(76),F(42,'Bold'); w=max(d.textlength(l1,font=f1),d.textlength(l2,font=f2))/2+50
    d.rounded_rectangle((W/2-w,8,W/2+w,218),34,fill=(8,22,48,235),outline=GOLD,width=4)
    d.text((W/2,82),l1,font=f1,anchor='mm',fill=GOLD); d.text((W/2,164),l2,font=f2,anchor='mm',fill=(255,255,255)); _c[k]=rgba(im); return _c[k]
def paste(fr,im,y,op=1):
    a=im[...,3:]/255*op; h=im.shape[0]; fr[y:y+h]=fr[y:y+h]*(1-a)+im[...,2::-1]*a
# timeline in frames
segs=[];n0=0
for i,(k,a,b,y0,L) in enumerate(T):
    n=round((b-a)/SP[i]*24); segs.append((n0,n)); n0+=n
TOT=n0
caps=[]
for k,s in CAP.items():
    w=words(k); j=0
    for ph in s.split('|'):
        m=len(ph.split()); caps.append((k,w[j]['s'],w[j+m-1]['e'],ph.replace('@',KEY))); j+=m
    assert j==len(w),(k,j,len(w))
def otime(k,t):
    for (kk,a,b,_,_),sp,(f0,n) in zip(T,SP,segs):
        if kk==k and a-.02<=t<=b: return f0/24+(t-a)/sp
    raise ValueError((k,t))
def audio():
    out=[]
    for (k,a,b,_,_),sp,(f0,n) in zip(T,SP,segs):
        r=subprocess.run(['ffmpeg','-v','error','-i',k+'.mp4','-ac','1','-ar','48000','-af',f'atrim={a}:{b},asetpts=PTS-STARTPTS'+(f',rubberband=tempo={sp}:formant=preserved' if sp!=1 else ''),'-f','f32le','-'],capture_output=True,check=True).stdout
        z=np.frombuffer(r,np.float32)[:n*2000]; y=np.zeros(n*2000,np.float32); y[:len(z)]=z
        v=y[np.abs(y)>.01]; y*=.1/np.sqrt((v**2).mean())
        q=480; y[:q]*=np.linspace(0,1,q); y[-q:]*=np.linspace(1,0,q); out.append(y)
    y=np.clip(np.concatenate(out),-1,1); y[-14400:]*=np.linspace(1,0,14400)
    w=wave.open('a.wav','wb'); w.setparams((1,2,48000,0,'NONE','')); w.writeframes((y*32000).astype(np.int16).tobytes()); w.close()
def bro(B,L,t,t0):
    _,kd,b,r,(x,y,w),h=L; el=t-t0
    B.set(cv2.CAP_PROP_POS_FRAMES,int((b+el*r)*24)); im=B.read()[1]
    z=1-.02*min(el,3); w2=w*z; h2=w2/1.5; x+= (w-w2)/2; y=min(y+(w/1.5-h2)/2,718-h2); y=max(y,0)
    M=np.float32([[W/w2,0,-x*W/w2],[0,W/w2,-y*W/w2]])
    return cv2.warpAffine(im,M,(W,PH),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
def render(ids,tag):
    P=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','24','-i','-','-c:v','libx264','-crf','18','-preset','fast','-threads','1','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-vf','scale=out_color_matrix=bt709',f'p{tag}.mp4'],stdin=subprocess.PIPE)
    B=cv2.VideoCapture('B24.avi')
    for i in ids:
        k,a,b,y0,LL=T[i]; n=segs[i][1]
        src=cv2.VideoCapture(('' if k=='19683' else 'c')+k+'.mp4'); f0=round(a*24); src.set(cv2.CAP_PROP_POS_FRAMES,f0); f=None; pos=f0
        for j in range(n):
            t=a+j/24*SP[i]; want=round(t*24)
            while pos<=want:
                ok,g=src.read(); pos+=1; f=g if ok else f
            L=[x for x in LL if x[0]<=t+1e-6][-1]; t0=max(L[0],a); el=t-t0; kd=L[1]
            # alternate punch-in hides the jump cuts
            if kd=='A':
                z=(1.06 if (i%2 and k=='19676') else 1.0)+.006*el; w=720/z; h=1280/z; x=(720-w)/2; y=(1280-h)*.3
                fr=cv2.warpAffine(f,np.float32([[W/w,0,-x*W/w],[0,W/w,-y*W/w]]),(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
            elif kd=='S':
                fr=np.empty((H,W,3),np.float32); fr[:PH]=bro(B,L,t,t0)
                fr[PH:]=cv2.resize(f[y0:y0+800],(W,H-PH),interpolation=cv2.INTER_CUBIC); fr[PH-3:PH+3]=GOLD[::-1]
                if el<.17 and LL[max(0,LL.index(L)-1)][1]=='A':
                    e=1-(1-el/.17)**2; full=cv2.resize(f,(W,H),interpolation=cv2.INTER_LINEAR).astype(np.float32); fr=full*(1-e)+fr*e
            else:
                im=bro(B,L,t,t0); s=cv2.resize(im,(160,107)); s=cv2.GaussianBlur(s,(0,0),6)[:, 50:110]
                fr=cv2.resize(s,(W,H),interpolation=cv2.INTER_CUBIC).astype(np.float32)*.42+np.float32([22,12,5])
                Y=560; fr[Y:Y+PH]=im; fr[Y-4:Y]=GOLD[::-1]; fr[Y+PH:Y+PH+4]=GOLD[::-1]; paste(fr,head_img(L[5]),370,min(1,el/.15+.2))
            if k=='19676' and 5.2<=t<8.75: paste(fr,box_img('ƯU ĐÃI 20%','Hạn ký: 31/01'),1290,min(1,(t-5.2)/.2))
            if k=='19683':
                if t<3.7: paste(fr,box_img('ƯU ĐÃI 20%','Cư dân Masterise Global Gate & người thân'),1290,min(1,(t-.22)/.2+.1))
                if t>=5.2: paste(fr,box_img(KEY,'Xem sa bàn ảo 3D  •  Liên hệ hotline'),1290,min(1,(t-5.2)/.2))
            for q,(ck,s,e,tx) in enumerate(caps):
                if ck==k:
                    nx=caps[q+1][1] if q+1<len(caps) and caps[q+1][0]==k else 99
                    if s-.05<=t<min(e+.35,nx-.05): paste(fr,cap_img(tx),1545)
            P.stdin.write(np.clip(fr,0,255).astype(np.uint8).tobytes())
    P.stdin.close();P.wait()
if __name__=='__main__':
    if sys.argv[1]=='a': audio(); print('total',TOT/24,[round(s[0]/24,2) for s in segs])
    else: render(range(int(sys.argv[1]),int(sys.argv[2])),sys.argv[1].zfill(2))
