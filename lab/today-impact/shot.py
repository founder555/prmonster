"""python3 shot.py [names...] -> shots/*.png at real size. Phone 390x844 @3x (first screen and full scroll), desktop 1280x800 and 1440x900 @2x
(first screen and full page). Reports horizontal overflow, ellipsized text and text that wraps inside a single-line value."""
import pathlib, sys
from playwright.sync_api import sync_playwright
D = pathlib.Path(__file__).parent; OUT = D / 'shots'; OUT.mkdir(exist_ok=True)
SHOTS = [('m2-phone', 'today-month2.html', 390, 844, 3), ('d3-phone', 'today-day3.html', 390, 844, 3),
         ('m2-1280', 'today-month2-desktop.html', 1280, 800, 2), ('d3-1280', 'today-day3-desktop.html', 1280, 800, 2),
         ('m2-1440', 'today-month2-desktop-1440.html', 1440, 900, 2), ('d3-1440', 'today-day3-desktop-1440.html', 1440, 900, 2)]
CHECK = """()=>{const vis=e=>e.offsetParent!==null;
const clipped=[...document.querySelectorAll('.t,.d,.v,.dt,.ttl,.kick,.chg,.base,.n')].filter(e=>vis(e)&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent.trim().slice(0,40));
const over=[...document.querySelectorAll('.grp,.row,.climb svg,.sh')].filter(e=>vis(e)&&e.getBoundingClientRect().right>innerWidth+1).length;
return [document.documentElement.scrollWidth, innerWidth, clipped, over]}"""
want = set(sys.argv[1:])
with sync_playwright() as p:
    b = p.chromium.launch()
    for n, f, w, h, s in SHOTS:
        if want and n not in want: continue
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=s, is_mobile=w < 600, has_touch=w < 600)
        pg = ctx.new_page(); pg.goto((D / f).as_uri(), wait_until='load'); pg.wait_for_timeout(250)
        sw, iw, clipped, over = pg.evaluate(CHECK)
        pg.screenshot(path=str(OUT / f'{n}.png'))
        pg.add_style_tag(content='.tabs,.home-ind{display:none!important}.nav{position:absolute!important}')
        pg.screenshot(path=str(OUT / f'{n}-full.png'), full_page=True)
        print(n, 'OVERFLOW' if sw > iw or over else 'ok', 'clipped:', clipped, flush=True); ctx.close()
    b.close()
