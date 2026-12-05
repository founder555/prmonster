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

## Loading loop (512 x 512, 4 s, 30 fps, seamless)
`loading.mp4` (h264, Cream #F5F3EF background), `loading.webm` (VP9 with alpha),
`loading.gif` (320 px, 15 fps, Cream background).
Rebuild: `python3 tools/capture.py frames --size 512 --bg transparent --out /tmp/fr`
(re-run until all 120 frames exist), then:

    ffmpeg -framerate 30 -i /tmp/fr/f%04d.png -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 37 -auto-alt-ref 0 -metadata:s:v:0 alpha_mode=1 loading.webm
    ffmpeg -f lavfi -i color=c=0xF5F3EF:s=512x512:r=30 -framerate 30 -i /tmp/fr/f%04d.png -filter_complex "[0][1]overlay=shortest=1,format=yuv420p" -c:v libx264 -crf 18 -preset slow -movflags +faststart loading.mp4
    ffmpeg -f lavfi -i color=c=0xF5F3EF:s=512x512:r=30 -framerate 30 -i /tmp/fr/f%04d.png -filter_complex "[0][1]overlay=shortest=1,select='not(mod(n\,2))',setpts=N/15/TB,scale=320:320:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=3" -r 15 -loop 0 loading.gif
