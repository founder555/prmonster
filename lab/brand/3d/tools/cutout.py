"""Hero renders: 1024 generated masters (raw/) -> 2048 light-bg PNG + 2048 transparent cutout.

  pip install "rembg[cpu]" pillow numpy
  python3 tools/cutout.py   (run from lab/brand/3d)

Cutout: rembg isnet-general-use + alpha matting, then edge decontamination
(the light studio background is un-mixed from semi-transparent fur pixels, and
grey fringe pixels from the backdrop or floor shadow are faded, so there is no
pale halo on dark backgrounds). Upscale is Lanczos 2x: the
masters come out of the image model at 1024.
"""
import os
import numpy as np
from PIL import Image, ImageFilter
from rembg import new_session, remove

POSES = {
    "front": "hero-front.png",
    "three-quarter": "hero-three-quarter-v2.png",
    "look-up": "hero-look-up-v2.png",
    "blink": "hero-blink-v2.png",
}
os.makedirs("renders", exist_ok=True)
sess = new_session("isnet-general-use")
for pose, src in POSES.items():
    im = Image.open(os.path.join("raw", src)).convert("RGB")
    big = im.resize((2048, 2048), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=40, threshold=2))
    big.save(f"renders/prmonster-3d-{pose}-2048.png", optimize=True)

    cut = remove(im, session=sess, alpha_matting=True, alpha_matting_foreground_threshold=240,
                 alpha_matting_background_threshold=12, alpha_matting_erode_size=6)
    a = np.asarray(cut).astype(np.float32) / 255.0
    rgb, al = np.asarray(im).astype(np.float32) / 255.0, a[..., 3:4]
    border = np.concatenate([rgb[:24].reshape(-1, 3), rgb[-24:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    safe = np.clip(al, 0.08, 1.0)
    fg = np.clip((rgb - (1 - al) * bg) / safe, 0, 1)
    fg = np.where(al > 0.98, rgb, fg)
    # fringe pixels that are still grey (studio background or floor shadow) are not fur: fade them
    sat = fg[..., 0:1] - np.maximum(fg[..., 1:2], fg[..., 2:3])
    redness = np.clip((sat - 0.06) / 0.22, 0, 1)
    al = np.where(al < 0.98, al * redness, al)
    al = np.where(al < 0.02, 0, al)
    out = np.concatenate([fg, al], axis=-1)
    out = Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA")
    # upscale premultiplied to avoid dark/bright fringes
    pm = np.asarray(out).astype(np.float32) / 255.0
    pm[..., :3] *= pm[..., 3:4]
    up = [Image.fromarray((pm[..., i] * 255 + 0.5).astype(np.uint8)).resize((2048, 2048), Image.LANCZOS) for i in range(4)]
    up = np.stack([np.asarray(u).astype(np.float32) / 255.0 for u in up], -1)
    up[..., :3] = np.where(up[..., 3:4] > 1e-3, up[..., :3] / np.maximum(up[..., 3:4], 1e-3), 0)
    Image.fromarray((np.clip(up, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA").save(
        f"renders/prmonster-3d-{pose}-cutout-2048.png", optimize=True)
    print(pose, "bg", (bg * 255).round(), flush=True)
