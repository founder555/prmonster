#!/bin/bash
# rebuild lab/today-hifi after a sandbox restart: libs, clone, assets, build, shots (sources live here, in the workspace)
set -e; W=/workspace/projects/bbc7b293-6d1c-4bac-97bf-3011217744ed/work; T=$W/.native-tools; S=$W/today-hifi-src
ls /usr/lib/aarch64-linux-gnu/libatk-1.0.so.0 >/dev/null 2>&1 || { sudo apt-get update -q >/dev/null 2>&1; sudo apt-get install -y -q libatk1.0-0 libatk-bridge2.0-0 libcups2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2t64 libnss3 libnspr4 libatspi2.0-0 >/tmp/apt.log 2>&1; } 2>/dev/null
R=/home/sandbox/hifi/prmonster; [ -d $R/.git ] || { rm -rf $R; mkdir -p /home/sandbox/hifi; git clone -q -b feat/app-build https://github.com/founder555/prmonster.git $R; }
H=$R/lab/today-hifi; mkdir -p $H; cp $S/*.py $S/*.css $S/*.js $S/*.sh $H/; cp $S/README.md $H/ 2>/dev/null || true
[ -f $H/font/geist-latin-wght.woff2 ] || bash $S/assets.sh $H
cd $H && python3 build.py && PYTHONPATH=$T/py PLAYWRIGHT_BROWSERS_PATH=$T/browsers python3 shot.py && mkdir -p $W/today-hifi && cp shots/*.png $W/today-hifi/
