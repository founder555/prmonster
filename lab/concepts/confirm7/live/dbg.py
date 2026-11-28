import asyncio
from playwright.async_api import async_playwright
H=open('/workspace/projects/033d1fcd-e6ba-45ac-abf1-4c0051bdda61/work/prmonster/web/callback.html').read()
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page()
    await pg.set_content(H.split('<script>')[0]+'<script>document.getElementById("st").innerHTML=\'<li class="ok"><i>1</i><span>Scan</span></li><li class="on"><i>2</i><span>X</span></li>\'</script>')
    print(await pg.evaluate('''(()=>{const i=document.querySelector('.ok i');const s=getComputedStyle(i,'::before');const r=i.getBoundingClientRect();return [r.width,r.height,s.content,s.width,s.height,s.borderLeftColor,s.display, document.querySelector('.ok').className]})()'''))
    await b.close()
asyncio.run(m())
