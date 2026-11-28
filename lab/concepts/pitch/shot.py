"""Lab shots for /pitch-review: 1440x900 and 390x844, top + full page + after Approve."""
import asyncio, os
from urllib.parse import urlparse
from playwright.async_api import async_playwright
D = os.path.dirname(os.path.abspath(__file__)); LAB = 'https://prmonster-lab.samueladu1970.workers.dev'
u = urlparse(os.environ['HTTPS_PROXY']); PX = dict(server=f'{u.scheme}://{u.hostname}:{u.port}', username=u.username, password=u.password)
VP = {'d': (1440, 900), 'm': (390, 844)}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(proxy=PX)
        for k, (w, h) in VP.items():
            c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1 if w > 1000 else 2, is_mobile=w < 1000, has_touch=w < 1000)
            pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(LAB + '/pitch-review', wait_until='load'); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(1200)
            ov = await pg.evaluate("()=>[document.documentElement.scrollWidth,innerWidth]")
            await pg.screenshot(path=f'{D}/shots/top-{k}.png'); await pg.screenshot(path=f'{D}/shots/full-{k}.png', full_page=True)
            cards = pg.locator('.card')
            for i in range(await cards.count()):
                await cards.nth(i).screenshot(path=f'{D}/shots/card{i+1}-{k}.png')
            await cards.nth(1).locator('details.before summary').click(); await pg.wait_for_timeout(200)
            await cards.nth(1).screenshot(path=f'{D}/shots/card2-before-open-{k}.png')
            await cards.nth(0).locator('.btn').click(); await pg.wait_for_timeout(200)
            await cards.nth(2).locator('.btn').click(); await pg.wait_for_timeout(200)
            await cards.nth(2).locator('.cf').screenshot(path=f'{D}/shots/card3-ask-{k}.png')
            await cards.nth(0).locator('.cf').screenshot(path=f'{D}/shots/card1-approved-{k}.png')
            print(k, 'overflow', ov, 'errors', errs); await c.close()
        await b.close()
asyncio.run(main())
