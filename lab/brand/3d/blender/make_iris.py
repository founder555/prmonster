"""Build the iris texture from the approved render's own iris (no highlight).
Source: ../renders/prmonster-3d-front-2048.png, iris centre (1146,951), r=139 px.
Output: tex/iris.png, square, iris edge at 1/1.15 of half-width, sclera white outside."""
import numpy as np
from PIL import Image, ImageFilter
from pathlib import Path
here = Path(__file__).resolve().parent
src = np.array(Image.open(here.parent / 'renders/prmonster-3d-front-2048.png').convert('RGB')).astype(np.float32)
CX, CY, RI, RP = 1146.0, 951.0, 139.0, 79.0
N = 1024; EDGE = 1.15
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
u = (xx + .5) / N * 2 - 1; v = (yy + .5) / N * 2 - 1
rad = np.sqrt(u*u + v*v) * EDGE            # 1.0 == iris edge
ang = np.degrees(np.arctan2(v, u)) % 360   # image coords: +v is down
# sample angles from the lower, evenly lit sector (40..140 deg in image coords = bottom)
SEC0, SECW = 45.0, 90.0   # 2*SECW divides 360: no seam
t = (ang % (2*SECW)); t = np.where(t > SECW, 2*SECW - t, t)   # ping-pong, seamless
sa = np.radians(SEC0 + t)
sr = np.minimum(rad, 1.0) * RI
sx = CX + sr*np.cos(sa); sy = CY + sr*np.sin(sa)
def bilinear(img, x, y):
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = x-x0; fy = y-y0
    out = 0
    for dx, dy, w in ((0,0,(1-fx)*(1-fy)),(1,0,fx*(1-fy)),(0,1,(1-fx)*fy),(1,1,fx*fy)):
        out = out + img[y0+dy, x0+dx] * w[...,None]
    return out
col = bilinear(src, sx, sy)
g = col.mean(-1, keepdims=True); col = g*np.ones(3)  # neutral grey like the render
# lift the iris a touch (sector was in soft shadow under the eye) & keep a dark limbal ring
col = np.clip(col*1.08, 0, 255)
sclera = np.array([238, 236, 233], np.float32)
edge = np.clip((rad - 0.985) / 0.03, 0, 1)[..., None]          # crisp limbus
pupil = np.clip((RP/RI - rad) / 0.012 + .5, 0, 1)[..., None]
col = col*(1-pupil) + np.array([6, 6, 7], np.float32)*pupil
col = col*(1-edge) + sclera*edge
Image.fromarray(col.astype(np.uint8)).save(here/'tex/iris.png')
print('wrote', here/'tex/iris.png')
