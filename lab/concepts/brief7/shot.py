import asyncio, urllib.request
from playwright.async_api import async_playwright
LOGO=open('/workspace/projects/033d1fcd-e6ba-45ac-abf1-4c0051bdda61/work/ui/prmonster-logo-transparent-onlight-1200.png','rb').read()
cache={}
def get(u):
  if u not in cache:
    try: cache[u]=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=10).read()
    except Exception: cache[u]=None
  return cache[u]
async def fv(r):
  b=get(r.request.url)
  await (r.fulfill(body=b,content_type='image/png') if b else r.fulfill(status=404))
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for k in ['a','b','c']:
      for nm,w,h in [('d',1440,900),('m',390,844)]:
        pg=await b.new_page(viewport={'width':w,'height':h},device_scale_factor=1 if nm=='d' else 2)
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.route('https://www.google.com/**',fv)
        await pg.route('https://prmonster.samueladu1970.workers.dev/**',lambda r:r.fulfill(body=LOGO,content_type='image/png'))
        await pg.goto('file:///workspace/projects/033d1fcd-e6ba-45ac-abf1-4c0051bdda61/work/ui/brief7/brief-%s.html'%k)
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{k.upper()}-{nm}.png',full_page=True)
        print(k,nm,errs,await pg.evaluate('document.documentElement.scrollWidth'))
        await pg.close()
    await b.close()
asyncio.run(m())
