set -e
S=/tmp/claude-0/s/947304687838/scratchpad; D=/home/user/Trungdao1/video_edit; cd $S
M=$D/main_v22.tmp.mp4; OUT=$D/masterise_coloa_v22_HQ.mp4
Lm=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $M); T=$(ffprobe -v error -show_entries format=duration -of csv=p=0 tour_v22.mp4); O=$(ffprobe -v error -show_entries format=duration -of csv=p=0 outro_v16.mp4)
XF=0.25; J2=$(python3 -c "print($Lm-$XF+$T)"); TOT=$(python3 -c "print($J2+$O)"); echo Lm=$Lm T=$T J2=$J2 TOT=$TOT
python3 music_v19.py $TOT 95.1 $J2
python3 icons_render.py | ffmpeg -v error -y -i $M -i tour_v22.mp4 -i outro_v16.mp4 -i $D/masterise_coloa_cut_v4.mp4 -i sfx_v13.wav -i whoosh_join.wav -i music_v19.wav \
 -f rawvideo -pix_fmt rgba -s 1080x560 -framerate 24 -i - -loop 1 -framerate 24 -t 23 -i poster_card.png -filter_complex "\
[0:v]setsar=1,fps=24,format=yuv420p,settb=1/24[v0];[1:v]setsar=1,fps=24,format=yuv420p,settb=1/24[v1];[v0][v1]xfade=transition=fade:duration=$XF:offset=$(python3 -c "print($Lm-$XF)"),ass=v8.ass:fontsdir=/root/.fonts[vm];\
[2:v]setsar=1,fps=24,format=yuv420p,settb=1/24[v2];[vm][v2]concat=n=2:v=1:a=0[vc];\
[8:v]format=rgba,fade=t=in:st=16.4:d=0.3:alpha=1,fade=t=out:st=21.85:d=0.3:alpha=1[pc];\
[vc][pc]overlay=x=-3:y='582+70*pow(max(0\,1-(t-16.4)/0.35)\,3)':enable='between(t,16.4,22.15)':eof_action=pass[vp];\
[vp][7:v]overlay=0:0:eof_action=pass,format=yuv420p[v];\
[3:a]aresample=48000,aformat=channel_layouts=stereo[voice];[4:a]aresample=48000,volume=5dB[sfx];[voice][sfx]amix=inputs=2:duration=first:normalize=0,apad=whole_dur=$J2,atrim=0:$J2[am];\
[2:a]aresample=48000,aformat=channel_layouts=stereo[ao];[am][ao]concat=n=2:v=0:a=1[ac];\
[5:a]aresample=48000,atrim=0:0.45,adelay=$(python3 -c "print(int(($J2-0.45)*1000))"):all=1[wb];\
[6:a]aresample=48000[mu];[ac][wb][mu]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.95:level=disabled[a]" \
-map "[v]" -map "[a]" -c:v libx264 -crf 16 -preset slow -profile:v high -level 4.1 -pix_fmt yuv420p -r 24 -c:a aac -b:a 192k -movflags +faststart $OUT
ffprobe -v error -show_entries format=duration -of csv=p=0 $OUT; du -h $OUT
