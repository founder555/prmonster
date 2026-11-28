import asyncio, sys
from playwright.async_api import async_playwright
W='/workspace/projects/033d1fcd-e6ba-45ac-abf1-4c0051bdda61/work/ui'
LOGO=open(W+'/prmonster-logo-transparent-onlight-1200.png','rb').read()
import subprocess, re, base64
def _get(u): return subprocess.run(['curl','-s','-A','Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36',u],capture_output=True).stdout
CSS=_get('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600&display=swap').decode()
CSS=re.sub(r'url\((https://fonts.gstatic.com[^)]*)\)',lambda m:'url(data:font/woff2;base64,'+base64.b64encode(_get(m.group(1))).decode()+')',CSS)
KS=sys.argv[1:] or ['a','b','c']
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for k in KS:
      for nm,w,h,full in [('d',1440,900,False),('dfull',1440,900,True),('m',390,844,True)]:
        pg=await b.new_page(viewport={'width':w,'height':h},device_scale_factor=1 if nm!='m' else 2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(body=CSS,content_type='text/css'))
        await pg.route('https://prmonster.samueladu1970.workers.dev/**',lambda r:r.fulfill(body=LOGO,content_type='image/png'))
        await pg.goto(f'file://{W}/brief8/diag-{k}.html',wait_until='networkidle'); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(800)
        print('font',await pg.evaluate("document.fonts.check('16px \"Plus Jakarta Sans\"')"))
        await pg.screenshot(path=f'{W}/brief8/{k.upper()}-{nm}.png',full_page=full)
        print(k,nm,errs,await pg.evaluate('[document.documentElement.scrollWidth,document.documentElement.scrollHeight]'))
        await pg.close()
    await b.close()
asyncio.run(m())
