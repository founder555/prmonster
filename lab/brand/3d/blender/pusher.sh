#!/bin/sh
# Back up rendered frames (as JPEG q92) to the scratch branch wip/monster-3d-frames every
# ~90 s, since the sandbox can reset and lose them.   pusher.sh OUTDIR GITDIR
OUT=$1; G=$2
if [ ! -d "$G/.git" ]; then
  git clone -q --depth 1 -b wip/monster-3d-frames -c http.sslCAInfo="$SSL_CERT_FILE" https://github.com/founder555/prmonster.git "$G"
fi
cd "$G"; git config user.name "PRmonster Bot"; git config user.email founder@stauniverse.tech
while true; do
  for p in "$OUT"/f[0-9][0-9][0-9][0-9].png; do
    [ -f "$p" ] || continue
    j=$(basename "$p" .png).jpg
    [ -f "$j" ] || python3 -c "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2],quality=92)" "$p" "$j"
  done
  git add -A . 2>/dev/null
  if ! git diff --cached --quiet; then
    git commit -qm "frames $(ls f*.jpg | wc -l)" && git -c http.sslCAInfo="$SSL_CERT_FILE" push -q origin HEAD:wip/monster-3d-frames || true
  fi
  grep -q ALL_DONE "$OUT/farm.log" 2>/dev/null && exit 0
  sleep 90
done
