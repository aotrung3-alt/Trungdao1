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
def D(b,r,h,c,b2,r2,c2): return ('D',b,r,c,h,(b2,r2,c2))
def V(b,r,h,x=200): return ('T',b,r,(x,2,684),h)
TBL=(0,170,790)
# footage time: t = 5:13 recording, 1000+t = clip 19769 (tower next door), 2000+t = clip 19770 (row houses)
R=[ # clip, in, out, speaker crop y, layers, speed   (pauses inside are removed automatically)
('19765',.54,9.24,200,[(0,)+A,(4.55,)+S(57.5,.5,TBL),(5.78,)+S(2000.3,1.0)],1.14),
('19765',10.06,10.55,200,[(0,)+A],1.14),
('19765',11.27,28.68,200,[(0,)+A,(12.95,)+S(2016.8,.2,(0,228,500)),(15.55,)+S(229.55,.27,(508,230,480)),(20.0,)+S(1001.6,2.2),(22.8,)+S(1008.5,2.6),(25.2,)+A],1.14),
('19768',.42,15.08,0,[(0,)+V(8.2,1.3,'KIỂM CHỨNG TẬN MẮT',230),(1.72,)+C(45.48,1.1,'MỞ THẲNG BẢNG HÀNG'),(3.6,)+C(52,1.6,'CĂN CÒN SÁNG RÕ RÀNG',(0,150,800)),(5.55,)+D(147,.2,'NIÊM YẾT · THANH TOÁN SỚM',(40,110,1000),152.95,.1,(60,325,470)),(7.8,)+C(59.5,1.2,'CÒN BAO NHIÊU CĂN, THẤY HẾT',TBL),(9.9,)+D(2001,.4,'TẦNG 6 SO VỚI TẦNG 12',(290,150,800),2016.6,.3,(290,150,800)),(12.8,)+C(230.05,.15,'CÁCH SÔNG BAO NHIÊU MÉT',(500,212,480)),(14.3,)+V(1001.6,2,'TÒA BÊN CẠNH CHE NẮNG?',170)],1.15),
('19768',15.62,19.42,0,[(0,)+V(1003,4,'TÒA BÊN CẠNH CHE NẮNG?',170),(16.75,)+V(2005,5.2,'BẤM TỪNG TẦNG',408),(18.0,)+V(1008.8,3.4,'KÉO GIỜ NẮNG',170)],1.15),
# --- features carried over from the first video (voice only, fully covered)
('19676',20.45,24.95,0,[(0,)+C(63.2,1.0,'CHỈ VÀI CLICK'),(23.0,)+V(2.2,1.05,'SA BÀN ẢO 3D',230)],1.1),
('19676',25.9,28.6,0,[(0,)+V(4.25,1.6,'XOAY MỌI GÓC',230),(27.0,)+C(8.2,1.1,'GHI TÊN TỪNG VỊ TRÍ',(150,20,880))],1.1),
('19738b',19.74,23.5,0,[(0,)+C(66.2,.4,'CÙNG DIỆN TÍCH, KHÁC THIẾT KẾ',(40,110,1000)),(22.05,)+C(107,1.5,'ĐƠN GIÁ CHÊNH NHIỀU',(140,130,830))],1.1),
('19738',24.42,27.95,0,[(0,)+C('ch06.png',0,'CĂN KHÔNG VUÔNG')],1.1),
('19682',3.98,9.3,0,[(0,)+C(144.0,1.0,'CHỌN CĂN BẤT KỲ'),(6.05,)+V(275.7,2.2,'BẤM VÀO LÀ ĐI'),(7.85,)+V(288.6,2.2,'NHƯ XEM NHÀ MẪU')],1.1),
('19681',0,6.0,0,[(0,)+V(292.3,1.5,'TỰ ĐI TỪNG PHÒNG'),(1.2,)+V(297.5,2.6,'XOAY 360 ĐỘ'),(3.05,)+C(283.6,1.3,'BẤM TỰ CHẠY',(230,10,620)),(4.65,)+D(301,1.4,'SƠ ĐỒ Ở GÓC MÀN HÌNH',Full,301,1.4,(800,85,285))],1.12),
('19681',6.55,9.65,0,[(0,)+V(305.5,1.5,'NỘI THẤT / BÀN GIAO',180),(8.05,)+D(308.6,1.3,'BẤM LÀ ĐỔI',Full,308.6,1.3,(240,45,420))],1.1),
('19678',.3,4.95,0,[(0,)+C(64.4,.9,'BẤM CĂN NÀO RA CĂN ĐÓ'),(2.45,)+D(66.2,.2,'DIỆN TÍCH · HƯỚNG · VIEW',(40,110,1000),151.5,.1,(60,325,470))],1.12),
('19678',7.2,9.85,0,[(0,)+C(151.5,.25,'XEM TUỔI · PHONG THỦY',(465,280,570)),(8.7,)+C(151.5,.25,'HỢP HAY KHÔNG?',(468,345,510))],1.05),
('19677',0,4.15,0,[(0,)+C(156.2,1.5,'SO SÁNH TỐI ĐA 4 CĂN'),(2.35,)+C(106,3.2,'ƯU · NHƯỢC ĐIỂM · GIÁ',(140,130,830))],1.0),
('19679',0,3.95,0,[(0,)+V(17.6,3.2,'NGÀY · HOÀNG HÔN · ĐÊM'),(2.5,)+V(33.3,2.2,'BẮN PHÁO HOA',130)],1.0),
('19764',.44,9.3,200,[(0,)+A],1.12),
]
def gaps(k,a,b,th=-37,mn=.27):
    w=np.frombuffer(wave.open(k+'.wav').readframes(10**9),np.int16)/32768.; o=[]; st=None
    for t in np.arange(a,b,.02):
        q=20*np.log10(np.sqrt((w[int((t-.01)*16000):int((t+.03)*16000)]**2).mean())+1e-6)<th
        if q and st is None: st=t
        if not q and st is not None:
            if t-st>mn and st>a+.1: o.append((st,t))
            st=None
    return o
T=[];E0=[]
for k,a,b,y,L,sp in R:
    p=a; used={}
    for g0,g1 in gaps(k,a,b)+[(None,None)]:
        e=b if g0 is None else round((g0+.06)*24)/24
        T.append((k,p,e,y,L,sp)); l0=[x for x in L if x[0]<=p+1e-6][-1]; E0.append(used.get(l0[0],0))
        for i,x in enumerate(L):
            lo=max(x[0],p); hi=min(L[i+1][0] if i+1<len(L) else 99,e)
            if hi>lo: used[x[0]]=used.get(x[0],0)+hi-lo
        if g1: p=round((g1-.05)*24)/24
SP=[x[5] for x in T]; T=[x[:5] for x in T]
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
HL={KEY,'Essence','Peak,','LUMIÈRE','duy','nhất','nhất.','sông','Hồng.','km.','sáng','kiểm','chứng','nắng','mét?','liền','kề','bảng','hàng','ngay.','2028','4','360','độ','laptop','điện','thoại','trọn','mặt','bằng','pháo','hoa.','view,','mẫu.','vuông'}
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
XC={'19738':[(1.0,2.16,'Anh chị tìm hiểu'),(2.16,2.9,'LUMIÈRE Essence Peak'),(2.9,4.16,'mà không có nhiều thời gian'),(4.16,4.95,'đi xem thực tế.'),
(10.0,11.3,'Mà căn giá trị lớn'),(11.3,12.78,'thì không thể xem qua loa được,'),(13.02,13.95,'vì giá chênh'),(16.55,17.4,'rất nhiều giữa từng tầng'),(17.42,18.25,'và hướng view.'),
(24.45,25.4,'Mấy căn không vuông'),(25.4,26.8,'thì không biết'),(26.82,27.95,'trong nhà nhìn thế nào?')],
'19738b':[(19.78,20.72,'Cùng diện tích'),(20.72,21.65,'mà khác thiết kế,'),(22.1,23.4,'đơn giá cũng chênh nhiều.')],
'19765':[(.54,1.0,'Đi mua'),(1.0,2.2,'LUMIÈRE Essence Peak,'),(2.3,3.02,'anh chị đừng vội'),(3.02,4.08,'tin ngay lời sale'),(4.08,4.62,'bảo căn này'),(4.62,5.7,'là duy nhất,'),(5.78,6.88,'hay tầng thấp'),(6.88,7.68,'nhưng view đã vượt qua'),(7.68,9.0,'dãy liền kề rồi.'),
(10.1,10.5,'Nghe thì'),(11.28,12.9,'rẻ hơn tầng trên vài trăm triệu,'),(13.1,13.95,'hay bảo căn này'),(13.95,15.3,'view sông Hồng.'),(15.6,16.68,'Nhưng thực tế,'),(16.9,17.9,'từ ban công ra tới sông'),(17.9,19.6,'cách cả vài km.'),
(20.3,21.36,'Rồi chuyện căn này'),(21.36,22.7,'chếch hướng nào nhiều hơn,'),(22.9,23.7,'có thật được tòa bên cạnh'),(23.7,24.95,'che nắng chưa,'),(25.2,26.2,'không kiểm chứng kỹ,'),(26.3,27.1,'đến lúc nhận nhà'),(27.1,28.6,'lại chẳng như mình tưởng tượng.')],
'19768':[(.42,1.6,'Thay vì nghe lời nói miệng,'),(1.72,2.38,'anh chị mở thẳng'),(2.38,3.3,'bảng hàng lên.'),(3.8,5.4,'Căn nào còn sáng rõ ràng,'),(5.62,6.24,'giá niêm yết'),(6.24,7.4,'với thanh toán sớm ghi sẵn,'),(7.95,9.2,'khỏi lo chuyện căn duy nhất.'),(10.3,11.0,'Muốn biết tầng thấp'),(11.0,12.6,'đã vượt dãy liền kề chưa?'),(13.0,14.2,'Cách sông bao nhiêu mét?'),(14.35,15.06,'Hay tòa bên cạnh'),(15.62,16.6,'có che nắng không?'),(17.0,17.9,'Cứ bấm từng tầng'),(17.9,18.6,'rồi kéo giờ nắng'),(18.6,19.4,'là thấy ngay.')],
'19764':[(.44,1.18,'Muốn tự kiểm chứng hết'),(1.18,2.2,'trước khi xuống tiền,'),(2.55,2.95,'anh chị vào'),(4.6,5.8,'xem sa bàn ảo.'),(6.2,6.8,'Ưng căn nào'),(6.8,7.62,'để lại thông tin'),(7.62,8.5,'em hỗ trợ nhé.')]}
for k,l in XC.items(): caps+=[(k,)+x for x in l]
for k,s in CAP.items():
    w=words(k); j=0
    for ph in s.split('|'):
        m=len(ph.split()); caps.append((k,w[j]['s'],w[j+m-1]['e'],ph.replace('@',KEY))); j+=m
    assert j==len(w),(k,j,len(w))
def otime(k,t):
    for (kk,a,b,_,_),sp,(f0,n) in zip(T,SP,segs):
        if kk==k and a-.02<=t<=b: return f0/24+(t-a)/sp
    c=[(a-t,f0/24) for (kk,a,b,_,_),(f0,n) in zip(T,segs) if kk==k and a>t]   # inside a removed pause: snap to the next word
    if c: return min(c)[1]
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
def bro(B,b,r,c,el,PH=PH):
    if not isinstance(b,str): B,b=B[int(b//1000)],b%1000
    x,y,w=c; q=W/PH
    if isinstance(b,str):   # still image overlay, slow push-in; r = seconds already shown
        im=cv2.imread(b); h0,w0=im.shape[:2]; z=1-.012*(el+r); w2=w0*z; h2=h0*z; k=W/w2
        return cv2.warpAffine(cv2.GaussianBlur(im,(0,0),.7),np.float32([[k,0,-(w0-w2)*.5*k],[0,k,(PH-h0*k)*.5]]),(W,PH),flags=cv2.INTER_AREA,borderValue=(255,255,255))
    B.set(cv2.CAP_PROP_POS_FRAMES,int((b+el*r)*24)); im=B.read()[1]
    z=1-.02*min(el,3); w2=w*z; h2=w2/q; x+=(w-w2)/2; y=max(0,min(y+(w/q-h2)/2,718-h2))
    M=np.float32([[W/w2,0,-x*W/w2],[0,W/w2,-y*W/w2]])
    return cv2.warpAffine(im,M,(W,PH),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
POL=['ƯU ĐÃI 20% cho khách Masterise Global Gate & người thân','CỘNG THÊM CK 17% khi thanh toán sớm','HOẶC CỘNG THÊM CK 8% khi thanh toán tiến độ','Ký HĐMB đến 31/01/2027','VAY 70% · HTLS 0%','HỖ TRỢ PHÍ QUẢN LÝ 24 THÁNG']
def _tick():
    f=F(38,'Bold'); d=ImageDraw.Draw(Image.new('RGB',(9,9))); g=70; L=int(sum(d.textlength(p,font=f)+g for p in POL)); im=Image.new('RGB',(L,76),(8,22,48)); d=ImageDraw.Draw(im); x=g/2
    for i,p in enumerate(POL):
        d.text((x,38),p,font=f,anchor='lm',fill=GOLD if i%2==0 else (255,255,255)); x+=d.textlength(p,font=f)+g
        d.polygon([(x-g/2-9,38),(x-g/2,29),(x-g/2+9,38),(x-g/2,47)],fill=GOLD)
    a=np.array(im)[...,::-1]; a=np.concatenate([a]*(2+W//L),1)
    t='LUMIÈRE Essence Peak'; f=F(32); w=int(d.textlength(t,font=f))+44; p=Image.new('RGB',(w,76),GOLD); ImageDraw.Draw(p).text((w/2,38),t,font=f,anchor='mm',fill=(8,22,48))
    return a,L,np.array(p)[...,::-1]
TK,TL,TP=_tick(); TY=150
def ticker(fr,n):
    o=int(n*6.5-TP.shape[1]+10)%TL; fr[TY:TY+76]=TK[:,o:o+W]; fr[TY:TY+76,:TP.shape[1]]=TP; fr[TY-3:TY]=GOLD[::-1]; fr[TY+76:TY+79]=GOLD[::-1]
def render(ids,tag):
    P=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','24','-i','-','-c:v','libx264','-crf','18','-preset','fast','-threads','1','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-vf','scale=out_color_matrix=bt709',f'p{tag}.mp4'],stdin=subprocess.PIPE)
    B=[cv2.VideoCapture(f) for f in('B24.avi','B69.avi','B70.avi')]
    for i in ids:
        k,a,b,y0,LL=T[i]; n=segs[i][1]
        src=cv2.VideoCapture(k+'.mp4'); f0=round(a*24); src.set(cv2.CAP_PROP_POS_FRAMES,f0); f=None; pos=f0
        for j in range(n):
            t=a+j/24*SP[i]; want=round(t*24)
            while pos<=want:
                ok,g=src.read(); pos+=1; f=g if ok else f
            L=[x for x in LL if x[0]<=t+1e-6][-1]; t0=max(L[0],a); el=t-t0+(E0[i] if L[0]<=a+1e-6 else 0); kd=L[1]
            # alternate punch-in hides the jump cuts
            if kd=='A':
                z=(1.06 if i%2 else 1.0)+.006*el; w=720/z; h=1280/z; x=(720-w)/2; y=(1280-h)*.3
                fr=cv2.warpAffine(f,np.float32([[W/w,0,-x*W/w],[0,W/w,-y*W/w]]),(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
            elif kd=='S':
                # policy ticker on its own dark strip, footage below it, speaker under that
                Y1,Y2=232,892; im=bro(B,*L[2:5],el,Y2-Y1); bg=cv2.GaussianBlur(cv2.resize(im,(160,98)),(0,0),6)
                fr=np.empty((H,W,3),np.float32); fr[:Y1]=cv2.resize(bg[:30],(W,Y1),interpolation=cv2.INTER_CUBIC).astype(np.float32)*.3+np.float32([22,12,5]); fr[Y1:Y2]=im
                fr[Y2:]=cv2.resize(f[y0:y0+685],(W,H-Y2),interpolation=cv2.INTER_CUBIC); fr[Y2-3:Y2+3]=GOLD[::-1]
                if el<.17 and LL[max(0,LL.index(L)-1)][1]=='A':
                    e=1-(1-el/.17)**2; full=cv2.resize(f,(W,H),interpolation=cv2.INTER_LINEAR).astype(np.float32); fr=full*(1-e)+fr*e
            else:
                P1={'C':[(560,720)],'T':[(370,1130)],'D':[(370,560),(946,560)]}[kd]; src_=[L[2:5]]+([L[6]] if kd=='D' else [])
                ims=[bro(B,*p,el,h) for p,(_,h) in zip(src_,P1)]
                s=cv2.resize(ims[0],(160,107)); s=cv2.GaussianBlur(s,(0,0),6)[:,50:110]
                fr=cv2.resize(s,(W,H),interpolation=cv2.INTER_CUBIC).astype(np.float32)*.42+np.float32([22,12,5])
                for im,(Y,h) in zip(ims,P1): fr[Y:Y+h]=im; fr[Y-4:Y]=GOLD[::-1]; fr[Y+h:Y+h+4]=GOLD[::-1]
                paste(fr,head_img(L[5]),370 if kd=='C' else 229,min(1,el/.15+.2))
            if k=='19764' and t>=2.92: paste(fr,box_img(KEY,'Tự kiểm chứng trên sa bàn ảo 3D'),1290,min(1,(t-2.92)/.2))
            ticker(fr,segs[i][0]+j)
            for q,(ck,s,e,tx) in enumerate(caps):
                if ck==k:
                    nx=caps[q+1][1] if q+1<len(caps) and caps[q+1][0]==k else 99
                    if s-.05<=t<min(e+.35,nx-.05): paste(fr,cap_img(tx),1545)
            P.stdin.write(np.clip(fr,0,255).astype(np.uint8).tobytes())
    P.stdin.close();P.wait()
if __name__=='__main__':
    if sys.argv[1]=='a': audio(); print('total',TOT/24,[round(s[0]/24,2) for s in segs])
    else: render(range(int(sys.argv[1]),int(sys.argv[2])),sys.argv[1].zfill(2))
