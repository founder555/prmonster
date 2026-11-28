import json, asyncio, urllib.request, os, sys
from urllib.parse import urlparse
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'shots',sys.argv[1] if len(sys.argv)>1 else 'now'); os.makedirs(OUT,exist_ok=True)
u=urlparse(os.environ['HTTPS_PROXY']); PX=dict(server=f'{u.scheme}://{u.hostname}:{u.port}', username=u.username, password=u.password)
from playwright.async_api import async_playwright
P='/workspace/projects/033d1fcd-e6ba-45ac-abf1-4c0051bdda61/work/prmonster/web/callback.html'
HTML=open(P).read()
LIVE='https://prmonster.samueladu1970.workers.dev'
SCAN={"scan":{"id":"x","input":"https://aloya.cy"},"brief":{"subject":"Aloya CY","readiness":"All 5 things journalists look for are already public. You\u2019re ready to be pitched.","headline":{"sentence":"Aloya joins the bus, the bike share, the shuttle and the walk into one plan, with one price and one map.","domain":"aloya.cy"}},
 "feed":[{"domain":"lumo.to","text":"lumo.to mentions you: Lists Aloya among the transport apps locals use."},{"domain":"tourism.com.de","text":"tourism.com.de mentions you: Cites aloya.cy for the \u20ac1.50 Route 425 airport fare."},
  {"domain":"aicyprusexpo.com","text":"Found an opening: Share your voice on stage. Checking whether it fits you."},{"domain":"mobility-as-a-service-conference.com","text":"Found an opening: Mobility-as-a-Service Europe 2027, call for speakers. Checking whether it fits you."}]}
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(proxy=PX)
    for name,w,h,mob in [('d',1440,900,False),('m',390,844,True),('s',320,700,True)]:
      ctx=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=1 if w>1000 else 2,is_mobile=mob,has_touch=mob)
      await ctx.add_init_script("localStorage.setItem('pm_claim', JSON.stringify({id:'x',t:'tok',v:3}))")
      pg=await ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e:errs.append(str(e)))
      async def rt(route):
        u=route.request.url
        if '/auth/callback' in u: return await route.fulfill(body=HTML,content_type='text/html')
        if '/api/v3/scans/' in u: return await route.fulfill(body=json.dumps(SCAN),content_type='application/json')
        if '/api/auth/session' in u or '/claim' in u: return await route.fulfill(body='{}',content_type='application/json')
        if '/api/me' in u: return await route.fulfill(body='{"email":"samuel@aloya.cy"}',content_type='application/json')
        if '/a/' in u:
          f='/workspace/projects/033d1fcd-e6ba-45ac-abf1-4c0051bdda61/work/ui/'+('prmonster-logo-transparent-onlight-1200.png' if 'logo' in u else 'favicon-32.png')
          return await route.fulfill(body=open(f,'rb').read(),content_type='image/png')
        return await route.continue_()
      await pg.route('http://pm.test/**',rt)
      await pg.route('https://www.google.com/**',lambda r: r.fulfill(status=404))
      await pg.route('https://fonts.**',lambda r: r.continue_())
      await pg.goto('http://pm.test/auth/callback#access_token=a&refresh_token=b&expires_in=3600')
      await pg.wait_for_timeout(450); await pg.screenshot(path=f'{OUT}/{name}-0.png')
      await pg.wait_for_timeout(3500); await pg.screenshot(path=f'{OUT}/{name}-1.png',full_page=True)
      sw=await pg.evaluate('document.documentElement.scrollWidth')
      geo=await pg.evaluate('''(()=>{const ol=document.getElementById('st');const r=ol.getBoundingClientRect();const lis=[...ol.children].map(l=>l.getBoundingClientRect());const tops=[...new Set(lis.map(x=>Math.round(x.top)))];const L=Math.min(...lis.map(x=>x.left)),R=Math.max(...lis.map(x=>x.right));const h=document.querySelector('.hd1').getBoundingClientRect();const t=document.getElementById('h');const tr=getComputedStyle(t).textAlign;const btn=document.getElementById('go').getBoundingClientRect();const doc=document.getElementById('doc').getBoundingClientRect();return {vw:innerWidth,step_rows:tops.length,steps_left_gap:Math.round(L),steps_right_gap:Math.round(innerWidth-R),h1_align:tr,h1_lines:Math.round(t.getBoundingClientRect().height/parseFloat(getComputedStyle(t).lineHeight)),cta:[Math.round(btn.left),Math.round(btn.width),Math.round(btn.height)],doc:[Math.round(doc.left),Math.round(doc.width)]}})()''')
      print(name,'errors',errs,'scrollWidth',sw,json.dumps(geo))
    await b.close()
asyncio.run(main())
