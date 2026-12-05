#!/bin/bash
# fetch every asset into $1 (lab/today-hifi): each place's own logo from its own site, Geist, Phosphor icons, the wordmark
set -e; H=$(cd $1 && pwd); R=$(cd $H/../.. && pwd); mkdir -p $H/img $H/font $H/icons; T=$(mktemp -d); cd $T
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"
g(){ curl -sSfL -m 30 -A "$UA" -o "$1" "$2"; }
g aloya.ico https://aloya.cy/favicon.ico
g sg.svg "https://software.gallery/icon.svg?icon.14jhjiyanvx5o.svg"
g pwa.html https://pwa.directory/
g mic.jpg "https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/08/20/a6/0820a65f-db9d-8e8f-2f47-76cf88116f7b/mza_3997892101119901492.jpg/300x300bb.jpg"
g idea.png https://ideacy.net/globalassets/idea/logos-website/idea-logo-trnsp750.png
g ti.html https://thetechisland.org/
g en.png https://en.philenews.com/wp-content/uploads/2026/05/en-square_152.png
g ph.png "https://www.google.com/s2/favicons?domain=producthunt.com&sz=256"
g $H/font/geist-latin-wght.woff2 https://cdn.jsdelivr.net/npm/@fontsource-variable/geist@5/files/geist-latin-wght-normal.woff2
python3 - $H <<'P'
import re,sys
from PIL import Image
H=sys.argv[1]+'/img/'
Image.open('aloya.ico').convert('RGBA').resize((192,192),Image.LANCZOS).save(H+'aloya.cy.png')
Image.open('mic.jpg').convert('RGB').resize((192,192),Image.LANCZOS).save(H+'made-in-cyprus.jpg',quality=90)
im=Image.open('idea.png').convert('RGBA'); im=im.crop(im.getbbox()); s=max(im.size); c=Image.new('RGBA',(s,s),(0,0,0,0)); c.paste(im,((s-im.width)//2,(s-im.height)//2),im); c.resize((192,192),Image.LANCZOS).save(H+'ideacy.net.png')
Image.open('en.png').convert('RGBA').save(H+'in-cyprus.philenews.com.png')
Image.open('ph.png').convert('RGBA').resize((192,192),Image.LANCZOS).save(H+'producthunt.com.png')
open(H+'software.gallery.svg','w').write(open('sg.svg').read())
h=open('ti.html').read(); s=re.search(r'<svg id="logo-svg".*?</svg>',h,re.S).group(0)
s=re.sub(r' (class|onmouse\w+)="[^"]*"','',s).replace('width="67" height="70"','width="67" height="37"')
if 'xmlns=' not in s: s=s.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ',1)
open(H+'thetechisland.org.svg','w').write(s)
h=open('pwa.html').read(); sym=re.search(r'<symbol id="b3d-installable" viewBox="([^"]+)">(.*?)</symbol>',h,re.S); gr=re.search(r'<(linearGradient|radialGradient)[^>]*id="b3d-m-steel".*?</\1>',h,re.S)
open(H+'pwa.directory.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{sym.group(1)}" width="96" height="96"><defs>{gr.group(0)}</defs>{sym.group(2)}</svg>')
P
cp $R/lab/brand/logo/prmonster-logo-transparent-onlight-1200.png $H/img/wordmark.png
for spec in regular/sun fill/sun regular/check-circle fill/check-circle regular/paper-plane-tilt regular/chart-bar regular/dots-three bold/caret-right bold/caret-down bold/caret-left bold/check bold/x regular/arrow-down regular/copy regular/arrow-square-out regular/pencil-simple regular/arrow-clockwise; do
  w=${spec%/*}; n=${spec#*/}; suf=""; [ $w != regular ] && suf="-$w"; g $H/icons/$w-$n.svg "https://unpkg.com/@phosphor-icons/core@2.1.1/assets/$w/$n$suf.svg"; done
rm -rf $T; echo assets ok
