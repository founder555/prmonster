# Ready email dedupe (2026-11-27): screenshots of the sealed brief when an email is already on file, on the PREVIEW version
# (not live). The scan API is mocked in the browser so no real scan, email or DB row is touched.
import json, asyncio, os, copy
from urllib.parse import urlparse
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "shots"); os.makedirs(OUT, exist_ok=True)
u = urlparse(os.environ["HTTPS_PROXY"]); PX = dict(server=f"{u.scheme}://{u.hostname}:{u.port}", username=u.username, password=u.password)
BASE = os.environ.get("PREVIEW", "https://ready-email-dedupe-prmonster.samueladu1970.workers.dev")
SID = "0d1e2f30-4a5b-4c6d-8e9f-a0b1c2d3e4f5"
now = "2026-11-27T02:40:00.000Z"
FEED = [
  {"id": "e1", "domain": "aloya.cy", "url": "https://aloya.cy", "text": "aloya.cy in your words: \u201cOne app for every bus, bike and scooter in Cyprus.\u201d", "at": "2026-11-27T02:30:20.000Z"},
  {"id": "e2", "domain": "lumo.to", "url": "https://lumo.to", "text": "lumo.to mentions you: Lists Aloya among the transport apps locals use.", "at": "2026-11-27T02:31:00.000Z"},
  {"id": "e3", "domain": "tourism.com.de", "url": "https://tourism.com.de", "text": "tourism.com.de mentions you: Cites aloya.cy for the airport bus fare.", "at": "2026-11-27T02:31:40.000Z"},
  {"id": "e4", "domain": "aicyprusexpo.com", "url": "https://aicyprusexpo.com", "text": "Found an opening: Share your voice on stage. Checking whether it fits you.", "at": "2026-11-27T02:32:30.000Z"},
]
def scan(stage, notify):
  done = stage == "done"
  return {"scan": {"id": SID, "state": "succeeded" if done else "running", "input": "https://aloya.cy", "created_at": "2026-11-27T02:30:00.000Z", "started_at": "2026-11-27T02:30:00.000Z", "completed_at": now if done else None, "reason": None},
    "stage": stage, "candidates": [], "stop": None, "hero_upload": False, "teaser": {"name": "Cyprus Mail Tech", "url": "https://cyprus-mail.com", "domain": "cyprus-mail.com"} if done else {"len": 18},
    "viewer": {"signed_in": False, "claimed": False}, "files": [], "feed": FEED, "found": 12,
    "brief": {"firm": True, "locked": True, "subject": "Aloya CY", "readiness": "All 5 things journalists look for are already public."} if done else None,
    "eta": {"n": 20, "p25": 4, "p75": 9, "p90": 14}, "now": now, "notify": notify}
STATE = {"d": None, "again": []}
async def run(pg, w):
  async def rt(route):
    r = route.request; url = r.url
    if url.endswith("/notify/again"): STATE["again"].append(r.headers.get("x-scan-token")); return await route.fulfill(body='{"ok":true}', content_type="application/json")
    if f"/api/v3/scans/{SID}" in url and r.method == "GET": return await route.fulfill(body=json.dumps(STATE["d"]), content_type="application/json")
    if "/api/me" in url: return await route.fulfill(status=401, body="{}", content_type="application/json")
    if "/api/" in url and r.method == "POST": return await route.fulfill(status=500, body='{"error":"blocked_in_shots"}', content_type="application/json")
    return await route.continue_()
  await pg.route(BASE + "/**", rt)
  await pg.route("https://www.google.com/**", lambda r: r.fulfill(status=404))
async def shot(pg, name, full=False):
  await pg.screenshot(path=f"{OUT}/{name}.png", full_page=full)
async def info(pg):
  return await pg.evaluate('''(()=>({sw:document.documentElement.scrollWidth, vw:innerWidth, emailFields:[...document.querySelectorAll('#gate input[type=email], #pin input[type=email]')].filter(e=>e.offsetParent).length,
    gate:(document.getElementById('gate')||{}).innerText||null, pin:(document.getElementById('pin')||{}).innerText||null}))()''')
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(proxy=PX)
    for tag, wd, ht, mob in [("d", 1440, 900, False), ("m", 390, 844, True)]:
      ctx = await b.new_context(viewport={"width": wd, "height": ht}, device_scale_factor=1 if wd > 1000 else 2, is_mobile=mob, has_touch=mob, reduced_motion="reduce")
      pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
      await run(pg, wd)
      # Path 1: stays on the page. Running with the email on file, then the scan finishes (ready email not out yet).
      STATE["d"] = scan("researching", {"email": "s***@aloya.cy", "sent": False})
      await pg.goto(f"{BASE}/scan/{SID}#t=tok123"); await pg.wait_for_timeout(2500)
      await shot(pg, f"stay-running-{tag}"); r0 = await info(pg)
      STATE["d"] = scan("done", {"email": "s***@aloya.cy", "sent": False})
      await pg.wait_for_timeout(5000)
      await pg.evaluate("document.getElementById('gate') && document.getElementById('gate').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(300)
      await shot(pg, f"stay-done-{tag}"); r1 = await info(pg)
      # Path 2: reloads / returns later after the ready email went out.
      STATE["d"] = scan("done", {"email": "s***@aloya.cy", "sent": True})
      await pg.goto(f"{BASE}/scan/{SID}"); await pg.wait_for_timeout(6500)
      await shot(pg, f"return-top-{tag}")
      await pg.evaluate("document.getElementById('gate') && document.getElementById('gate').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(300)
      await shot(pg, f"return-done-{tag}"); r2 = await info(pg)
      await pg.click("#nt-again", timeout=8000); await pg.wait_for_timeout(600)
      await shot(pg, f"return-again-{tag}"); r3 = await info(pg)
      await pg.click("#si-re"); await pg.wait_for_timeout(600)
      await shot(pg, f"return-other-{tag}"); r4 = await info(pg)
      # Control: no email on file keeps today's form.
      STATE["d"] = scan("done", None)
      await pg.goto(f"{BASE}/scan/{SID}"); await pg.wait_for_timeout(3500); r5 = await info(pg)
      print(tag, json.dumps({"errors": errs, "again_calls_with_token": STATE["again"], "running": r0, "stay_done": r1, "return": r2, "after_again": r3, "other": r4, "no_notify": r5}, indent=1))
      STATE["again"] = []
      await ctx.close()
    await b.close()
if __name__ == "__main__": asyncio.run(main())
