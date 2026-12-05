#!/bin/sh
# Keep rendering the turn loop until every frame exists (restarts blender if it is killed).
#   farm.sh BLENDER OUTDIR [res] [spp]
BL=$1; OUT=$2; RES=${3:-768}; SPP=${4:-20}
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$OUT"
while [ "$(ls "$OUT" | grep -E "^f[0-9]{4}\.(png|jpg)$" | sed "s/\..*//" | sort -u | wc -l)" -lt 108 ]; do
  "$BL" -b "$HERE/monster.blend" -P "$HERE/render_anim.py" -- "$OUT" 1 108 "$RES" "$SPP" >> "$OUT/farm.log" 2>&1
  rm -f "$OUT"/*.tmp.png
  sleep 2
done
echo ALL_DONE >> "$OUT/farm.log"
