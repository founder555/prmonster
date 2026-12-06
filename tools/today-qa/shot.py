# Playwright QA for Today: screenshots at 320, 390 (phone, 3x), 1280 and 1440 (2x); fails on horizontal overflow or a
# value that spills out of its card. Reduced motion is forced so every number shows its final state. python3 shot.py <dir>
import sys, json, pathlib
from playwright.sync_api import sync_playwright
D = pathlib.Path(sys.argv[1]).resolve(); out = D / 'shots'; out.mkdir(exist_ok=True); bad = []
CHECK = """() => { const W = document.documentElement.clientWidth, o = [];
  if (document.documentElement.scrollWidth > W + 1) o.push('page overflow ' + document.documentElement.scrollWidth + ' > ' + W);
  for (const el of document.querySelectorAll('.mt,.clip,.hero,.pass,.strip,.only,.crow,.rung,.prow,.evc,.stat,.feedsum')) {
    const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) o.push('outside viewport: ' + el.className);
    for (const c of el.querySelectorAll('*')) { const q = c.getBoundingClientRect(); if (q.width && q.right > r.right + 2 && getComputedStyle(c).position !== 'absolute' && !c.closest('svg')) { o.push('spills: ' + el.className + ' > ' + c.tagName + '.' + c.className); break; } } }
  return o; }"""
with sync_playwright() as p:
    b = p.chromium.launch()
    for name in ('month2', 'day3'):
        for w, h, s, tag in ((320, 700, 3, '320'), (390, 844, 3, '390'), (1280, 800, 2, '1280'), (1440, 900, 2, '1440')):
            pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=s, reduced_motion='reduce', has_touch=w < 1000, is_mobile=w < 1000)
            pg.goto((D / f'{name}.html').as_uri() + '#still'); pg.wait_for_timeout(400)
            issues = pg.evaluate(CHECK)
            if issues: bad.append((name, tag, issues[:6]))
            pg.screenshot(path=str(out / f'{name}-{tag}.png'))
            pg.screenshot(path=str(out / f'{name}-{tag}-full.png'), full_page=True)
            pg.close()
    b.close()
print(json.dumps(bad, indent=1) if bad else 'no overflow at 320, 390, 1280, 1440')
