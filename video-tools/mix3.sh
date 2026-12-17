ffmpeg -v error -y -i mix2.wav -i /root/.claude/uploads/55209418-c9a4-5b54-8964-9a9557a9aa62/c0523547-18825.mp4 -filter_complex "
[0:a]atrim=0:507.622,asetpts=N/SR/TB,afade=t=out:st=506.622:d=1.0[a];
[1:a]atrim=1.8:26.3,asetpts=N/SR/TB,aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,afftdn=nf=-28,acompressor=threshold=-22dB:ratio=2.5:attack=10:release=200,loudnorm=I=-16.5:TP=-1.5:LRA=9,aresample=48000,afade=t=in:d=0.4,afade=t=out:st=23.8:d=0.7,adelay=506622|506622[b];
[0:a]atrim=506.622:515.622,asetpts=N/SR/TB,afade=t=in:d=0.8,adelay=529622|529622[c];
[a][b][c]amix=inputs=3:normalize=0:duration=longest,atrim=0:538.622,alimiter=limit=0.9[o]" -map "[o]" -ar 48000 -c:a pcm_s16le mix3.wav
