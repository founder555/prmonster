#!/bin/sh
# Frames -> turn.mp4 (render res), turn-512.mp4, contact sheet.   encode.sh FRAMEDIR [fps]
# Accepts f####.png or the .jpg backups; a light temporal denoise stands in for OIDN.
set -e
F=$1; FPS=${2:-24}; HERE=$(cd "$(dirname "$0")" && pwd); O=$HERE/out
mkdir -p "$O"; T=$(mktemp -d)
python3 - "$F" "$T" <<'PY'
import sys, os, glob
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
names = sorted({os.path.basename(p)[:5] for p in glob.glob(src + '/f[0-9][0-9][0-9][0-9].*') if p[-4:] in ('.png', '.jpg')})
for i, n in enumerate(names):
    p = src + '/' + n + ('.png' if os.path.exists(src + '/' + n + '.png') else '.jpg')
    Image.open(p).convert('RGB').save('%s/s%04d.png' % (dst, i + 1))
print(len(names), 'frames')
PY
VF="hqdn3d=1.2:1.2:4:4"
ffmpeg -loglevel error -y -framerate "$FPS" -i "$T/s%04d.png" -vf "$VF,format=yuv420p" -c:v libx264 -preset slow -crf 17 -movflags +faststart "$O/turn.mp4"
ffmpeg -loglevel error -y -framerate "$FPS" -i "$T/s%04d.png" -vf "$VF,scale=512:512:flags=lanczos,format=yuv420p" -c:v libx264 -preset slow -crf 19 -movflags +faststart "$O/turn-512.mp4"
python3 - "$T" "$O/turn-contact-sheet.jpg" <<'PY'
import sys, glob
from PIL import Image, ImageDraw
fs = sorted(glob.glob(sys.argv[1] + '/s*.png')); n = len(fs)
pick = [fs[round(i * (n - 1) / 11)] for i in range(12)]
W = 256; sheet = Image.new('RGB', (W * 6, W * 2), 'white')
for i, p in enumerate(pick):
    im = Image.open(p).convert('RGB').resize((W, W), Image.LANCZOS)
    ImageDraw.Draw(im).text((6, 6), p[-8:-4], fill=(40, 40, 40))
    sheet.paste(im, ((i % 6) * W, (i // 6) * W))
sheet.save(sys.argv[2], quality=90)
PY
rm -rf "$T"; ls -la "$O"
