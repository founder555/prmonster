# PRmonster app Phase 0 concepts (LAB ONLY, 2026-11-27): /app-a, /app-b, /app-c on prmonster-lab.
# Run data.py first (real Aloya data -> data/app0.json). This writes app-{a,b,c}.html and patches ONLY the
# /*APP0-START*/ ... /*APP0-END*/ block in ../alive/lab/worker.js (inserted before `export default` if missing).
import json, pathlib, re
R = pathlib.Path(__file__).parent
D = json.loads((R / 'data/app0.json').read_text())
CSS = (R / 'app.css').read_text()
JS = (R / 'app.js').read_text()
IC = {}
for f in (R / 'icons').glob('*.svg'):
    s = re.sub(r'<!--.*?-->', '', f.read_text(), flags=re.S)
    s = re.sub(r'\s*class="[^"]*"', '', s); s = re.sub(r'\s+', ' ', s).strip()
    IC[f.stem] = s
# dark mode removed (Sam 2026-11-28: never invert; dark mode built properly later)
NAMES = {'a': 'One card', 'b': 'Split view', 'c': 'Side by side'}

def page(c):
    data = json.dumps(D, ensure_ascii=False).replace('</', '<\\/')
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<title>PRmonster lab, app concept {c.upper()}: {NAMES[c]}</title><link rel="icon" href="/a/favicon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/a/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body><noscript>This lab concept needs JavaScript.</noscript>
<script>const C="{c}";const IC={json.dumps(IC)};const D={data};</script><script>{JS}</script></body></html>'''

pages = {}
for c in 'abc':
    h = page(c)
    assert '\u2014' not in h and '\u2013' not in h, f'dash in app-{c}'
    (R / f'app-{c}.html').write_text(h); pages[f'app-{c}'] = h
W = R.parent / 'alive/lab/worker.js'
s = W.read_text()
blk = '/*APP0-START*/Object.assign(PAGES,' + json.dumps(pages) + ');/*APP0-END*/\n'
if '/*APP0-START*/' in s:
    s = re.sub(r'/\*APP0-START\*/.*?/\*APP0-END\*/\n?', lambda m: blk, s, flags=re.S)
else:
    i = s.rindex('export default'); s = s[:i] + blk + s[i:]
W.write_text(s)
print('ok', {k: len(v) for k, v in pages.items()}, 'worker', len(s))
