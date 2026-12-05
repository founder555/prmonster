# PRmonster 2.5D loading loop, step 1: cut the approved front render into layers.
# Usage: python3 prep.py   (reads ../../renders, writes $LOOP_WORK or /tmp/loop2d)
# Layers (all at 1024, from the render's own pixels, nothing redrawn):
#   scl     eye with the iris removed: sclera filled by a smooth polynomial fit of the
#           surrounding sclera (keeps the render's glossy shading) + matched grain
#   irisrgb iris+pupil from the render, catch-light inpainted out; ia = soft alpha
#   hl      the render's catch-light as an additive layer (stays fixed toward the light)
#   plate   the render's backdrop with the monster and its floor shadow removed
import os, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__))
REN = os.path.join(HERE, '..', '..', 'renders')
WORK = os.environ.get('LOOP_WORK', '/tmp/loop2d'); os.makedirs(WORK, exist_ok=True)
def load(n, flags=cv2.IMREAD_COLOR):
    im = cv2.imread(os.path.join(REN, n), flags)
    return cv2.resize(im, (1024, 1024), interpolation=cv2.INTER_AREA)
F = load('prmonster-3d-front-2048.png').astype(np.float32)
B = load('prmonster-3d-blink-2048.png').astype(np.float32)
CUT = load('prmonster-3d-front-cutout-2048.png', cv2.IMREAD_UNCHANGED).astype(np.float32)
H = W = 1024; yy, xx = np.mgrid[:H, :W].astype(np.float32)

# --- eye geometry: sclera disk and iris ellipse
hsv = cv2.cvtColor(F.astype(np.uint8), cv2.COLOR_BGR2HSV); G = cv2.cvtColor(F, cv2.COLOR_BGR2GRAY)
s = ((hsv[..., 1] < 60) & (hsv[..., 2] > 120)).astype(np.uint8); s[:250] = 0; s[750:] = 0; s[:, :250] = 0; s[:, 780:] = 0
n, l, st, c = cv2.connectedComponentsWithStats(s); i = 1 + np.argmax(st[1:, 4])
cnts, _ = cv2.findContours((l == i).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
disk = np.zeros((H, W), np.uint8); cv2.drawContours(disk, cnts, -1, 1, -1)
el = cv2.fitEllipse(max(cnts, key=len))
ir = ((G < 150) & (disk > 0) & (hsv[..., 1] < 70)).astype(np.uint8)
ir = cv2.morphologyEx(ir, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
n, l, st, c = cv2.connectedComponentsWithStats(ir); i = 1 + np.argmax(st[1:, 4])
ic, _ = cv2.findContours((l == i).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
iel = cv2.fitEllipse(max(ic, key=len))
print('sclera', el, 'iris', iel)
def ell_dist(e, x, y):
    (cx, cy), (a, b), ang = e; t = np.deg2rad(ang); dx, dy = x - cx, y - cy
    u = dx*np.cos(t) + dy*np.sin(t); v = -dx*np.sin(t) + dy*np.cos(t)
    return (np.sqrt((u/(a/2))**2 + (v/(b/2))**2) - 1) * min(a, b) / 2
idist = ell_dist(iel, xx, yy)

# --- clean sclera under the iris
hole = idist < 14
fit = (idist > 18) & (idist < 75) & (cv2.erode(disk, np.ones((15, 15), np.uint8)) > 0) & (G < 248)
X = (xx - el[0][0]) / 160; Y = (yy - el[0][1]) / 160
basis = lambda x, y: np.stack([x**a * y**b for a in range(5) for b in range(5 - a)], -1)
A = basis(X[fit], Y[fit]); Ah = basis(X[hole], Y[hole]); base = F.copy()
for ch in range(3):
    coef, *_ = np.linalg.lstsq(A, F[..., ch][fit], rcond=None); base[..., ch][hole] = Ah @ coef
sd = (F - cv2.GaussianBlur(F, (0, 0), 3))[fit].std(0).mean()
g = np.random.default_rng(1).normal(0, 1, (H, W)).astype(np.float32); g = cv2.GaussianBlur(g, (0, 0), 1.1); g /= g.std()
w = np.clip((14 - idist) / 6, 0, 1)[..., None]
scl = F*(1 - w) + (base + g[..., None]*sd*0.5)*w

# --- iris sprite and catch-light
ia = np.clip((2.5 - idist) / 3.5, 0, 1)
m0 = ((G > 175) & (idist < -4)); ys, xs = np.nonzero(m0); hc = (xs.mean(), ys.mean())
hlm = (((xx - hc[0])**2 + (yy - hc[1])**2 < 26**2) & (G > 95)).astype(np.uint8)
hlm = cv2.dilate(hlm, np.ones((7, 7), np.uint8))
inp = cv2.inpaint(np.clip(F, 0, 255).astype(np.uint8), hlm, 9, cv2.INPAINT_TELEA).astype(np.float32)
irisrgb = np.where(hlm[..., None] > 0, cv2.GaussianBlur(inp, (0, 0), 0.6), F)
hl = np.clip(F - irisrgb, 0, 255) * cv2.GaussianBlur(hlm.astype(np.float32), (0, 0), 2)[..., None]

# --- backdrop plate (monster and its floor shadow removed)
Aa = CUT[..., 3]
m = cv2.dilate((Aa > 8).astype(np.uint8), np.ones((61, 61), np.uint8))
foot = int(np.nonzero(Aa.max(1) > 20)[0].max()); m[foot-80:foot+70, 150:880] = 1
s_ = 64; f = cv2.resize(F, (s_, s_), interpolation=cv2.INTER_AREA); ms = cv2.resize(m, (s_, s_), interpolation=cv2.INTER_NEAREST)
f = cv2.inpaint(np.clip(f, 0, 255).astype(np.uint8), ms, 8, cv2.INPAINT_TELEA).astype(np.float32)
P = cv2.resize(cv2.GaussianBlur(f, (0, 0), 2.5), (1024, 1024), interpolation=cv2.INTER_CUBIC)
wm = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 25)[..., None]
P = cv2.GaussianBlur(F*(1 - wm) + P*wm, (0, 0), 1.5) + np.random.default_rng(3).normal(0, 0.8, F.shape)
cv2.imwrite(os.path.join(WORK, 'plate-1024.png'), np.clip(P, 0, 255).astype(np.uint8))
np.savez(os.path.join(WORK, 'layers.npz'), F=F, B=B, CUT=CUT, disk=disk, scl=scl, irisrgb=irisrgb, ia=ia, hl=hl,
         el=np.array([el[0][0], el[0][1], el[1][0], el[1][1], el[2]]), iel=np.array([iel[0][0], iel[0][1], iel[1][0], iel[1][1], iel[2]]))
print('ok', WORK)
