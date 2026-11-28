"""Shots: python3 shot.py [lab] NAME... ; each NAME is a key of SHOTS. BASE=local server (serve.py on 8765) unless 'lab'.
Viewports: m 390x844 @2x touch, d 1440x900, s 1280x720. Reports page errors and horizontal overflow."""
import asyncio, os, sys, pathlib, json
from urllib.parse import urlparse
from playwright.async_api import async_playwright
D = pathlib.Path(__file__).parent; OUT = D / 'shots'; OUT.mkdir(exist_ok=True)
LAB = 'lab' in sys.argv[1:]; BASE = 'https://prmonster-lab.<your-subdomain>.workers.dev' if LAB else 'http://127.0.0.1:8765'
VP = {'m': (390, 844), 'd': (1440, 900), 's': (1280, 720)}
OVF = """()=>{const W=innerWidth,bad=[];document.querySelectorAll('body *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&r.right>W+1&&getComputedStyle(e).position!=='fixed'&&!e.closest('[data-ovok]')){bad.push(e.tagName+'.'+e.className+':'+Math.round(r.right))}});return [document.documentElement.scrollWidth,W,bad.slice(0,6)]}"""
# name: (path, [actions]) ; action = ('click', sel) | ('key', k) | ('wait', ms) | ('eval', js) | ('scroll', sel) | ('full',) | ('snap', suffix)
SHOTS = json.loads((D / 'shots.json').read_text())
async def run(b, name, vps):
    path, acts = SHOTS[name]
    for k in vps:
        w, h = VP[k]
        ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if k == 'm' else 1, is_mobile=k == 'm', has_touch=k == 'm',
                                  reduced_motion='reduce' if name.endswith('-rm') else 'no-preference')
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await pg.goto(BASE + path, wait_until='load'); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(1200)
        full = False; snapped = False
        for a in acts:
            t = a[0]
            if t == 'click': await pg.locator(a[1]).first.click()
            elif t == 'tap': await pg.locator(a[1]).first.tap()
            elif t == 'key': await pg.keyboard.press(a[1])
            elif t == 'wait': await pg.wait_for_timeout(a[1])
            elif t == 'eval': await pg.evaluate(a[1])
            elif t == 'scroll': await pg.locator(a[1]).first.scroll_into_view_if_needed(); await pg.wait_for_timeout(300)
            elif t == 'full': full = True
            elif t == 'snap': await pg.screenshot(path=str(OUT / f'{name}-{a[1]}-{k}.png')); snapped = True
        ov = await pg.evaluate(OVF)
        await pg.screenshot(path=str(OUT / f'{name}-{k}.png'), full_page=full)
        print(f'{name}-{k}', 'OVERFLOW ' + str(ov) if (ov[0] > ov[1] or ov[2]) else 'ok', errs or '')
        await ctx.close()
async def main():
    names = [a for a in sys.argv[1:] if a != 'lab' and not a.startswith('vp=')]
    vps = next((a[3:] for a in sys.argv[1:] if a.startswith('vp=')), 'mds')
    kw = {}
    if os.environ.get('HTTPS_PROXY'):
        u = urlparse(os.environ['HTTPS_PROXY']); kw['proxy'] = dict(server=f'{u.scheme}://{u.hostname}:{u.port}', username=u.username, password=u.password, bypass='127.0.0.1,localhost')
    async with async_playwright() as p:
        b = await p.chromium.launch(**kw)
        for n in names: await run(b, n, vps)
        await b.close()
asyncio.run(main())
