#!/usr/bin/env bash
# ./build.sh          render lại MP4 từ audio có sẵn
# ./build.sh voice    làm lại từ đầu: TTS -> align -> mix -> render   (RATE=6.4, ENGINE=voxcpm|vieneu|edge)
set -euo pipefail; cd "$(dirname "$0")"; PY=${PY:-python3}; FA=${FA:-.fa}
if [ "${1:-}" = voice ]; then
  mkdir -p "$FA" audio/tmp; B=https://huggingface.co/onnx-community/mms-300m-1130-forced-aligner-ONNX/resolve/main
  [ -f "$FA/m.onnx" ] || { curl -fL $B/onnx/model_quantized.onnx -o "$FA/m.onnx"; curl -fL $B/vocab.json -o "$FA/vocab.json"; }
  # take cũ + picks.json chỉ đúng với bộ take cũ nên phải bỏ
  rm -rf audio/takes audio/picks.json
  $PY scripts/1_tts.py --engine "${ENGINE:-voxcpm}" --takes 3
  $PY scripts/2_align.py --rate "${RATE:-6.4}" --fa "$FA"
  $PY scripts/3_mix.py
fi
node scripts/4_render.mjs --jobs "${JOBS:-4}"
