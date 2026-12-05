"""python3 desktop_shot.py [clip] -> shots/desktop-today.png and desktop-today-detail.png at 1440x900 @2x (2880x1800), the app itself, no frame.
Reports horizontal overflow, text clipped by ellipsis and the fonts that loaded. With 'clip': shots/desktop-status.mp4, the status row looping (6 s)."""
import asyncio, pathlib, subprocess, shutil, sys, tempfile
from playwright.async_api import async_playwright
D = pathlib.Path(__file__).parent; OUT = D / 'shots'; OUT.mkdir(exist_ok=True)
SHOTS = [('desktop-today', "select('sg')"), ('desktop-today-detail', "select('mic')")]
CHECK = """()=>{const vis=e=>e.offsetParent;
const clip=[...document.querySelectorAll('.t,.d,.dt,.btn,.ws,.snav a,.sh span,.stat span,.k,h1,h2')].filter(e=>e.scrollWidth>e.clientWidth+1&&vis(e)).map(e=>e.textContent.trim().slice(0,40));
return [document.documentElement.scrollWidth, innerWidth, clip]}"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=2)
        pg = await ctx.new_page(); await pg.goto((D / 'desktop.html').as_uri(), wait_until='networkidle')
        await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(300)
        if 'clip' not in sys.argv:
            for n, js in SHOTS:
                await pg.evaluate(js); await pg.mouse.move(0, 899); await pg.wait_for_timeout(300)
                await pg.evaluate("document.getAnimations().forEach(a=>{a.pause();a.currentTime=0})")  # mascot at rest, eye open
                sw, iw, clipped = await pg.evaluate(CHECK)
                fonts = await pg.evaluate("[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family)")
                await pg.screenshot(path=str(OUT / f'{n}.png'))
                print(n, 'OVERFLOW' if sw > iw else 'ok', 'clipped:', clipped, 'fonts:', sorted(set(fonts)))
        else:
            tmp = pathlib.Path(tempfile.mkdtemp(dir=str(D)))
            r = await pg.evaluate("(()=>{const r=document.querySelector('.stat').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()")
            x, y, w, h = r[0] - 16, r[1] - 16, r[2] + 32, r[3] + 32
            await pg.evaluate("document.getAnimations().forEach(a=>a.pause())")
            for i in range(180):  # 6 s at 30 fps, stepped through the CSS loop so it loops seamlessly
                await pg.evaluate(f"document.getAnimations().forEach(a=>a.currentTime={i * 1000 / 30})")
                await pg.screenshot(path=str(tmp / f'f{i:04d}.png'), clip={'x': x, 'y': y, 'width': w, 'height': h})
            subprocess.run(['ffmpeg', '-nostdin', '-y', '-loglevel', 'error', '-framerate', '30', '-i', str(tmp / 'f%04d.png'), '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
                            '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', str(OUT / 'desktop-status.mp4')], check=True, stdin=subprocess.DEVNULL)
            shutil.rmtree(tmp); print('clip ok', int(w * 2), 'x', int(h * 2))
        await b.close()
asyncio.run(main())
