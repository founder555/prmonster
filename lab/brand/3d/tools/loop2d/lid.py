# PRmonster closed-lid rebuild: lids as spherical shells hugging the eyeball (rotating about the eye's
# horizontal axis, so the lid edge and the closed seam are curved great-circle arcs), skinned with the
# body's own forehead fur from the front render, lit like a sphere. Replaces the blink render's plush ball.
#   lid_apply(eye_rgb, p): p = 0 open .. 1 closed, composited inside the sclera disk.
import os, sys, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render as R0
F, disk, xx, yy = R0.F, R0.disk, R0.xx, R0.yy
CX, CY = R0.CX, R0.CY; R = 163.0
H = W = 1024
# fur skin: forehead fur, low-frequency lighting divided out, mirror-tiled
F2 = cv2.imread(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../renders/prmonster-3d-front-2048.png')).astype(np.float32)
P = F2[250:600, 770:1290].copy()                 # forehead fur at 2048 (finer strands at lid scale)
lf = cv2.GaussianBlur(P, (0, 0), 30); P = (P/np.maximum(lf, 1)*lf.reshape(-1, 3).mean(0)).astype(np.float32)
P = np.minimum(P, np.percentile(P.reshape(-1, 3), 96, 0)*1.0 + 0)   # tame stray white strands
PH, PW = P.shape[:2]
lum = cv2.cvtColor(np.clip(P, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)
rng = np.random.default_rng(7)
def jit(sig, amp, n=2048):
    j = cv2.GaussianBlur(rng.normal(0, 1, (1, n)).astype(np.float32), (0, 0), sig)[0]; return j/j.std()*amp
JIT = np.clip(jit(1.1, 1.8) + jit(10, 1.0), -6, 6) + 1.5    # strand tips poking past the lid edge, per column
# eyeball sphere coordinates
sx = (xx - CX)/R; sy = (yy - CY)/R; r2 = sx*sx + sy*sy; sz = np.sqrt(np.clip(1 - r2, 0, 1))
ang = np.degrees(np.arctan2(sy, sz))           # rotation about the horizontal axis: -90 top .. +90 bottom
lon = np.arcsin(np.clip(sx, -1, 1))            # longitude across
Ld = np.array([0.30, -0.55, 0.78]); Ld /= np.linalg.norm(Ld)
lam = np.clip(sx*Ld[0] + sy*Ld[1] + sz*Ld[2], 0, 1)
shade = (0.50 + 0.62*lam**0.9)*(0.80 + 0.20*sz)    # sphere light + darker toward the rim
clip = cv2.GaussianBlur(cv2.dilate(disk, np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 1.2)
TS, TOPA, BOTA = 14.0, -98.0, 100.0             # closed seam angle (a little below centre), open angles
mt = F[cv2.dilate(disk, np.ones((101, 101), np.uint8)).astype(bool) & ~cv2.dilate(disk, np.ones((41, 41), np.uint8)).astype(bool)].mean(0)

def skin(edge_ang, sign):
    # texture coords ride with the lid: v measured in arc length from the lid's moving edge
    v = (edge_ang - ang)*sign*np.pi/180*R; u = lon*R
    mx = np.clip(u*0.78 + PW/2, 0, PW - 1).astype(np.float32); my = np.clip(v*0.62 + (12 if sign > 0 else PH*0.45), 0, PH - 1).astype(np.float32)
    t = cv2.remap(P, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    fr = np.interp(u*1.0 + (0 if sign > 0 else 777), np.arange(-1024, 1024), JIT).astype(np.float32)
    return t, fr, v

def lid_apply(img, p, seam_dark=True):
    if p <= 0: return img
    eu = TOPA + (TS + 2.5 - TOPA)*p; ed = BOTA + (TS - 2.5 - BOTA)*p   # closed lids overlap a little
    tu, fu, vu = skin(eu, 1); td, fd, vd = skin(ed, -1)
    au = np.clip((vu + fu)/1.6 + 0.5, 0, 1)*(r2 < 1.15)    # furry edge, strands poke over it
    ad = np.clip((vd + fd*0.7)/1.6 + 0.5, 0, 1)*(r2 < 1.15)
    # lid edge lighting: lids roll over the edge, darker toward the lash line; contact shadow on the eyeball
    eu_sh = 1 - 0.30*np.exp(-np.clip(vu, 0, None)/10); ed_sh = 1 - 0.22*np.exp(-np.clip(vd, 0, None)/8)
    lidU = tu*(shade*eu_sh)[..., None]; lidD = td*(shade*ed_sh*0.93)[..., None]
    occ = 1 - 0.40*np.exp(-np.clip(-vu, 0, None)/9)*min(1, 3*p)*(vu < 0) - 0.25*np.exp(-np.clip(-vd, 0, None)/7)*min(1, 3*p)*(vd < 0)
    base = img*(1 - (1 - occ[..., None])*clip[..., None])
    lidD = lidD*(1 - 0.35*np.exp(-np.clip(-vu, 0, None)/6)*(vu < 0)*min(1, 3*p))[..., None]   # upper lid shades the lower
    out = base*(1 - ad[..., None]) + lidD*ad[..., None]
    out = out*(1 - au[..., None]) + lidU*au[..., None]
    if seam_dark and p > 0.97:   # the lash line where the two meet
        d = (ang - TS - 2.5)*np.pi/180*R; out *= (1 - 0.6*np.exp(-(d/3.0)**2)*(r2 < 1.1)*min(1, (p - 0.97)*40))[..., None]
    a = clip[..., None]*np.clip(au + ad, 0, 1)[..., None]
    return img*(1 - a) + out*a + 0*mt

if __name__ == '__main__':
    e = R0.eye_layer(R0.G0)
    ims = []
    for p in [0, 0.5, 0.8, 1.0]:
        o = lid_apply(e, p); rgb = R0.CUT[..., :3]*(1 - R0.eyeblend) + o*R0.eyeblend
        ims.append(np.clip(rgb[300:660, 330:700], 0, 255).astype(np.uint8))
    b = R0.B if False else cv2.imread(os.path.join(os.path.dirname(__file__), '../../renders/prmonster-3d-blink-2048.png'))
    b = cv2.resize(b, (1024, 1024), interpolation=cv2.INTER_AREA)[300:660, 330:700]
    cv2.imwrite('/tmp/lid.png', np.hstack(ims + [b]))
