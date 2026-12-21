import json,re
W=[list(w) for w in json.load(open("v4_words.json"))]
# merge "20" "%" and fix spellings
out=[]
for w in W:
    if w[2]=="%" and out: out[-1][2]+="%"; out[-1][1]=w[1]; continue
    out.append(w)
W=out
for i,w in enumerate(W):
    w[2]=w[2].replace("Esson","Essence")
    if w[2]=="xa" and i+1<len(W) and W[i+1][2].startswith("bàn"): w[2]="sa"
def ts(t):
    t=max(0,t); h=int(t//3600); m=int(t%3600//60); s=t%60
    return f"{h}:{m:02d}:{s:05.2f}"
# chunk captions
chunks=[];cur=[]
for w in W:
    cur.append(w)
    txt=" ".join(x[2] for x in cur)
    if re.search(r"[.,!?]$",w[2]) or len(cur)>=4 or len(txt)>=18:
        chunks.append(cur);cur=[]
if cur: chunks.append(cur)
Y=lambda t: 985
ev=[]
for ci,c in enumerate(chunks):
    nxt=chunks[ci+1][0][0] if ci+1<len(chunks) else c[-1][1]+0.6
    cend=min(c[-1][1]+0.35,nxt)
    for wi,w in enumerate(c):
        st=w[0]; en=c[wi+1][0] if wi+1<len(c) else cend
        if wi==0 and ci>0: st=max(st,chunks[ci-1][-1][1]) if False else st
        parts=[]
        for wj,x in enumerate(c):
            t=x[2]
            parts.append(r"{\c&H0000E5FF&}"+t+r"{\c&H00FFFFFF&}" if wj==wi else t)
        pre=r"{\an5\pos(360,%d)"%Y(st)
        if wi==0: pre+=r"\fscx85\fscy85\t(0,90,\fscx100\fscy100)"
        ev.append((st,en,"Cap",pre+"}"+" ".join(parts)))
# ensure captions don't overlap: clip each event end to next event start
ev.sort(key=lambda e:e[0])
for i in range(len(ev)-1):
    ev[i]=(ev[i][0],min(ev[i][1],ev[i+1][0]),ev[i][2],ev[i][3])
POP=r"\fscx60\fscy60\alpha&HFF&\t(0,110,\fscx108\fscy108\alpha&H00&)\t(110,190,\fscx100\fscy100)"
def tag(a,b,txt,y=150,style="Tag"): ev.append((a,b,style,r"{\an5\pos(360,%d)%s\fad(0,120)}%s"%(y,POP,txt)))
def big(a,b,txt,y=245,style="Big",delay=0):
    d=int(delay*1000)
    ev.append((a,b,style,r"{\an5\pos(360,%d)\fscx60\fscy60\alpha&HFF&\t(%d,%d,\fscx108\fscy108\alpha&H00&)\t(%d,%d,\fscx100\fscy100)\fad(0,120)}%s"%(y,d,d+110,d+110,d+190,txt)))
# ---- talking-head section ----
tag(0.00,6.30,"CÓ NGƯỜI THÂN ĐÃ MUA")
big(0.00,6.30,"MASTERISE CỔ LOA?",delay=0.25)
big(6.40,9.05,"KHÔNG PHẢI\\NXUỐNG GIÁ",y=200)
big(9.10,11.55,"MÀ LÀ\\N{\\c&H0000E5FF&}ĐẶC QUYỀN",y=200)
tag(11.64,15.55,"QUÀ TRI ÂN TỪ CĐT")
big(11.90,15.55,"MASTERISE HOMES",delay=0.2)
tag(15.60,22.15,"ƯU ĐÃI ĐẶC QUYỀN TRI ÂN",y=110)
ev.append((15.60,22.15,"Huge",r"{\an5\pos(360,220)\fscx40\fscy40\alpha&HFF&\t(0,140,\fscx118\fscy118\alpha&H00&)\t(140,260,\fscx100\fscy100)\fad(0,120)}-20%"))
tag(16.90,19.85,"Lumière Essence Peak · Global Gate",y=335,style="Sub")
tag(19.90,22.15,"Trước VAT & kinh phí bảo trì",y=335,style="Sub")
big(22.22,24.05,"KHÔNG PHẢI\\NAI CŨNG ĐƯỢC",y=200,style="BigRed")
big(24.10,25.50,"PHẢI ĐỦ\\N{\\c&H0000E5FF&}4 ĐIỀU KIỆN",y=200)
def cond(a,b,n,txt):
    tag(a,b,f"ĐIỀU KIỆN {n}/4",y=130)
    big(a,b,txt,y=235,style="Card",delay=0.1)
cond(25.54,27.84,1,"Chỉ áp dụng tại\\NLumière Essence Peak")
cond(27.86,33.40,2,"Đã mua căn cao tầng\\NMasterise tại Global Gate")
cond(33.44,42.02,2,"+ Người thân: bố mẹ, anh chị em,\\Ncon ruột, bố mẹ chồng/vợ...")
cond(42.06,47.40,3,"Ký HĐMB muộn nhất\\N{\\c&H0000E5FF&}31/01/2027")
big(47.46,49.40,"LƯỚT SÓNG?\\NBỎ QUA NHÉ!",y=200,style="BigRed")
cond(49.44,54.15,4,"Không được chuyển nhượng\\Ncho tới khi bàn giao")
big(54.20,56.60,"ĐỪNG CHỌN CĂN\\NQUA TỜ GIẤY",y=200)
tag(56.64,58.50,"MỞ SA BÀN ẢO 3D",y=200)
# ---- 3D sales tool section (top band y<400) ----
def feat(a,b,t1,t2=None):
    tag(a,b,"SA BÀN ẢO 3D",y=120,style="TagDark")
    big(a,b,t1,y=215 if t2 else 245,style="Feat",delay=0.05)
    if t2: tag(a,b,t2,y=310,style="Sub")
feat(58.53,61.08,"XOAY 360°","Hồ ở đâu, đường ở đâu")
feat(61.10,63.43,"NGÀY · HOÀNG HÔN · ĐÊM")
feat(63.45,68.03,"BẢNG HÀNG TRÊN TÒA","Chọn tháp · chọn tầng · căn còn trống")
feat(68.05,73.83,"SO SÁNH 4 CĂN","Diện tích · hướng · tầm nhìn")
feat(73.85,76.43,"BƯỚC RA BAN CÔNG")
feat(76.45,78.43,"ĐỔI TẦNG · ĐỔI VIEW")
feat(78.45,81.13,"KÉO THANH GIỜ","Xem lúc nào nắng chiếu vào")
feat(81.15,85.65,"NHÃN KHOẢNG CÁCH","Sông Hồng · Cầu Tứ Liên")
feat(85.67,92.00,"THAM QUAN TRONG NHÀ","Tự đi dạo · tour tự động · full nội thất / bàn giao")
ev.append((92.04,94.65,"Huge2",r"{\an5\pos(360,230)\fscx40\fscy40\alpha&HFF&\t(0,140,\fscx112\fscy112\alpha&H00&)\t(140,260,\fscx100\fscy100)}KHÁM PHÁ\NCĂN 4 PHÒNG NGỦ"))
hdr="""[Script Info]
ScriptType: v4.00+
PlayResX: 720
PlayResY: 1280
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Be Vietnam Pro ExtraBold,50,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,5,2,5,30,30,0,1
Style: Tag,Be Vietnam Pro Black,36,&H00000000,&H00000000,&H0000E5FF,&H00000000,0,0,0,0,100,100,1,0,3,12,0,5,30,30,0,1
Style: TagDark,Be Vietnam Pro Black,30,&H0000E5FF,&H0000E5FF,&H00402010,&H00000000,0,0,0,0,100,100,2,0,3,10,0,5,30,30,0,1
Style: Sub,Be Vietnam Pro Bold,30,&H00FFFFFF,&H00FFFFFF,&H00402010,&H00000000,0,0,0,0,100,100,0,0,3,10,0,5,30,30,0,1
Style: Big,Be Vietnam Pro Black,62,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,6,3,5,30,30,0,1
Style: BigRed,Be Vietnam Pro Black,62,&H00FFFFFF,&H00FFFFFF,&H001C1CD0,&H80000000,0,0,0,0,100,100,0,0,1,7,3,5,30,30,0,1
Style: Card,Be Vietnam Pro ExtraBold,42,&H00FFFFFF,&H00FFFFFF,&H00402010,&H00000000,0,0,0,0,100,100,0,0,3,16,0,5,30,30,0,1
Style: Feat,Be Vietnam Pro Black,56,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,6,3,5,30,30,0,1
Style: Huge,Be Vietnam Pro Black,120,&H0000E5FF,&H0000E5FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,9,4,5,20,20,0,1
Style: Huge2,Be Vietnam Pro Black,72,&H0000E5FF,&H0000E5FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,7,3,5,20,20,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
L=[hdr]
for a,b,s,t in ev:
    layer=0 if s=="Cap" else 1
    L.append(f"Dialogue: {layer},{ts(a)},{ts(b)},{s},,0,0,0,,{t}\n")
open("v8.ass","w").write("".join(L)); print(len(ev),"events;",len(chunks),"caption chunks")
