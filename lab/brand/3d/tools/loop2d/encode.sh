#!/bin/sh
# PRmonster 2.5D loading loop, step 3: encode. Run from lab/brand/3d/ after prep.py and render.py 0 120.
set -e
W=${LOOP_WORK:-/tmp/loop2d}
ffmpeg -loglevel error -y -framerate 30 -i $W/fr/o%04d.png -vf "scale=512:512:flags=lanczos,format=yuv420p" -c:v libx264 -crf 17 -preset slow -g 120 -movflags +faststart loading.mp4
ffmpeg -loglevel error -y -framerate 30 -i $W/fr/o%04d.png -vf "format=yuv420p" -c:v libx264 -crf 18 -preset medium -movflags +faststart loading-1024.mp4
ffmpeg -loglevel error -y -framerate 30 -i $W/fr/o%04d.png -vf "fps=15,scale=320:320:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=3" -loop 0 loading.gif
ffmpeg -loglevel error -y -framerate 30 -i $W/fr/a%04d.png -vf "scale=512:512:flags=lanczos" -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 33 -row-mt 1 -auto-alt-ref 0 -metadata:s:v:0 alpha_mode=1 loading.webm
