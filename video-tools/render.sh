#!/bin/bash
# Final assembly: intro -> enhanced film (4 parts, seamless) -> outro, with captions + SFX.
set -e
W=/tmp/claude-0/s/710408272720/scratchpad/work
U=/root/.claude/uploads/55209418-c9a4-5b54-8964-9a9557a9aa62
OUT=${1:-/home/user/Trungdao1/output/Nhung_Vien_Bi_Sac_Mau_Cinematic_1080p.mp4}
mkdir -p "$(dirname "$OUT")"

P=138.7333; P4=137.85
FILM0=6.0; L=554.05            # 3*138.7333 + 137.85
OUTRO0=558.55; TOTAL=567.55
C1=168.7; C2=334.5; C3=497.2   # caption times (film-local)

GRADE="hqdn3d=1.5:1.5:4:4,scale=1920:1012:flags=lanczos,cas=strength=0.5,eq=contrast=1.04:saturation=1.1,curves=all='0/0.012 0.2/0.195 0.5/0.52 0.8/0.83 1/1',vignette=angle=0.33,crop=1920:960,pad=1920:1080:0:60:black,noise=alls=2:allf=t"
NORM="fps=30,format=yuv420p,setsar=1,settb=AVTB"
CAPF="format=rgba,fade=in:st=0:d=0.8:alpha=1,fade=out:st=4.4:d=0.9:alpha=1"

ffmpeg -v warning -stats -y \
  -i $W/intro.mp4 \
  -i $U/f5188cfb-18411.mp4 -i $U/3c5e67fd-18412.mp4 -i $U/9defe7c8-18413.mp4 -i $U/957538a7-18414.mp4 \
  -i $W/outro.mp4 -i $W/mix.wav \
  -loop 1 -framerate 30 -t 5.3 -i $W/cap1.png \
  -loop 1 -framerate 30 -t 5.3 -i $W/cap2.png \
  -loop 1 -framerate 30 -t 6.3 -i $W/cap3.png \
  -filter_complex "
[1:v]trim=0:$P,setpts=PTS-STARTPTS[v1];[1:a]atrim=0:$P,asetpts=PTS-STARTPTS[a1];
[2:v]trim=0:$P,setpts=PTS-STARTPTS[v2];[2:a]atrim=0:$P,asetpts=PTS-STARTPTS[a2];
[3:v]trim=0:$P,setpts=PTS-STARTPTS[v3];[3:a]atrim=0:$P,asetpts=PTS-STARTPTS[a3];
[4:v]trim=0:$P4,setpts=PTS-STARTPTS[v4];[4:a]atrim=0:$P4,asetpts=PTS-STARTPTS[a4];
[v1][a1][v2][a2][v3][a3][v4][a4]concat=n=4:v=1:a=1[fv][fa];
[fv]$GRADE,$NORM[g];
[7:v]$CAPF,setpts=PTS-STARTPTS+$C1/TB[c1];
[8:v]$CAPF,setpts=PTS-STARTPTS+$C2/TB[c2];
[9:v]format=rgba,fade=in:st=0:d=0.8:alpha=1,fade=out:st=5.4:d=0.9:alpha=1,setpts=PTS-STARTPTS+$C3/TB[c3];
[g][c1]overlay=eof_action=pass:format=auto[g1];
[g1][c2]overlay=eof_action=pass:format=auto[g2];
[g2][c3]overlay=eof_action=pass:format=auto,$NORM[film];
[0:v]$NORM[iv];[5:v]$NORM[ov];
[iv][film]xfade=transition=fade:duration=1:offset=$FILM0[x1];
[x1][ov]xfade=transition=fadeblack:duration=1.5:offset=$OUTRO0,format=yuv420p[vout];
[fa]anullsink
" \
  -map "[vout]" -map 6:a -t $TOTAL \
  -c:v libx264 -preset medium -crf 18 -tune animation -profile:v high -pix_fmt yuv420p \
  -c:a aac -b:a 192k -movflags +faststart \
  -metadata title="Những viên bi sắc màu – Cinematic" \
  "$OUT"
