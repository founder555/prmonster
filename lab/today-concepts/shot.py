"""python3 shot.py -> shots/<name>-390.png (390x844 @2x, full page) and shots/<name>-1280.png (1280x800 @1x, full page),
plus shots/board.png (the three phones side by side). Reports horizontal overflow."""
import asyncio, pathlib
from playwright.async_api import async_playwright
D = pathlib.Path(__file__).parent; OUT = D / 'shots'; OUT.mkdir(exist_ok=True)
NAMES = ['a-briefing', 'b-decisions', 'c-ladder']
OVF = "()=>[document.documentElement.scrollWidth, innerWidth]"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for n in NAMES:
            for w, h, sc, mob in [(390, 844, 2, True), (1280, 800, 1, False)]:
                ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=sc, is_mobile=mob, has_touch=mob)
                pg = await ctx.new_page(); await pg.goto((D / f'{n}.html').as_uri(), wait_until='networkidle')
                await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(400)
                sw, iw = await pg.evaluate(OVF)
                await pg.screenshot(path=str(OUT / f'{n}-{w}.png'), full_page=(w == 1280))
                if w == 390: await pg.screenshot(path=str(OUT / f'{n}-390-full.png'), full_page=True)
                print(n, w, 'OVERFLOW' if sw > iw else 'ok'); await ctx.close()
        # board: the three phone first screens side by side
        html = '<html><head><style>@font-face{font-family:PJ;src:url(' + (D / 'font/pjs-latin.woff2').as_uri() + ');font-weight:400 600}</style></head><body style="margin:0;background:#F5F3EF;font:600 28px PJ,sans-serif;display:flex;gap:48px;padding:48px">' + ''.join(
            f'<figure style="margin:0"><figcaption style="margin-bottom:20px;color:#111">{t}</figcaption><img src="{(OUT / (n + "-390.png")).as_uri()}" style="width:390px;border:1px solid #e3dfd9;border-radius:24px;display:block"></figure>'
            for n, t in zip(NAMES, ['A. Morning briefing (pick)', 'B. Decisions', 'C. The ladder'])) + '</body></html>'
        (OUT / 'board.html').write_text(html)
        ctx = await b.new_context(viewport={'width': 48 * 4 + 390 * 3 + 2, 'height': 1040}, device_scale_factor=2)
        pg = await ctx.new_page(); await pg.goto((OUT / 'board.html').as_uri()); await pg.wait_for_timeout(500)
        await pg.screenshot(path=str(OUT / 'board.png'), full_page=True); (OUT / 'board.html').unlink()
        await b.close()
asyncio.run(main())
