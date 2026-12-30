#!/usr/bin/env bash
# ./build.sh          render lại MP4 từ audio có sẵn
# ./build.sh voice    làm lại từ đầu: TTS -> align -> mix -> render   (TEMPO=1.28, ENGINE=vieneu|edge)
set -euo pipefail; cd "$(dirname "$0")"; PY=${PY:-python3}; FA=${FA:-.fa}
if [ "${1:-}" = voice ]; then
  mkdir -p "$FA" audio/tmp; B=https://huggingface.co/onnx-community/mms-300m-1130-forced-aligner-ONNX/resolve/main
  [ -f "$FA/m.onnx" ] || { curl -fL $B/onnx/model_quantized.onnx -o "$FA/m.onnx"; curl -fL $B/vocab.json -o "$FA/vocab.json"; }
  # take cũ + picks.json chỉ đúng với bộ take cũ nên phải bỏ
  rm -rf audio/takes audio/picks.json
  if [ "${ENGINE:-vieneu}" = edge ]; then T=1.0; else T=1.28; fi
  $PY scripts/1_tts.py --engine "${ENGINE:-vieneu}" --takes 3
  $PY scripts/2_align.py --tempo "${TEMPO:-$T}" --fa "$FA"
  $PY scripts/3_mix.py
fi
node scripts/4_render.mjs --jobs "${JOBS:-4}"
