#!/bin/bash
# $1 = source file, $2 = duration, $3 = index
W=/tmp/claude-0/s/710408272720/scratchpad/work
U=/root/.claude/uploads/55209418-c9a4-5b54-8964-9a9557a9aa62
ffmpeg -v error -threads 1 -i $U/$1.mp4 -vf "trim=0:$2,setpts=PTS-STARTPTS,fps=30" -f rawvideo -pix_fmt rgb24 - \
| OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 $W/../mpenv/bin/python $W/pip.py $W/plate.png 2> $W/pip_$3.log \
| ffmpeg -v error -y -f rawvideo -pix_fmt bgra -s 366x536 -r 30 -i - -c:v ffv1 -pix_fmt bgra $W/pip_$3.mkv
