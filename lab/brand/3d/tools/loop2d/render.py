# PRmonster 2.5D loading loop, step 2: render frames from the layers prep.py made.
# Usage: python3 render.py START END   -> $LOOP_WORK/fr/oNNNN.png (on backdrop) and aNNNN.png (RGBA + shadow)
# 4 s, 30 fps (frames 0..119), seamless. Everything is periodic in 4 s.
#   breath: 1.2% stretch / 0.6% slim, anchored at the floor contact; 2.5 px (at 1024) lift; soft contact shadow follows
#   gaze:   the render's own iris is mapped onto the eyeball sphere and rotated (left, then up to the
#           look-up render's position, then home); the sclera shading and catch-light stay fixed
#   blink:  upper and lower lids made of the blink render's lid fur slide in under the socket rim and meet
#           at its seam (close 120 ms, hold 35 ms, open 150 ms), short 9-sample motion blur
import os, sys, numpy as np, cv2
WORK = os.environ.get('LOOP_WORK', '/tmp/loop2d')
Z = np.load(os.path.join(WORK, 'layers.npz'))
F, B, CUT, scl, irisrgb, ia, hl = [Z[k].astype(np.float32) for k in 'F B CUT scl irisrgb ia hl'.split()]
disk = Z['disk'].astype(np.uint8); el = Z['el']; iel = Z['iel']
H = W = 1024; yy, xx = np.mgrid[:H, :W].astype(np.float32)
CX, CY, R = float(el[0]), float(el[1]), 160.0          # eyeball sphere (slightly bigger than the visible disk)
G0 = np.array([float(iel[0]) - CX, float(iel[1]) - CY])  # iris offset in the render

# lid fur pulled 70% toward the body fur colour around the socket (the blink render's lid is pinker)
ring = (cv2.dilate(disk, np.ones((101, 101), np.uint8)) > 0) & ~(cv2.dilate(disk, np.ones((41, 41), np.uint8)) > 0)
inn = cv2.erode(disk, np.ones((21, 21), np.uint8)) > 0
ml, sl = B[inn].mean(0), B[inn].std(0); mf, sf = F[ring].mean(0), F[ring].std(0)
mt = ml + (mf - ml)*0.7; stt = sl + (sf - sl)*0.7
B = np.clip((B - ml)*(stt/sl) + mt*np.array([1, 1, 0.96], np.float32), 0, 255).astype(np.float32)

diskf = cv2.GaussianBlur(disk.astype(np.float32), (0, 0), 1.0)
diskIn = cv2.GaussianBlur(cv2.erode(disk, np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 1.5)
lidclip = cv2.GaussianBlur(cv2.dilate(disk, np.ones((11, 11), np.uint8)).astype(np.float32), (0, 0), 1.2)
eyeblend = cv2.GaussianBlur(cv2.dilate(disk, np.ones((31, 31), np.uint8)).astype(np.float32), (0, 0), 3)[..., None]
Sl = cv2.GaussianBlur(cv2.cvtColor(scl, cv2.COLOR_BGR2GRAY), (0, 0), 5) + 1

# seam (lash line) of the closed lid in the blink render
Gb = cv2.cvtColor(B, cv2.COLOR_BGR2GRAY); cols = np.arange(W); L = np.full(W, np.nan)
for x in range(int(CX - 150), int(CX + 151)):
    ys = np.arange(455, 560)
    if disk[ys, x].min() > 0: L[x] = ys[np.argmin(cv2.GaussianBlur(Gb[:, x:x+1], (1, 5), 0)[455:560, 0])]
ok = ~np.isnan(L); SEAM = (np.polyval(np.polyfit(cols[ok], L[ok], 4), cols).astype(np.float32) + 2.0)[None, :]
ys_d, xs_d = np.nonzero(disk)
HU = float((SEAM[0, xs_d] - ys_d.min()).max() + 8); HD = float((ys_d.max() - SEAM[0, xs_d]).max() + 8)
LS = 0.95  # lid sampled 5% larger so it fully fills the socket
iris_pm = np.dstack([irisrgb*ia[..., None], ia])

def rotmat(a, b):
    a = a/np.linalg.norm(a); b = b/np.linalg.norm(b); v = np.cross(a, b); c = a @ b; s = np.linalg.norm(v)
    if s < 1e-8: return np.eye(3)
    k = v/s; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); th = np.arctan2(s, c)
    return np.eye(3) + np.sin(th)*K + (1 - np.cos(th))*K @ K
def dirof(o):
    x, y = o[0]/R, o[1]/R; return np.array([x, y, np.sqrt(max(1e-6, 1 - x*x - y*y))])

def eye_layer(off):
    Ri = rotmat(dirof(G0), dirof(off)).T
    sx = (xx - CX)/R; sy = (yy - CY)/R; r2 = sx*sx + sy*sy; sz = np.sqrt(np.clip(1 - r2, 0, 1))
    qx = Ri[0, 0]*sx + Ri[0, 1]*sy + Ri[0, 2]*sz; qy = Ri[1, 0]*sx + Ri[1, 1]*sy + Ri[1, 2]*sz; qz = Ri[2, 0]*sx + Ri[2, 1]*sy + Ri[2, 2]*sz
    mx = (CX + R*qx).astype(np.float32); my = (CY + R*qy).astype(np.float32)
    bad = (r2 >= 1) | (qz <= 0); mx[bad] = -50; my[bad] = -50
    ir = np.clip(cv2.remap(iris_pm, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=0), 0, None)
    a = np.clip(ir[..., 3], 0, 1)*diskIn
    light = np.clip(Sl/np.maximum(cv2.remap(Sl, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), 1), 0.55, 1.25)
    return scl*(1 - a[..., None]) + ir[..., :3]*light[..., None]*diskIn[..., None] + hl

def lids(img, p):
    if p <= 0: return img
    su = (1 - p)*HU; sd = (1 - p)*HD
    lx = (CX + (xx - CX)*LS).astype(np.float32)
    myu = (yy + su).astype(np.float32); syu = (CY + (myu - CY)*LS).astype(np.float32)
    U = cv2.remap(B, lx, syu, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); au = np.clip(SEAM - syu + 0.5, 0, 1)
    myd = (yy - sd).astype(np.float32); syd = (CY + (myd - CY)*LS).astype(np.float32)
    D = cv2.remap(B, lx, syd, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); ad = np.clip(syd - SEAM + 0.5, 0, 1)
    dU = yy - (SEAM - su); dD = (SEAM + sd) - yy
    sh = 1 - 0.38*np.exp(-np.clip(dU, 0, None)/9)*(dU > 0)*min(1, p*3)
    sh *= 1 - 0.25*np.exp(-np.clip(dD, 0, None)/7)*(dD > 0)*min(1, p*3)
    base = img*(1 - (1 - sh[..., None])*diskf[..., None])
    s = np.clip(au + ad, 0, 1); a = s*lidclip
    lid = (U*au[..., None] + D*ad[..., None])/np.maximum(s, 1e-3)[..., None]
    return base*(1 - a[..., None]) + lid*a[..., None]

def ease(x): x = np.clip(x, 0, 1); return x*x*(3 - 2*x)
def ease2(x): x = np.clip(x, 0, 1); return 0.5 - 0.5*np.cos(np.pi*x)
LEFT = np.array([14.0, 3.0]); UP = np.array([12.0, -76.0])   # UP matches the look-up render's iris
KEYS = [(0.0, G0), (0.30, G0), (0.80, LEFT), (1.35, LEFT), (1.90, UP), (2.45, UP), (3.00, G0), (4.0, G0)]
def gaze(t):
    for (t0, a), (t1, b) in zip(KEYS, KEYS[1:]):
        if t0 <= t <= t1: return a + (b - a)*ease2((t - t0)/(t1 - t0))
    return G0
BT, TC, TH, TO = 3.25, 0.12, 0.035, 0.15
def blink(t):
    d = t - BT
    if d < 0 or d > TC + TH + TO: return 0.0
    if d < TC: return float(ease(d/TC))
    if d < TC + TH: return 1.0
    return float(1 - ease((d - TC - TH)/TO))

CA = CUT[..., 3:4]/255.0
FOOT = float(np.nonzero(CUT[..., 3].max(1) > 20)[0].max()); BX = CX
plate = cv2.imread(os.path.join(WORK, 'plate-1024.png')).astype(np.float32)
def creature(t):
    e = eye_layer(gaze(t))
    if blink(t) > 0: e = np.mean([lids(e, blink(t + dt)) for dt in np.linspace(-0.005, 0.005, 9)], 0)
    rgb = CUT[..., :3]*(1 - eyeblend) + e*eyeblend
    return np.dstack([rgb*CA, CA[..., 0]])
def frame(t):
    s = 0.012*np.sin(2*np.pi*t/4.0); lift = 2.5*(1 + np.sin(2*np.pi*t/4.0 - 0.6))
    sx, sy = 1 - 0.5*s, 1 + s
    M = np.array([[sx, 0, BX - sx*BX], [0, sy, FOOT - sy*FOOT - lift]], np.float32)
    c = np.clip(cv2.warpAffine(creature(t), M, (W, H), flags=cv2.INTER_LANCZOS4, borderValue=0), 0, None); c[..., 3] = np.clip(c[..., 3], 0, 1)
    k = 1 - lift/12
    sh = np.exp(-(((xx - BX)/(330*k*sx))**2 + ((yy - FOOT + 6)/(34*k))**2)); sh2 = np.exp(-(((xx - BX)/(230*k))**2 + ((yy - FOOT + 2)/(13*k))**2))
    shade = 1 - (0.32*sh + 0.28*sh2)*(1 - lift/10)
    out = plate*shade[..., None]*(1 - c[..., 3:4]) + c[..., :3]
    sa = (1 - shade)[..., None]*(1 - c[..., 3:4])
    return out, np.dstack([c[..., :3], c[..., 3:4] + sa])
if __name__ == '__main__':
    a, b = int(sys.argv[1]), int(sys.argv[2]); os.makedirs(os.path.join(WORK, 'fr'), exist_ok=True)
    for i in range(a, b):
        out, c = frame(i/30.0)
        cv2.imwrite(os.path.join(WORK, f'fr/o{i:04d}.png'), np.clip(out, 0, 255).astype(np.uint8))
        al = np.clip(c[..., 3], 1e-4, 1)[..., None]
        cv2.imwrite(os.path.join(WORK, f'fr/a{i:04d}.png'), np.clip(np.dstack([c[..., :3]/al, c[..., 3:4]*255]), 0, 255).astype(np.uint8))
