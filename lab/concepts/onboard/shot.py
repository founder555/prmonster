"""Lab shots for onboarding concepts. python3 shot.py a|b|c [d m]"""
import asyncio, os, sys
from urllib.parse import urlparse
from playwright.async_api import async_playwright
D = os.path.dirname(os.path.abspath(__file__)); LAB = 'https://prmonster-lab.samueladu1970.workers.dev'
u = urlparse(os.environ['HTTPS_PROXY']); PX = dict(server=f'{u.scheme}://{u.hostname}:{u.port}', username=u.username, password=u.password)
VP = {'d': (1440, 900), 'm': (390, 844)}
OV = "()=>[document.documentElement.scrollWidth,innerWidth]"
async def ctx(b, k, rm=False):
    w, h = VP[k]; return await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1 if w > 1000 else 2, is_mobile=w < 1000, has_touch=w < 1000, reduced_motion='reduce' if rm else 'no-preference')
async def open_(c, path):
    pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg._errs = errs
    await pg.goto(LAB + path, wait_until='load'); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(1200); return pg
async def snap(pg, name, full=False):
    await pg.screenshot(path=f'{D}/shots/{name}.png', full_page=full); print(name, await pg.evaluate(OV), pg._errs)
async def part_a(b, k):
    c = await ctx(b, k); pg = await open_(c, '/onboard-a')
    for i in range(5):
        await pg.wait_for_timeout(500); await snap(pg, f'a{i+1}-{k}')
        if i == 1:
            await pg.click('#go'); await pg.wait_for_timeout(200); await snap(pg, f'a2-error-{k}'); await pg.click('#consent')
        if i == 2:
            await pg.click('[data-edit="0"]'); await pg.wait_for_timeout(200); await snap(pg, f'a3-edit-{k}'); await pg.click('[data-edit="0"]')
        await pg.click('#go')
    await pg.wait_for_timeout(500); await snap(pg, f'a6-command-{k}'); await c.close()
async def part_b(b, k):
    c = await ctx(b, k); pg = await open_(c, '/onboard-b')
    await snap(pg, f'b1-top-{k}'); await snap(pg, f'b0-full-{k}', True)
    for i in range(5):
        if i == 1: await pg.click('#consent')
        await pg.click(f'[data-c="{i}"]'); await pg.wait_for_timeout(900)
        if i in (0, 2): await snap(pg, f'b{i+2}-after-confirm{i+1}-{k}')
    await pg.wait_for_timeout(300); await snap(pg, f'b6-ready-{k}'); await c.close()
async def part_c(b, k):
    c = await ctx(b, k); pg = await open_(c, '/onboard-c')
    for i in range(5):
        await pg.wait_for_timeout(1300); await snap(pg, f'c{i+1}-{k}')
        if i == 1: await pg.click(f'#f1 #consent')
        await pg.click('.turn .btn')
    await pg.wait_for_timeout(500); await snap(pg, f'c6-command-{k}'); await c.close()
    c = await ctx(b, k, rm=True); pg = await open_(c, '/onboard-c'); await pg.click('.turn .btn'); await pg.wait_for_timeout(200); await snap(pg, f'c-rm-turn2-{k}'); await c.close()
async def main(part, ks):
    async with async_playwright() as p:
        b = await p.chromium.launch(proxy=PX)
        for k in ks: await globals()['part_' + part](b, k)
        await b.close()
asyncio.run(main(sys.argv[1], sys.argv[2:] or ['d', 'm']))
