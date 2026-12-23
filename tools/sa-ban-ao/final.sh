python3 edit.py a && python3 sfx.py || exit 1
rm -f p??.mp4
for r in "0 1" "1 3" "3 5" "5 7" "7 8" "8 10" "10 12" "12 14" "14 15" "15 17"; do echo $r; done | xargs -P4 -L1 python3 edit.py || exit 1
ls p??.mp4 | sed 's/^/file /' > l.txt
ffmpeg -v error -y -f concat -i l.txt -i a.wav -i sfx.wav -filter_complex "[1:a]highpass=f=70,loudnorm=I=-14:TP=-1.5:LRA=9,aresample=48000,pan=stereo|c0=c0|c1=c0[v];[v][2:a]amix=2:normalize=0:duration=first,alimiter=limit=0.84:level=0[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart out.mp4
ffprobe -v error -show_entries format=duration,size out.mp4
