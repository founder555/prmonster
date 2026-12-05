"""python3 shot.py -> shots/*.png at 390x844 @3x (1170x2532), first screen only, as the phone shows it.
Reports horizontal overflow and any text that is clipped by ellipsis."""
import asyncio, pathlib
from playwright.async_api import async_playwright
D = pathlib.Path(__file__).parent; OUT = D / 'shots'; OUT.mkdir(exist_ok=True)
SHOTS = [('1-today', 'today.html', None), ('2-today-sheet', 'today.html', 'openSheet()'),
         ('3-review', 'review.html', None), ('4-needs-you-step', 'step.html', None),
         ('5-today-scrolled', 'today.html', 'scrollTo(0,520)')]
CHECK = """()=>{const o=[...document.querySelectorAll('.t,.d,.v,.dt')].filter(e=>e.scrollWidth>e.clientWidth+1&&e.offsetParent).map(e=>e.textContent.trim().slice(0,50));
return [document.documentElement.scrollWidth, innerWidth, o]}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for n, f, js in SHOTS:
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
            pg = await ctx.new_page(); await pg.goto((D / f).as_uri(), wait_until='networkidle')
            await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(300)
            if js: await pg.evaluate(js); await pg.wait_for_timeout(700)
            sw, iw, clipped = await pg.evaluate(CHECK)
            await pg.screenshot(path=str(OUT / f'{n}.png'))
            print(n, 'OVERFLOW' if sw > iw else 'ok', 'clipped:', clipped); await ctx.close()
        await b.close()
asyncio.run(main())
