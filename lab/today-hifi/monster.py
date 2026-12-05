"""python3 monster.py -> img/monster-*.png: the real PRmonster mascot (lab/brand/icon/prmonster-monster-512.png) split into layers
so the eye can blink and look around. Nothing is drawn new: the body is the original PNG, the eyeball and iris are cut from it,
the sclera behind the iris is filled from its own pixels (OpenCV inpaint), and the eyelid is the mascot's own fur from just above the eye.
Geometry (512 px space) goes to img/monster.json and is used as percentages in hifi.css. Needs numpy, opencv-python-headless, Pillow."""
import json, pathlib, numpy as np, cv2
from PIL import Image
D = pathlib.Path(__file__).resolve().parent; R = D.parent.parent; OUT = D / 'img'
im = np.array(Image.open(R / 'lab/brand/icon/prmonster-monster-512.png').convert('RGBA'))
r = im[..., 0].astype(int); Y, X = np.mgrid[:512, :512]
EC, ER, S = (256, 241), 80, 84                       # eyeball centre, radius, half size of the eye layer
cand = ((X - EC[0])**2 + (Y - EC[1])**2 <= ER**2) & (r < 175) & ((X - 286)**2 + (Y - 237)**2 < 45**2)
ys, xs = np.nonzero(cand); IC = (int(round(xs.mean())), int(round(ys.mean())))
IR = int(round(np.percentile(np.hypot(xs - IC[0], ys - IC[1]), 97))) + 2
mask = (((X - IC[0])**2 + (Y - IC[1])**2) <= (IR + 4)**2).astype(np.uint8) * 255
inp = cv2.cvtColor(cv2.inpaint(cv2.cvtColor(im[..., :3], cv2.COLOR_RGB2BGR), mask, 12, cv2.INPAINT_TELEA), cv2.COLOR_BGR2RGB)
m3 = (cv2.GaussianBlur(mask, (0, 0), 3) / 255.)[..., None]; inp = (inp * (1 - m3) + cv2.GaussianBlur(inp, (0, 0), 6) * m3).astype(np.uint8)
def disc(rgb, c, half, rad):
    out = np.zeros((2 * half, 2 * half, 4), np.uint8); out[..., :3] = rgb[c[1] - half:c[1] + half, c[0] - half:c[0] + half, :3]
    yy, xx = np.mgrid[:2 * half, :2 * half]; out[..., 3] = (np.clip((rad - np.hypot(xx - half + .5, yy - half + .5)) / 2 + .5, 0, 1) * 255).astype(np.uint8)
    return Image.fromarray(out)
half = lambda i: i.resize((i.width // 2, i.height // 2), Image.LANCZOS)   # ship at 256 space: 168 px is the most a 56 px mascot needs at 3x
# defringe: the source PNG carries a dark halo on its outline; refill edge pixels from the fur inside and tighten the alpha by 1 px
a = im[..., 3]; core = (a >= 250).astype(np.uint8)
fill = cv2.cvtColor(cv2.inpaint(cv2.cvtColor(im[..., :3], cv2.COLOR_RGB2BGR), (1 - core) * 255, 6, cv2.INPAINT_TELEA), cv2.COLOR_BGR2RGB)
body = im.copy(); body[..., :3] = np.where(core[..., None] == 1, im[..., :3], fill)
body[..., 3] = cv2.GaussianBlur(cv2.erode(a, np.ones((3, 3), np.uint8)), (0, 0), .8)
half(Image.fromarray(body)).save(OUT / 'monster-body.png')
half(disc(inp, EC, S, ER + 2)).save(OUT / 'monster-sclera.png')
IS = IR + 2; half(disc(im, IC, IS, IR)).save(OUT / 'monster-iris.png')
p = im[70:158, EC[0] - S:EC[0] + S, :3]; half(Image.fromarray(np.concatenate([p[::-1], p], 0))).save(OUT / 'monster-lid.png')
json.dump(dict(eye_centre=EC, eye_r=ER, eye_half=S, iris_centre=IC, iris_r=IR, iris_half=IS), open(OUT / 'monster.json', 'w'))
print('monster layers ok', dict(EC=EC, IC=IC, IR=IR))
