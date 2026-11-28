# Review concepts (LAB ONLY, 2026-11-28): /review-1 Margin, /review-2 Deck, /review-3 Desk. Real Aloya drafts (data/review.json, see data.py).
import json, pathlib, re
import appnav, base64
R = pathlib.Path(__file__).parent; V = R / 'review'
D = json.loads((R / 'data/review.json').read_text())
CORE_CSS = (V / 'core.css').read_text(); CORE_JS = (V / 'core.js').read_text()
NAMES = {'1': 'Margin', '2': 'Deck', '3': 'Desk', '0': 'final'}
HERO = 'data:image/webp;base64,' + base64.b64encode((R / 'assets/aloya-hero-nocookie.webp').read_bytes()).decode()
def page(c):
    css = CORE_CSS + (V / f'r{c}.css').read_text() + appnav.CSS; js = (V / f'r{c}.js').read_text()
    tx = '' if c == '0' else f' {c}, {NAMES[c]}'; hj = ('var HERO="' + HERO + '";') if c == '0' else ''
    data = json.dumps(D, ensure_ascii=False).replace('</', '<\\/')
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#FFFFFF">
<title>Review \u00b7 PRmonster lab{tx}</title><link rel="icon" href="/a/favicon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/a/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet">
<style>{css}</style></head><body>{appnav.html('review', '/review')}<div class="wrap"><header class="nav" id="nav"></header><main id="app"></main><footer class="foot s m" id="foot"></footer></div>
<noscript>This lab concept needs JavaScript.</noscript>
<script>var D={data};{hj}</script><script>{CORE_JS}
document.getElementById('nav').innerHTML=LOGO+WHO;document.getElementById('foot').innerHTML=LABNOTE;</script><script>{js}</script></body></html>'''
out = {}
for c in '0123':
    if not (V / f'r{c}.js').exists(): continue
    h = page(c)
    vis = re.sub(r'<script>var D=.*?</script>', '', h, flags=re.S)
    assert '\u2014' not in h and '\u2013' not in h, f'dash in review-{c}'
    assert 'prefers-color-scheme' not in h and 'invert(' not in h, 'no dark/invert'
    nm = 'review' if c == '0' else f'review-{c}'; (R / f'{nm}.html').write_text(h); out[nm] = len(h)
print(out)
