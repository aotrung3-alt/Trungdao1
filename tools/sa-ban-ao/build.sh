# full build: audio, sfx, parts in parallel, mux
python3 edit.py a && python3 sfx.py > sfx.log || exit 1
rm -f p??.mp4
printf '%s\n' "9 10" "10 11" "13 14" "16 17" "7 9" "0 2" "2 5" "5 7" "11 13" "14 16" "17 19" "19 22" | xargs -P4 -L1 python3 edit.py || exit 1
ls p??.mp4 | sed 's/^/file /' > l.txt
bash mux.sh
