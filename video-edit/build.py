import subprocess, os
D = "/tmp/claude-0/s/604722660063/scratchpad/v"
FONTS = "/tmp/claude-0/s/604722660063/scratchpad/fonts"
SRC = f"{D}/full_clean.mov"
DUR = 199.25
XF = 0.10  # micro crossfade at hesitation cuts

# --- hesitation silences (orig timeline): keep 0.2s of each ---
sil = [(3.68,4.50),(5.66,6.48),(21.16,21.80),(35.06,35.58),(40.04,40.56),(61.86,62.40),
       (63.54,64.10),(82.84,83.46),(88.10,88.76),(97.46,98.02),(104.64,105.10),(106.20,106.68),
       (110.62,111.22),(115.92,116.40),(124.46,125.04),(126.78,127.40),(136.90,137.54),
       (138.10,138.78),(143.82,144.50),(181.92,182.54),(183.94,184.52)]
cuts = []
for s, e in sil:
    a, b = s + 0.10, e - 0.10
    if b - a >= 0.18:
        cuts.append((round(a, 3), round(b, 3)))

def mp(t):
    """orig time -> output time"""
    off = 0
    for a, b in cuts:
        if t >= b: off += b - a
        elif t > a: off += t - a
    return t - off

keeps = []
p = 0.0
for a, b in cuts:
    keeps.append((p, a)); p = b
keeps.append((p, DUR))
OUT_DUR = mp(DUR)

# --- dissolves at the hard cuts of the original (orig timeline) ---
hard = [(90.0, 0.30), (90.5, 0.30), (93.0667, 0.45), (155.7333, 0.45), (159.8333, 0.45)]

# --- subtitles (orig timeline) ---
subs = [
 (0.85,5.55,"Năm 2025 bán tốt quá, tiền về đều quá,","2025 was a great year — sales were strong, money kept flowing in,"),
 (5.55,8.70,"thế là tôi bắt đầu sinh ra tâm lý chủ quan.","and so I began to grow complacent."),
 (9.25,13.00,"Đầu năm 2026, tôi vẫn giữ nguyên đà hưng phấn ấy,","In early 2026, I was still riding that high —"),
 (13.00,18.40,"ăn chơi, nhảy múa, du lịch, cứ nghĩ có hàng là tự khắc có khách.","partying, dancing, travelling, sure that buyers would come as long as I had listings."),
 (19.00,21.00,"Tôi đã ngủ quên trên chiến thắng,","I fell asleep on my victory,"),
 (21.00,25.40,"ngay đúng lúc cơn sóng ngầm của thị trường âm thầm bắt đầu.","just as the market's undercurrent quietly began to stir."),
 (28.40,30.30,"Thị trường bắt đầu chậm dần.","The market began to slow down."),
 (31.30,33.05,"Đến lúc tôi giật mình nhìn lại,","By the time I woke up and looked around,"),
 (33.15,36.90,"mọi thứ đã xuống nhịp và chững giao dịch thật rồi.","everything had slowed, and deals had truly stalled."),
 (38.40,41.70,"Điện thoại bớt đổ chuông, lịch dẫn khách thưa dần.","The phone rang less; client viewings grew rare."),
 (42.40,46.70,"Cảm giác hụt hẫng và chán nản ập đến trong những buổi chiều im ắng.","Emptiness and discouragement crept in on those quiet afternoons."),
 (48.50,52.60,"Điều tôi tiếc nuối nhất năm 2026 không phải thị trường khó,","My biggest regret of 2026 wasn't a tough market,"),
 (52.65,56.30,"mà là tôi đã để trôi mấy tháng đầu năm quá chủ quan.","but letting the first months of the year slip by in complacency."),
 (57.40,60.20,"Bài học đắt giá nhất mà tôi và anh em nhận ra:","The most costly lesson my team and I learned:"),
 (60.80,66.20,"khi nước rút, ai không có nền tảng vững sẽ bị bỏ lại ngay lập tức.","when the tide goes out, those without solid foundations are left behind at once."),
 (67.70,71.10,"May mắn lớn nhất của tôi trong giai đoạn chông chênh ấy","My greatest fortune in that shaky period"),
 (71.30,73.80,"là không phải loay hoay đi một mình.","was not having to struggle alone."),
 (76.60,78.70,"Chính lúc thị trường trầm lắng nhất,","Right when the market was at its quietest,"),
 (79.00,82.75,"Câu lạc bộ Ngôi sao Masterise Homes đã đồng hành cùng thành viên","the Masterise Homes Star Club stood by its members"),
 (82.75,85.40,"qua những khóa học cực kỳ thực chiến —","through truly hands-on, practical courses —"),
 (86.40,90.00,"từ kỹ năng edit video, cách lên sóng livestream,","from video editing skills to going live on livestream,"),
 (90.80,92.70,"cho đến nghệ thuật kể chuyện","to the art of storytelling"),
 (93.00,95.50,"sao cho chạm đúng cảm xúc khách hàng.","that truly touches the client's heart."),
 (96.30,99.50,"Những buổi học ấy thực sự như một gáo nước mát","Those sessions were like a splash of cool water"),
 (99.90,102.30,"đánh thức tinh thần chiến đấu của tôi.","that reawakened my fighting spirit."),
 (103.60,108.10,"Tôi hiểu rằng bán bất động sản thời nay không thể trông chờ vào may mắn.","I realised that selling real estate today can't depend on luck."),
 (108.80,112.30,"Khách hàng cần câu chuyện thật và con người thật.","Clients want real stories and real people."),
 (113.50,115.85,"Thay vì ngồi than vãn chờ thị trường ấm lại,","Instead of complaining and waiting for the market to warm up,"),
 (115.85,118.55,"nửa cuối năm 2026, tôi và cộng sự","in the second half of 2026, my partners and I"),
 (118.55,121.50,"chọn cách cúi đầu mài đao trước trận chiến.","chose to keep our heads down and sharpen our blades before the battle."),
 (122.00,124.30,"Thành tựu khiến tôi tự hào nhất năm nay","The achievement I'm proudest of this year"),
 (124.30,126.75,"không chỉ là những giao dịch giữ nhịp,","isn't just the deals that kept us going,"),
 (126.75,130.00,"mà là một phiên bản hoàn toàn mới của chính mình.","but a completely new version of myself."),
 (132.70,136.80,"Mọi công cụ được chuẩn bị kỹ lưỡng để khách hàng chạm tới dự án nhanh hơn,","Every tool carefully prepared so clients can reach each project faster,"),
 (136.80,140.50,"minh bạch hơn và tin tưởng đội ngũ chúng ta hơn.","more transparently, and with greater trust in our team."),
 (141.40,146.40,"Tiến tới năm 2027, tôi mang theo một khát vọng rõ ràng:","Heading into 2027, I carry one clear ambition:"),
 (146.90,150.40,"bứt phá mạnh mẽ bằng nội lực và công nghệ.","a powerful breakthrough through inner strength and technology."),
 (151.30,156.40,"Tôi mong muốn nhà phát triển dự án Masterise Homes cùng Câu lạc bộ Ngôi sao","I hope that developer Masterise Homes and the Star Club"),
 (156.40,160.40,"tiếp tục mở rộng các khóa đào tạo nội dung số chuyên sâu,","will keep expanding in-depth digital content training,"),
 (160.90,163.75,"để chúng tôi có thêm kiến thức về công nghệ","so we can gain more knowledge of technology"),
 (163.80,166.10,"cũng như kỹ năng bán hàng chuyên nghiệp,","as well as professional sales skills,"),
 (166.60,169.80,"gắn kết bền chặt cùng Masterise Homes.","and stay closely bound with Masterise Homes."),
 (171.25,172.95,"2026 khiến tôi tỉnh táo lại,","2026 brought me back to my senses,"),
 (172.95,177.45,"còn Câu lạc bộ Ngôi sao Masterise Homes giúp tôi mài đao sắc bén nhất","and the Masterise Homes Star Club helped me hone my blade to its sharpest"),
 (177.45,179.80,"để chuẩn bị cho trận chiến mới.","to prepare for the new battle."),
 (180.40,183.75,"Vũ khí đã sẵn sàng, đội ngũ đã vào vị trí,","Weapons ready, the team in position,"),
 (183.75,189.60,"tất cả đã hội tụ cho trận chiến 2027 bứt phá ngoạn mục phía trước.","all gathered for a spectacular breakthrough in the 2027 battle ahead."),
 (190.85,194.70,"Nếu bạn cũng đang miệt mài mài đao cho trận chiến 2027,","If you too are tirelessly sharpening your blade for 2027,"),
 (194.70,198.90,"hãy chia sẻ video này để chúng ta tiếp lửa cho nhau nhé!","share this video so we can keep each other's fire burning!"),
]
RAISED = (0, 0)  # burned-in captions removed, subtitles at normal position

# --- chapter / title text (orig timeline) ---
titles = [
 (0.5, 6.2, "HÀNH TRÌNH BỀN VỮNG 2026", "Mài Đao Trước Trận Chiến", "Sharpening the Blade", "big"),
 (25.5, 28.9, "NHÌN LẠI 2026", "Cơn Sóng Ngầm", "The Undercurrent", "ch"),
 (56.4, 60.4, "TIẾC NUỐI & BÀI HỌC", "Bài Học Đắt Giá", "A Costly Lesson", "ch"),
 (73.7, 77.0, "SỰ GẮN KẾT", "Không Đi Một Mình", "Never Alone", "ch"),
 (112.4, 116.6, "HÀNH ĐỘNG", "Cúi Đầu Mài Đao", "Heads Down, Blades Sharp", "ch"),
 (130.0, 133.4, "THÀNH TỰU & TỰ HÀO", "Phiên Bản Mới", "A New Version of Me", "ch"),
 (141.3, 147.0, "KIÊN ĐỊNH TIẾN TỚI 2027", "Bứt Phá Bằng Nội Lực", "Breakthrough from Within", "ch"),
 (193.6, DUR, "HÀNH TRÌNH BỀN VỮNG 2026", "Sẵn Sàng Cho 2027", "Ready for 2027", "end"),
]

def ts(t):
    t = max(0, t); h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"

ass = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1920", "PlayResY: 1080", "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
       "[V4+ Styles]",
       "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
       "Style: Sub,Be Vietnam Pro SemiBold,46,&H00FFFFFF,&H00FFFFFF,&H64000000,&H8C000000,0,0,0,0,100,100,0.5,0,1,2.2,1.5,2,160,160,58,1",
       "Style: Title,Playfair Display,92,&H00FFFFFF,&H00FFFFFF,&H78000000,&HA0000000,0,0,0,0,100,100,1,0,1,3.5,2,5,80,80,0,1",
       "Style: Chap,Playfair Display,64,&H00FFFFFF,&H00FFFFFF,&H78000000,&HA0000000,0,0,0,0,100,100,1,0,1,3.5,2,8,80,80,70,1",
       "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
GOLD = "&H8FCFE6&"  # warm gold (BGR)
for s, e, vi, en in subs:
    mv = 175 if RAISED[0] <= s < RAISED[1] else 0
    txt = (r"{\fad(180,180)}" + vi + r"\N{\fnBe Vietnam Pro Light\fs30\c" + GOLD + r"\bord2\3a&H50&\blur1\fsp0.8}" + en)
    ass.append(f"Dialogue: 1,{ts(mp(s))},{ts(mp(e))},Sub,,0,0,{mv},,{txt}")
for s, e, kicker, main, en, kind in titles:
    k = r"{\fnBe Vietnam Pro Light\fs26\fsp9\c" + GOLD + "}" + kicker
    sub = r"{\fnPlayfair Display\i1\fs36\fsp2\c" + GOLD + "}" + en
    if kind == "big":
        txt = r"{\fad(900,900)\blur3}" + k + r"\N{\fs16} \N{\r\fsp3\blur3}" + main + r"\N{\fs12} \N" + sub
        ass.append(f"Dialogue: 2,{ts(mp(s))},{ts(mp(e))},Title,,0,0,0,,{{\\pos(960,430)}}" + txt)
    else:
        fo = 700 if kind == "ch" else 900
        st = "Title" if kind == "end" else "Chap"
        size = r"\fs84" if kind == "end" else ""
        pos = r"\pos(560,420)" if kind == "end" else ""
        txt = r"{\fad(700," + str(fo) + r")\blur3" + pos + "}" + k + r"\N{\fs10} \N{\r" + size + r"\fsp2\blur3}" + main + r"\N{\fs8} \N" + sub
        ass.append(f"Dialogue: 2,{ts(mp(s))},{ts(mp(e))},{st},,0,0,0,,{txt}")

# --- "Kiến nghị" panel (orig timeline), synced with the narrated request ---
KN0, KN1 = 151.0, 170.6
items = [
 (151.4, "Đào tạo ứng dụng AI trong bán hàng & marketing", "AI training for sales & marketing"),
 (153.8, "AI sáng tạo nội dung: kịch bản, video, hình ảnh", "AI for scripts, video & visuals"),
 (156.5, "Khóa nội dung số chuyên sâu: edit, livestream, kể chuyện", "In-depth digital content: editing, livestream, storytelling"),
 (161.0, "Công nghệ & kỹ năng bán hàng chuyên nghiệp", "Technology & professional sales skills"),
 (166.6, "Gắn kết bền chặt cùng Masterise Homes", "A lasting bond with Masterise Homes"),
]
PX, PY, PW = 70, 70, 760
PH = 150 + 86 * len(items)
a0, a1 = ts(mp(KN0)), ts(mp(KN1))
ass.append(f"Dialogue: 3,{a0},{a1},Sub,,0,0,0,,{{\\an7\\pos({PX},{PY})\\fad(500,600)\\bord0\\shad0\\blur14\\1c&H0A0604&\\1a&H62&\\p1}}m 0 0 l {PW} 0 {PW} {PH} 0 {PH}{{\\p0}}")
ass.append(f"Dialogue: 4,{a0},{a1},Sub,,0,0,0,,{{\\an7\\pos({PX},{PY})\\fad(500,600)\\bord0\\shad0\\1c" + GOLD + f"\\p1}}m 0 0 l 4 0 4 {PH} 0 {PH}{{\\p0}}")
ass.append(f"Dialogue: 5,{a0},{a1},Sub,,0,0,0,,{{\\an7\\pos({PX+40},{PY+26})\\fad(500,600)\\fnBe Vietnam Pro Light\\fs24\\fsp8\\c" + GOLD + r"\bord0\shad0}KIẾN NGHỊ · RECOMMENDATIONS\N{\fnPlayfair Display\fs50\fsp1\c&HFFFFFF&}Hành trang cho 2027")
for k, (t, vi, en) in enumerate(items):
    y = PY + 150 + 86 * k
    ass.append(f"Dialogue: 5,{ts(mp(t))},{a1},Sub,,0,0,0,,{{\\an7\\pos({PX+40},{y})\\fad(450,600)\\bord0\\shad1\\4a&H60&\\fnBe Vietnam Pro Medium\\fs30}}"
               + "{\\c" + GOLD + "}" + f"{k+1:02d}  " + "{\\c&HFFFFFF&}" + vi
               + "\\N{\\fnBe Vietnam Pro Light\\fs22\\fsp0.6\\c" + GOLD + "}\\h\\h\\h\\h\\h\\h\\h\\h" + en)
open(f"{D}/subs.ass", "w").write("\n".join(ass) + "\n")

# also plain SRT (Vietnamese + English) for platforms
srt = []
for i, (s, e, vi, en) in enumerate(subs, 1):
    f = lambda t: f"{int(t//3600):02d}:{int(t%3600//60):02d}:{int(t%60):02d},{int(round((t%1)*1000))%1000:03d}"
    srt.append(f"{i}\n{f(mp(s))} --> {f(mp(e))}\n{vi}\n{en}\n")
open(f"{D}/subs.srt", "w").write("\n".join(srt))

# --- freeze frames for dissolves ---
inputs = ["-i", SRC, "-loop", "1", "-framerate", "30", "-i", f"{D}/grad.png"]
for i, (t, d) in enumerate(hard):
    png = f"{D}/hc{i}.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t-0.04:.3f}", "-i", SRC, "-frames:v", "1", png], check=True)
    inputs += ["-loop", "1", "-t", f"{d}", "-framerate", "30", "-i", png]

fc = []
cur = "[0:v]"
for i, (t, d) in enumerate(hard):
    fc.append(f"[{i+2}:v]format=rgba,fade=t=out:st=0:d={d}:alpha=1,setpts=PTS-STARTPTS+{t}/TB[f{i}]")
    fc.append(f"{cur}[f{i}]overlay=eof_action=pass:format=auto[d{i}]")
    cur = f"[d{i}]"
fc.append(f"{cur}format=yuv420p,split={len(keeps)}" + "".join(f"[vs{i}]" for i in range(len(keeps))))
fc.append(f"[0:a]asplit={len(keeps)}" + "".join(f"[as{i}]" for i in range(len(keeps))))
h = XF / 2
for i, (a, b) in enumerate(keeps):
    a2 = a - h if i > 0 else a
    b2 = b + h if i < len(keeps) - 1 else b
    fc.append(f"[vs{i}]trim={a2:.3f}:{b2:.3f},setpts=PTS-STARTPTS[v{i}]")
    fc.append(f"[as{i}]atrim={a2:.3f}:{b2:.3f},asetpts=PTS-STARTPTS[a{i}]")
vprev, aprev, acc = "[v0]", "[a0]", keeps[0][1] - keeps[0][0] + h
for i in range(1, len(keeps)):
    L = keeps[i][1] - keeps[i][0] + h + (h if i < len(keeps) - 1 else 0)
    off = acc - XF
    fc.append(f"{vprev}[v{i}]xfade=transition=fade:duration={XF}:offset={off:.3f}[vx{i}]")
    fc.append(f"{aprev}[a{i}]acrossfade=d={XF}:c1=tri:c2=tri[ax{i}]")
    vprev, aprev = f"[vx{i}]", f"[ax{i}]"
    acc = off + L
fo = OUT_DUR - 1.4
fc.append(f"{vprev}scale=1920:1080:flags=lanczos,vignette=angle=PI/5:mode=forward[sc];[1:v]format=rgba[gr];[sc][gr]overlay=0:H-h:shortest=1,"
          f"fade=t=in:st=0:d=0.8,fade=t=out:st={fo:.2f}:d=1.4,"
          f"subtitles={D}/subs.ass:fontsdir={FONTS},format=yuv420p[vout]")
fc.append(f"{aprev}afade=t=in:st=0:d=0.5,afade=t=out:st={fo:.2f}:d=1.4,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]")
open(f"{D}/fc.txt", "w").write(";\n".join(fc))
out = f"{D}/final.mp4"
cmd = ["ffmpeg", "-v", "error", "-stats", "-y", *inputs, "-filter_complex_script", f"{D}/fc.txt",
       "-map", "[vout]", "-map", "[aout]", "-c:v", "libx264", "-preset", "medium", "-crf", "17",
       "-profile:v", "high", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", out]
print("cuts:", len(cuts), "removed:", round(DUR - OUT_DUR, 2), "s  out:", round(OUT_DUR, 2))
if os.environ.get("RENDER"):
    subprocess.run(cmd, check=True)
