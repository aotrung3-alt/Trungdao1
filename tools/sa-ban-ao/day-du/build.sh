python3 edit.py a && python3 sfx.py > sfx.log || exit 1
[ -n "$REUSE" ] || { rm -f p??.mp4; A='"0 4" "4 9" "9 13" "13 16" "16 18" "18 20" "20 23"'; }
eval printf "'%s\n'" $A '"23 26" "26 28" "28 30" "30 33" "33 36" "36 39" "39 41" "41 44" "44 46" "46 48"' | xargs -P4 -L1 python3 edit.py || exit 1
ls p??.mp4 | sed 's/^/file /' > l.txt
bash mux.sh
