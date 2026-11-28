import asyncio, os
from urllib.parse import urlparse
from playwright.async_api import async_playwright
u = urlparse(os.environ['HTTPS_PROXY']); PX = dict(server=f'{u.scheme}://{u.hostname}:{u.port}', username=u.username, password=u.password)
URL = "https://prmonster-lab.samueladu1970.workers.dev/submission-plan"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(proxy=PX)
        for name, w, h in [("d", 1440, 900), ("m", 390, 844)]:
            pg = await b.new_page(viewport={"width": w, "height": h}, ignore_https_errors=True); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(URL, wait_until="networkidle"); await pg.wait_for_timeout(800)
            await pg.screenshot(path=f"shots/plan-{name}.png"); await pg.screenshot(path=f"shots/plan-{name}-full.png", full_page=True)
            ov = await pg.evaluate("document.documentElement.scrollWidth > innerWidth")
            print(name, "errors", errs, "overflow", ov, "font", await pg.evaluate("getComputedStyle(document.body).fontFamily.slice(0,20)"))
        await b.close()
asyncio.run(main())
