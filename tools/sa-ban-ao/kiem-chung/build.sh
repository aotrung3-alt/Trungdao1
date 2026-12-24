python3 edit.py a && python3 sfx.py > sfx.log || exit 1
rm -f p??.mp4
printf '%s\n' "0 4" "4 9" "9 13" "13 16" "16 18" "18 20" "20 23" "23 27" | xargs -P4 -L1 python3 edit.py || exit 1
ls p??.mp4 | sed 's/^/file /' > l.txt
bash mux.sh
