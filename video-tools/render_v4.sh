#!/bin/bash
# v4 (adds class 4A1 clip before the outro): clean original film (re-cut to the edit) + presenter card + bilingual karaoke subtitles
#     + bilingual captions + speed ramp, intro/outro, pre-mixed narration/SFX audio.
set -e
W=/tmp/claude-0/s/710408272720/scratchpad/work
OUT=${1:-/home/user/Trungdao1/output/Nhung_Vien_Bi_Sac_Mau_Cinematic_1080p.mp4}
mkdir -p "$(dirname "$OUT")"

FILM0=6.0; L=554.05
CLS0=506.622; CLSD=24.5; OUTRO0=529.622; TOTAL=538.622
C1=168.7; C2=334.5; C3=497.2   # caption times (film-local)

GRADE="hqdn3d=1:1:3:3,scale=1920:1012:flags=lanczos,cas=strength=0.4,eq=contrast=1.04:saturation=1.08,curves=all='0/0.012 0.2/0.195 0.5/0.52 0.8/0.83 1/1',vignette=angle=0.33,crop=1920:960,pad=1920:1080:0:60:black"
NORM="fps=30,format=yuv420p,setsar=1,settb=AVTB"
CAPF="format=rgba,fade=in:st=0:d=0.8:alpha=1,fade=out:st=4.4:d=0.9:alpha=1"

ffmpeg -v warning -stats -y \
  -i $W/intro.mp4 -i $W/film_clean.mp4 -i $W/outro.mp4 -i $W/mix3.wav \
  -loop 1 -framerate 30 -t 5.3 -i $W/cap1.png \
  -loop 1 -framerate 30 -t 5.3 -i $W/cap2.png \
  -loop 1 -framerate 30 -t 6.3 -i $W/cap3.png \
  -i $W/pip.mkv -i $W/subs.mkv \
  -ss 1.8 -t 24.5 -i /root/.claude/uploads/55209418-c9a4-5b54-8964-9a9557a9aa62/c0523547-18825.mp4 -i $W/cls_subs.mkv -loop 1 -framerate 30 -t 6.5 -i $W/cap4.png \
  -filter_complex "
[1:v]trim=0:$L,setpts=PTS-STARTPTS,$GRADE,noise=alls=2:allf=t,$NORM[g0];
[8:v]format=rgba,setpts=PTS-STARTPTS[sub];
[g0][sub]overlay=x=0:y=720:eof_action=pass:format=auto[gs];
[7:v]format=rgba,setpts=PTS-STARTPTS[pip];
[gs][pip]overlay=x=-4:y=546:eof_action=pass:format=auto[g];
[4:v]$CAPF,setpts=PTS-STARTPTS+$C1/TB[c1];
[5:v]$CAPF,setpts=PTS-STARTPTS+$C2/TB[c2];
[6:v]format=rgba,fade=in:st=0:d=0.8:alpha=1,fade=out:st=5.4:d=0.9:alpha=1,setpts=PTS-STARTPTS+$C3/TB[c3];
[g][c1]overlay=eof_action=pass:format=auto[g1];
[g1][c2]overlay=eof_action=pass:format=auto[g2];
[g2][c3]overlay=eof_action=pass:format=auto,$NORM[film];
[film]setpts='(clip(T-0.0000,0,18.2000)/1.0+clip(T-18.2000,0,4.0000)/1.3+clip(T-22.2000,0,23.2000)/1.0+clip(T-45.4000,0,3.8000)/1.3+clip(T-49.2000,0,3.6000)/1.0+clip(T-52.8000,0,3.6000)/1.3+clip(T-56.4000,0,4.4000)/1.0+clip(T-60.8000,0,8.0000)/1.3+clip(T-68.8000,0,16.6000)/1.0+clip(T-85.4000,0,14.6000)/1.5+clip(T-100.0000,0,2.8000)/1.0+clip(T-102.8000,0,5.8000)/1.3+clip(T-108.6000,0,11.2000)/1.0+clip(T-119.8000,0,2.2000)/1.3+clip(T-122.0000,0,10.4000)/1.0+clip(T-132.4000,0,2.6000)/1.3+clip(T-135.0000,0,1.8000)/1.0+clip(T-136.8000,0,1.9000)/1.3+clip(T-138.7000,0,25.7000)/1.0+clip(T-164.4000,0,6.4000)/1.3+clip(T-170.8000,0,16.4000)/1.0+clip(T-187.2000,0,19.8000)/1.5+clip(T-207.0000,0,14.0000)/1.0+clip(T-221.0000,0,13.6000)/1.5+clip(T-234.6000,0,19.8000)/1.0+clip(T-254.4000,0,12.4000)/1.5+clip(T-266.8000,0,19.0000)/1.0+clip(T-285.8000,0,5.6000)/1.3+clip(T-291.4000,0,28.4000)/1.0+clip(T-319.8000,0,4.4000)/1.3+clip(T-324.2000,0,8.0000)/1.0+clip(T-332.2000,0,9.8000)/1.3+clip(T-342.0000,0,21.4000)/1.0+clip(T-363.4000,0,10.4000)/1.5+clip(T-373.8000,0,28.0000)/1.0+clip(T-401.8000,0,9.6000)/1.3+clip(T-411.4000,0,14.4000)/1.0+clip(T-425.8000,0,5.8000)/1.3+clip(T-431.6000,0,15.2000)/1.0+clip(T-446.8000,0,28.7000)/1.5+clip(T-475.5000,0,18.3000)/1.0+clip(T-493.8000,0,4.0000)/1.3+clip(T-497.8000,0,21.8000)/1.0+clip(T-519.6000,0,3.8000)/1.3+clip(T-523.4000,0,30.6500)/1.0)/TB',fps=30,$NORM[film2];
[9:v]setpts=PTS-STARTPTS,hqdn3d=2:2:4:4,scale=1920:1080:flags=lanczos,cas=strength=0.4,eq=contrast=1.04:saturation=1.08,curves=all='0/0.012 0.5/0.52 1/1',vignette=angle=0.35,crop=1920:960:0:120,pad=1920:1080:0:60:black,$NORM[cv0];
[10:v]format=rgba,setpts=PTS-STARTPTS[csub];
[11:v]format=rgba,fade=in:st=0.6:d=0.8:alpha=1,fade=out:st=5.6:d=0.9:alpha=1,setpts=PTS-STARTPTS[c4];
[cv0][csub]overlay=x=0:y=720:eof_action=pass:format=auto[cv1];
[cv1][c4]overlay=eof_action=pass:format=auto,$NORM[cv];
[0:v]$NORM[iv];[2:v]$NORM[ov];
[iv][film2]xfade=transition=fade:duration=1:offset=$FILM0[x1];
[x1][cv]xfade=transition=fadeblack:duration=1:offset=$CLS0[x2];
[x2][ov]xfade=transition=fadeblack:duration=1.5:offset=$OUTRO0,format=yuv420p[vout]
" \
  -map "[vout]" -map 3:a -t $TOTAL \
  -c:v libx264 -preset medium -crf 18 -tune animation -profile:v high -pix_fmt yuv420p \
  -c:a aac -b:a 192k -movflags +faststart \
  -metadata title="Những viên bi sắc màu – Cinematic" \
  "$OUT"
