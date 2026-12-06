"""python3 shot.py [names...] -> shots/*.png at real size. Phone 390x844 @3x (first screen after the motion settles, and the whole
scroll), desktop 1280x800 and 1440x900 @2x (first screen and full page). Full-page shots open with #still (final state, no motion).
Reports horizontal overflow, clipped single-line text and children that spill out of their card.
python3 shot.py video -> shots/m2-phone-motion.mp4 (about 11 s of the phone month-2 view: count-ups, chart draw, scrub, rings, swipe)."""
import pathlib, sys, subprocess, shutil
from playwright.sync_api import sync_playwright
D = pathlib.Path(__file__).parent; OUT = D / 'shots'; OUT.mkdir(exist_ok=True)
SHOTS = [('m2-phone', 'today-month2.html', 390, 844, 3), ('d3-phone', 'today-day3.html', 390, 844, 3),
         ('m2-1280', 'today-month2-desktop.html', 1280, 800, 2), ('d3-1280', 'today-day3-desktop.html', 1280, 800, 2),
         ('m2-1440', 'today-month2-desktop-1440.html', 1440, 900, 2), ('d3-1440', 'today-day3-desktop-1440.html', 1440, 900, 2)]
CHECK = """()=>{const vis=e=>e.getClientRects().length>0;
const one=[...document.querySelectorAll('.mv,.pill,.ct,.tm,.cal b,.livechip,.labchip,.fl,.sh .meta,.outlet,.kick,.pn')].filter(e=>vis(e)&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent.trim().slice(0,40));
const spill=[];document.querySelectorAll('.card,.clip,.hero,.mt,.pass,.strip,.only,.evc,.stat').forEach(b=>{const r=b.getBoundingClientRect();
 b.querySelectorAll('span,p,b,h2,img,button,a').forEach(c=>{if(c.closest('.burst,.bounce,.chart'))return;const q=c.getBoundingClientRect();
 if(q.width&&(q.right>r.right+.5||q.left<r.left-.5))spill.push(c.className+':'+c.textContent.trim().slice(0,24))})});
return {over:document.documentElement.scrollWidth>innerWidth, one, spill:[...new Set(spill)].slice(0,12)}}"""

def shots(want):
    with sync_playwright() as p:
        b = p.chromium.launch()
        for n, f, w, h, s in SHOTS:
            if want and n not in want: continue
            ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=s, is_mobile=w < 600, has_touch=w < 600)
            pg = ctx.new_page(); pg.goto((D / f).as_uri(), wait_until='load'); pg.wait_for_timeout(3000)
            pg.screenshot(path=str(OUT / f'{n}.png'))
            pg.goto((D / f).as_uri() + '#still', wait_until='load'); pg.reload(wait_until='load'); pg.wait_for_timeout(500)
            r = pg.evaluate(CHECK)
            pg.add_style_tag(content='.tabs,.home-ind{display:none!important}.nav{position:absolute!important}')
            pg.screenshot(path=str(OUT / f'{n}-full.png'), full_page=True)
            print(n, 'OVERFLOW' if r['over'] else 'ok', 'clipped:', r['one'], 'spill:', r['spill'], flush=True); ctx.close()
        b.close()

def video():
    tmp = OUT / '_vid'; shutil.rmtree(tmp, ignore_errors=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        # the recorder pads a small viewport inside a bigger frame, so record a 780x1688 viewport with the page zoomed 2x (a 390 px phone at @2x)
        ctx = b.new_context(viewport={'width': 780, 'height': 1688}, device_scale_factor=1, record_video_dir=str(tmp), record_video_size={'width': 780, 'height': 1688})
        ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>{document.documentElement.style.zoom='2'})")
        pg = ctx.new_page(); pg.goto((D / 'today-month2.html').as_uri(), wait_until='load')
        pg.wait_for_timeout(1300)
        def glide(y, ms):
            pg.evaluate(f"""(()=>{{const y0=scrollY,y1={y},t0=performance.now();const f=t=>{{const p=Math.min(1,(t-t0)/{ms}),e=p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;scrollTo(0,y0+(y1-y0)*e);if(p<1)requestAnimationFrame(f)}};requestAnimationFrame(f)}})()""")
            pg.wait_for_timeout(ms + 120)
        top = lambda sel, off: pg.evaluate(f"document.querySelector('{sel}').getBoundingClientRect().top+scrollY-{off}")
        glide(top('.hero', 100), 900); pg.wait_for_timeout(1500)
        for k in range(0, 25):
            pg.evaluate(f"window.__scrub[0].show({k / 24})"); pg.wait_for_timeout(50)
        pg.wait_for_timeout(500); pg.evaluate("window.__scrub[0].hide()")
        glide(top('.bento', 110), 900); pg.wait_for_timeout(1600)
        glide(top('.wallet', 150), 1000); pg.wait_for_timeout(400)
        pg.evaluate("""(()=>{const p=document.querySelector('.pass');p.style.transition='transform .45s cubic-bezier(.2,.8,.2,1)';p.style.transform='translateX(-70px) rotate(-1.6deg)';
                     setTimeout(()=>{p.style.transition='transform .5s cubic-bezier(.34,1.4,.5,1)';p.style.transform=''},700)})()""")
        pg.wait_for_timeout(1400)
        glide(top('.ladder', 250), 1200); pg.wait_for_timeout(1200)
        ctx.close(); b.close()
    src = next(tmp.glob('*.webm'))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '0.3', '-i', str(src), '-t', '12', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow',
                    '-movflags', '+faststart', '-r', '30', str(OUT / 'm2-phone-motion.mp4')], check=True)
    shutil.rmtree(tmp, ignore_errors=True)
    print('video', OUT / 'm2-phone-motion.mp4')

if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['video']: video()
    else: shots(set(args))
