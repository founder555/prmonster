# PRmonster agent computer: read one public page with a real browser (JS-rendered), return text + links + forms as JSON.
# Usage: python3 browse.py <url> [max_chars]
import json, sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]; maxc = int(sys.argv[2]) if len(sys.argv) > 2 else 12000
out = {"url": url, "ok": False}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        pg = b.new_page(user_agent="Mozilla/5.0 (compatible; PRmonsterResearch/1.0; +https://prmonster.samueladu1970.workers.dev)")
        r = pg.goto(url, wait_until="domcontentloaded", timeout=25000)
        try: pg.wait_for_load_state("networkidle", timeout=6000)
        except Exception: pass
        out["status"] = r.status if r else None
        out["final_url"] = pg.url
        out["title"] = pg.title()
        out["text"] = pg.inner_text("body")[:maxc]
        out["links"] = pg.eval_on_selector_all("a[href]", "els => els.slice(0,150).map(e => ({t:(e.innerText||'').trim().slice(0,80), h:e.href}))")
        out["forms"] = pg.eval_on_selector_all("form", "fs => fs.slice(0,5).map(f => ({action:f.action, fields:[...f.querySelectorAll('input,textarea,select')].slice(0,20).map(i=>({name:i.name,type:i.type,label:(i.labels&&i.labels[0]?i.labels[0].innerText:i.placeholder||'').slice(0,60),required:i.required}))}))")
        out["ok"] = True
        b.close()
except Exception as e:
    out["error"] = str(e)[:300]
print(json.dumps(out))
