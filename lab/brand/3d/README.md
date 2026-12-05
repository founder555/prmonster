# PRmonster 3D (lab/brand only)

Source of truth: `lab/brand/icon/prmonster-monster-512.png`. Round red fur ball, one eye
(white sclera, dark grey iris, black pupil), small tuft on top. No arms, legs, mouth or
other characters. Brand fur: the master's median fur is about #AD281C to #BD3529; Monster Red is #E8201B.

## Hero renders (`renders/`, 2048 x 2048)
| pose | light bg | transparent |
|---|---|---|
| front hero | prmonster-3d-front-2048.png | prmonster-3d-front-cutout-2048.png |
| three-quarter | prmonster-3d-three-quarter-2048.png | prmonster-3d-three-quarter-cutout-2048.png |
| eye looking up | prmonster-3d-look-up-2048.png | prmonster-3d-look-up-cutout-2048.png |
| blink | prmonster-3d-blink-2048.png | prmonster-3d-blink-cutout-2048.png |

Made with the image model using the 512 master as reference (1024 masters in `raw/`), Lanczos 2x
to 2048, cutouts by `tools/cutout.py` (rembg isnet + alpha matting + edge decontamination).
Best two: front and look-up.

Rejected candidates kept in `raw/` for the record: `hero-look-up.png` (copied the flat cutout edge, no
studio light), `hero-happy-squint.png` (reads grumpy, bulging brow), `hero-happy-squint-v2.png`
(lid arch reads as a frowning mouth), `hero-blink.png` (lash line looks like stitches),
`hero-three-quarter.png` (grey ring round the eye). A happy squint pose did not come out
on-model in three tries, so blink stands in for it.

Known flaws: the 2048 files are upscaled from 1024 (fine at web sizes, soft at print size).
The blink lid reads a little like a ball set in the socket. Cutouts have a slightly hard edge
where the fur meets the floor, and a faint soft halo on very dark backgrounds.

## Real-time 3D (`monster.html` + `monster.js`)
Three.js r170, vendored in `vendor/`. Serve the folder over http and open `monster.html`.
Body = 96 fur shells (shader) + real strand geometry for the crown tuft and the outline guard hairs;
glossy eyeball with an iris texture, velvet red upper and lower lids that blink.
Idle: bob, breath, fur sway, glance, one blink, all periodic in 4 s. The eye follows the cursor;
double-click for a happy squint. `prefers-reduced-motion`: still pose, no blink, the eye
follows the cursor without easing. Params: `?bg=transparent`, `?view=threequarter`.

`monster.glb` (3.3 MB): body skin, tuft and guard-hair strands, eye with iris texture, both lids
as separate nodes (`upperLid`, `lowerLid`, `eyeBall`) so they can be animated elsewhere. The shell
fur is shader-only and doesn't survive glTF, so the GLB reads as a smooth red ball with
spiky guard hairs, not the soft fur of the live scene. Preview: `tools/glb-preview.png`.

## Loading loop v2 (2.5D from the approved front render, 4 s, 30 fps, seamless)
Made by animating `renders/prmonster-3d-front-2048.png` itself, not the Three.js model, so the fur,
eye gloss, iris texture, catch-light and socket rim are the render's own pixels.
`loading.mp4` (512, h264, the render's own backdrop with its floor shadow re-made), `loading-1024.mp4`,
`loading.webm` (512, VP9 with alpha, contact shadow kept as semi-transparent black), `loading.gif` (320 px, 15 fps).
Motion: breath (1.2% stretch / 0.6% slim, anchored at the floor) with a 1 to 2 px lift and a contact
shadow that follows it; the iris (cut from the render) rotates on the eyeball sphere: left, then up to
the look-up render's position, then home, while the sclera shading and catch-light stay fixed; one blink
at 3.25 s (close 120 ms, hold 35 ms, open 150 ms) with lids made from the blink render's lid fur,
colour-matched toward the body fur, sliding in under the socket rim. No fur warping beyond the breath scale.
QA frames: `raw/loading-v2-frames/` (t0s to t3s, blink-closed, blink-mid, sheet, zoom).
Rebuild from `lab/brand/3d/` (Python + OpenCV + ffmpeg, intermediates in /tmp/loop2d):

    python3 tools/loop2d/prep.py
    python3 tools/loop2d/render.py 0 60 & python3 tools/loop2d/render.py 60 120 & wait
    sh tools/loop2d/encode.sh

Known flaws: the closed lid still reads a little like a fuzzy ball set in the socket (inherited from
the blink render); the two motion-blurred blink frames are soft; the iris rim keeps the render's light
upper-right edge as it moves; the h264 loop point differs by about one frame of encoder noise.

v1 (procedural Three.js capture) is kept as `raw/loading-v1.mp4/.webm/.gif`; `tools/capture.py` rebuilds it.

Bounce loop: `cd tools/loop2d && python3 prep.py && python3 bounce.py 0 72` (BOUNCE_BLINK=0 to skip the landing blink), then `sh tools/loop2d/encode.sh` from lab/brand/3d/.
