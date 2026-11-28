"""Shots for /app-a,b,c at 390x844 and 1440x900. BASE=lab (default) or local (file://). Reports page errors and overflow."""
import asyncio, os, sys, pathlib
from urllib.parse import urlparse
from playwright.async_api import async_playwright
D = pathlib.Path(__file__).parent; OUT = D / 'shots'; OUT.mkdir(exist_ok=True)
LAB = 'https://prmonster-lab.samueladu1970.workers.dev'
LOCAL = 'local' in sys.argv[1:]
ONLY = os.environ.get('ONLY', 'abc')
VP = {'d': (1440, 900), 'm': (390, 844)}
VIEWS = {'d': ['review', 'brief', 'out', 'today'], 'm': ['review', 'review/techisland', 'brief', 'out', 'out/pwa', 'today']}
OVF = """()=>{const W=innerWidth,bad=[];document.querySelectorAll('body *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&r.right>W+1&&getComputedStyle(e).position!=='fixed'){bad.push(e.tagName+'.'+e.className+':'+Math.round(r.right))}});return [document.documentElement.scrollWidth,W,bad.slice(0,6)]}"""
async def main():
    kw = {}
    if not LOCAL and os.environ.get('HTTPS_PROXY'):
        u = urlparse(os.environ['HTTPS_PROXY']); kw['proxy'] = dict(server=f'{u.scheme}://{u.hostname}:{u.port}', username=u.username, password=u.password)
    async with async_playwright() as p:
        b = await p.chromium.launch(**kw)
        for c in ONLY:
            for k, (w, h) in VP.items():
                ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if k == 'm' else 1, is_mobile=k == 'm', has_touch=k == 'm')
                pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                for v in VIEWS[k]:
                    url = (f'file://{D}/app-{c}.html' if LOCAL else f'{LAB}/app-{c}') + '#' + v
                    await pg.goto('about:blank'); await pg.goto(url, wait_until='load'); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(700)
                    ov = await pg.evaluate(OVF)
                    name = f"{c}-{v.replace('/', '-')}-{k}"
                    await pg.screenshot(path=str(OUT / f'{name}.png'))
                    if v in ('review', 'brief', 'out', 'out/pwa') : await pg.screenshot(path=str(OUT / f'{name}-full.png'), full_page=True)
                    print(name, 'overflow' if ov[0] > ov[1] or ov[2] else 'ok', ov if (ov[0] > ov[1] or ov[2]) else '', errs or '')
                # interactions: source open (A inline, B sheet/margin), skip sheet, proof sheet
                url = (f'file://{D}/app-{c}.html' if LOCAL else f'{LAB}/app-{c}')
                await pg.goto('about:blank'); await pg.goto(url + ('#review/techisland' if c == 'b' and k == 'm' else '#review'), wait_until='load'); await pg.wait_for_timeout(500)
                if c != 'c':
                    await pg.locator('.ln').nth(2).click(); await pg.wait_for_timeout(400)
                    await pg.screenshot(path=str(OUT / f'{c}-source-{k}.png'))
                    if await pg.locator('#sheet[open]').count(): await pg.keyboard.press('Escape')
                await pg.locator('[data-act=edit]').first.click(); await pg.wait_for_timeout(400); await pg.screenshot(path=str(OUT / f'{c}-edit-{k}.png')); await pg.keyboard.press('Escape')
                await pg.goto('about:blank'); await pg.goto(url + '#out/pwa', wait_until='load'); await pg.wait_for_timeout(500)
                (await pg.locator('[data-tsel="0"]').click() if c == 'b' else None); await pg.wait_for_timeout(300); await pg.locator('[data-proof]').first.click(); await pg.wait_for_timeout(400); await pg.screenshot(path=str(OUT / f'{c}-proof-{k}.png'))
                await ctx.close()
        if 'a' not in ONLY: await b.close(); return
        # dark mode sample + reduced motion
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, color_scheme='dark', reduced_motion='reduce')
        pg = await ctx.new_page(); await pg.goto((f'file://{D}/app-a.html' if LOCAL else f'{LAB}/app-a') + '#review'); await pg.wait_for_timeout(700)
        await pg.screenshot(path=str(OUT / 'a-review-m-dark.png')); await ctx.close()
        await b.close()
asyncio.run(main())
