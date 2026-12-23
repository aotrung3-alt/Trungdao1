python3 -W ignore still.py; sed -i 's/astype(np.uint8).tobytes(),(300/astype(np.uint8),(300/' still_run.py; rm -f s/st_*
for r in "0 6" "6 11" "11 16" "16 22"; do python3 still_run.py $r 2>&1 | grep -i "Error" & done; wait
ls s/st_* | wc -l; ffmpeg -v error -y -pattern_type glob -i 's/st_*.png' -vf tile=11x5 -frames:v 1 s/st.png
