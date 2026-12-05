"""python3 clip.py -> shots/monster-status.mp4 (h264) and .gif: the top of Today at 390 px wide @3x with the mascot animating.
Frames are stepped through the 6 s CSS loop (Web Animations currentTime), so the clip is exact and loops seamlessly. Needs ffmpeg."""
import asyncio, pathlib, subprocess, shutil, tempfile
from playwright.async_api import async_playwright
D = pathlib.Path(__file__).parent; OUT = D / 'shots'; FPS, LOOP = 30, 6000
async def main():
    tmp = pathlib.Path(tempfile.mkdtemp(dir=str(D)))
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        pg = await ctx.new_page(); await pg.goto((D / 'today.html').as_uri(), wait_until='networkidle'); await pg.evaluate('document.fonts.ready')
        box = await pg.evaluate("(()=>{const r=document.querySelector('.stat').getBoundingClientRect();return r.bottom})()")
        h = int((box + 16 + 3) // 4 * 4)   # status bar to just under the status module, on the 4pt grid
        await pg.evaluate("document.getAnimations().forEach(a=>a.pause())")
        for i in range(FPS * LOOP // 1000):
            await pg.evaluate(f"document.getAnimations().forEach(a=>a.currentTime={i * 1000 / FPS})")
            await pg.screenshot(path=str(tmp / f'f{i:04d}.png'), clip={'x': 0, 'y': 0, 'width': 390, 'height': h})
        await b.close()
    f = str(tmp / 'f%04d.png')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', f, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', str(OUT / 'monster-status.mp4')], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', f, '-vf', 'fps=25,scale=780:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a', '-loop', '0', str(OUT / 'monster-status.gif')], check=True)
    shutil.rmtree(tmp); print('clip ok', 390 * 3, 'x', h * 3, LOOP / 1000, 's')
asyncio.run(main())
