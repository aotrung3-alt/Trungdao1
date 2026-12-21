import subprocess
U="/root/.claude/uploads/006ebd5b-6217-55ca-870d-d94cbcf5ba61/"
SRC={"A":U+"88eca001-19499.mp4","B":U+"5170f16e-19500.mp4","C":U+"f6e08ec7-19501.mp4"}
BASE="/home/user/Trungdao1/video_edit/masterise_coloa_cut_v4.mp4"
OUT="/home/user/Trungdao1/video_edit/masterise_coloa_cut_v5.mp4"
END=float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",BASE],capture_output=True,text=True).stdout)
# (timeline start, source, source start, speed)  -- each piece runs until next piece's start
P=[(58.53,"A",1.0,1),    # Xoay toàn cảnh dự án, hồ, đường
   (61.10,"A",14.0,6),   # đổi ngày -> hoàng hôn -> đêm (tua nhanh)
   (63.45,"B",15.0,1),   # bảng hàng nằm ngay trên tòa nhà
   (65.45,"B",18.0,1),   # chọn tháp, chọn tầng
   (66.80,"B",22.0,1),   # căn nào còn là thấy ngay
   (68.05,"B",57.0,1),   # so sánh tối đa 4 căn
   (73.85,"B",69.4,1),   # bước ra ban công
   (76.45,"C",0.0,1),    # đổi tầng xem view
   (78.45,"B",78.5,3),   # kéo thanh giờ (tua nhanh)
   (81.15,"C",2.8,1),    # bật nhãn khoảng cách, sông Hồng, cầu Tứ Liên
   (85.67,"C",24.96,1)]   # vào nhà, đi dạo, nội thất
keys=list(SRC); args=["ffmpeg","-v","error","-y","-i",BASE]
for k in keys: args+=["-i",SRC[k]]
fc=[];cat=""
for n,(t0,k,s,sp) in enumerate(P):
    t1=P[n+1][0] if n+1<len(P) else END; d=t1-t0; e=s+d*sp+0.3
    i=keys.index(k)+1
    fc.append(f"[{i}:v]trim=start={s}:end={e},setpts=(PTS-STARTPTS)/{sp},fps=24,tpad=stop_mode=clone:stop_duration=0.5,trim=duration={d:.4f},setsar=1,split[p{n}a][p{n}b]")
    fc.append(f"[p{n}b]scale=-2:1280,crop=720:1280,boxblur=25:2,eq=brightness=-0.06[p{n}bg]")
    fc.append(f"[p{n}a]scale=720:-2[p{n}fg]")
    fc.append(f"[p{n}bg][p{n}fg]overlay=(W-w)/2:(H-h)/2,setpts=PTS-STARTPTS[p{n}]")
    cat+=f"[p{n}]"
fc.append(f"{cat}concat=n={len(P)}:v=1:a=0,setpts=PTS+{P[0][0]}/TB[br]")
fc.append(f"[0:v][br]overlay=0:0:enable='gte(t,{P[0][0]})':eof_action=pass[v]")
args+=["-filter_complex",";".join(fc),"-map","[v]","-map","0:a","-c:v","libx264","-crf","18","-preset","slow","-pix_fmt","yuv420p","-r","24","-c:a","copy","-movflags","+faststart",OUT]
subprocess.run(args,check=True); print("ok",END)
