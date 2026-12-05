# PRmonster 2.5D bounce loop: reuses prep.py layers and render.py's eye; one Lanczos remap of the
# whole cutout per frame (affine + a gentle height-dependent widening on squash), so fur stays crisp.
# Usage: python3 bounce.py START END  -> $LOOP_WORK/bfr/oNNNN.png (backdrop) and aNNNN.png (RGBA + shadow)
# 2.4 s at 30 fps (frames 0..71), seamless.
import os, sys, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render as R0
WORK = R0.WORK; W = H = 1024; xx, yy = R0.xx, R0.yy
CUT, CA, FOOT, BX, plate, G0 = R0.CUT, R0.CA, R0.FOOT, R0.BX, R0.plate, R0.G0
TOP = float(np.nonzero(CUT[..., 3].max(1) > 20)[0].min()); BH = FOOT - TOP
K = 0.72                     # monster scale in the frame so the hop has headroom
FOOT_OUT = 930.0        # floor line in the output (leaves room above for the hop)
HOP = 0.18*BH*K              # hop height: 18% of body height
T = 2.4; N = 72

def ss(x): x = np.clip(x, 0, 1); return x*x*(3 - 2*x)
U0, U1 = 0.24, 0.64          # take-off, landing (fraction of the loop)
SY = [(0.00, 1.000), (0.06, 0.990), (0.17, 0.925), (0.21, 0.940), (0.24, 1.050), (0.30, 1.045),
      (0.40, 1.005), (0.44, 1.000), (0.50, 1.010), (0.60, 1.050), (0.64, 1.000), (0.68, 0.930),
      (0.73, 0.945), (0.80, 1.020), (0.87, 0.992), (0.93, 1.003), (1.00, 1.000)]
def sy_of(u):
    for (a, va), (b, vb) in zip(SY, SY[1:]):
        if a <= u <= b: return va + (vb - va)*ss((u - a)/(b - a))
    return 1.0
def h_of(u):
    if u <= U0 or u >= U1: return 0.0
    s = (u - U0)/(U1 - U0); return HOP*(1 - abs(2*s - 1)**2.3)   # flatter than a parabola: a little hang
def gaze_of(u):  # tiny glance up around the top of the hop
    g = ss((u - 0.33)/0.07)*(1 - ss((u - 0.50)/0.08)); return G0 + np.array([0.0, -22.0])*g
# blink on landing: lids from lid.py (sphere-shell lids skinned with the body fur), 15-sample motion blur
import lid as LID
BT, TC, TH, TO = 0.655*T, 0.10, 0.04, 0.14
def blink_t(t):
    d = t - BT
    if d < 0 or d > TC + TH + TO: return 0.0
    if d < TC: return float(ss(d/TC))
    if d < TC + TH: return 1.0
    return float(1 - ss((d - TC - TH)/TO))
USE_BLINK = os.environ.get('BOUNCE_BLINK', '1') == '1'

def frame(i):
    u = (i % N)/N; sy = sy_of(u); h = h_of(u); sx = 1/np.sqrt(sy)
    e = R0.eye_layer(gaze_of(u))
    t = u*T
    if USE_BLINK and max(blink_t(t + dt) for dt in (-0.012, 0, 0.012)) > 0:
        e = np.mean([LID.lid_apply(e, blink_t(t + dt)) for dt in np.linspace(-0.014, 0.014, 15)], 0)
    rgb = CUT[..., :3]*(1 - R0.eyeblend) + e*R0.eyeblend
    src = np.dstack([rgb*CA, CA[..., 0]])
    ys = FOOT - (FOOT_OUT - h - yy)/(K*sy)
    rel = np.clip((FOOT - ys)/BH, 0, 1)
    sxl = 1 + (sx - 1)*((1.35 - 0.7*rel) if sy < 1 else 1.0)
    xs = BX + (xx - BX)/(K*sxl)
    c = cv2.remap(src, xs.astype(np.float32), ys.astype(np.float32), cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    c = np.clip(c, 0, None); c[..., 3] = np.clip(c[..., 3], 0, 1); c[..., :3] = np.minimum(c[..., :3], 255*c[..., 3:4])
    q = h/HOP; kk = (1 - 0.45*q)*K/0.98; f = (1 - 0.75*q)
    sh = np.exp(-(((xx - BX)/(330*kk*sx))**2 + ((yy - FOOT_OUT + 6*K)/(34*kk))**2))
    sh2 = np.exp(-(((xx - BX)/(230*kk*sx))**2 + ((yy - FOOT_OUT + 2*K)/(13*kk))**2))
    shade = 1 - (0.32*sh + 0.30*sh2*(1 - q)**1.5)*f
    out = plate*shade[..., None]*(1 - c[..., 3:4]) + c[..., :3]
    sa = (1 - shade)[..., None]*(1 - c[..., 3:4])
    return out, np.dstack([c[..., :3], c[..., 3:4] + sa])

def write(i, d='bfr'):
    out, c = frame(i)
    cv2.imwrite(os.path.join(WORK, f'{d}/o{i:04d}.png'), np.clip(out, 0, 255).astype(np.uint8))
    al = np.clip(c[..., 3], 1e-4, 1)[..., None]
    cv2.imwrite(os.path.join(WORK, f'{d}/a{i:04d}.png'), np.clip(np.dstack([c[..., :3]/al, c[..., 3:4]*255]), 0, 255).astype(np.uint8))
if __name__ == '__main__':
    a, b = int(sys.argv[1]), int(sys.argv[2]); os.makedirs(os.path.join(WORK, 'bfr'), exist_ok=True)
    for i in range(a, b): write(i)
