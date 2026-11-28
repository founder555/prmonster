"""Lab page /submission-plan: the 3 dry-run plans from work/ui/subdesk/run3/plans.json (real pages, read 2026-11-27).
Injects between /*SUBDESK-START*/ and /*SUBDESK-END*/ in work/ui/alive/lab/worker.js (re-reads the file right before writing;
other blocks untouched)."""
import json, base64, io, html, pathlib, re
from PIL import Image
ROOT = pathlib.Path(__file__).parent
D = json.load(open(ROOT / "run3/plans.json"))
esc = html.escape

def thumb(path):
    im = Image.open(path).convert("RGB"); w = 720; h = int(im.height * w / im.width); im = im.resize((w, h))
    im = im.crop((0, 0, w, min(h, 760))); b = io.BytesIO(); im.save(b, "JPEG", quality=62, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()

STOP_COPY = {
    "login": ("Sign in first", "This place asks you to sign in before it shows the form. We never sign in for you. Sign in once, and we read the real form and come back with a plan."),
    "account_creation": ("Account needed", "This form creates an account with a password. That stays yours to do."),
    "captcha": ("CAPTCHA", "The form has a CAPTCHA. You tick it; we never solve one."),
    "payment": ("Payment on the page", "We never pay or type a card. You pay, or we skip it."),
    "fee": ("Paid option on the page", None),
    "terms": ("Terms to accept", None),
    "conditions": ("They ask for something back", None),
    "multi_step": ("Form has more steps", "We read the next step when we reach it."),
    "no_form": ("No form here", "We could not find a submission form on this page."),
}
LABEL = {"website_url": "Website", "product_name": "Name", "category": "Category", "contact_email": "Email", "short_description": "Short description", "tagline": "Tagline", "long_description": "Description"}
SRC = {"website_url": "the link you scanned", "product_name": "your brief", "category": "your brief (closest option)", "contact_email": "your About page"}

def card(r, i):
    p = r["plan"]; host = re.sub(r"^https?://(www\.)?", "", p["form_url"]).split("/")[0]
    fills = [f for f in p["fields"] if f["state"] == "fill"]; drafts = [f for f in p["fields"] if f["state"] == "needs_draft"]
    asks = [f for f in p["fields"] if f["state"] == "ask"]; handoff = [s for s in p["stops"] if not s["approvable"]]; yes = [s for s in p["stops"] if s["approvable"]]
    if handoff: pill, tone = "Sign in needed" if any(x["code"] == "login" for x in handoff) else "Your step first", "warn"
    elif asks: pill, tone = "Needs your answer", "warn"
    elif drafts: pill, tone = "Waiting on your words", "mid"
    else: pill, tone = "Ready for your yes", "ok"
    out = [f'<article class="card"><header><span class="pill {tone}">{pill}</span><div><p class="cat">{esc((p["category"] or "").replace("_", " "))}</p><h2>{esc(p["place"])}</h2>'
           f'<a class="host" href="{esc(p["form_url"])}" rel="noopener nofollow" target="_blank">{esc(host)}</a></div></header>']
    shot = [x for x in r["proofs"] if x["kind"] == "dry_run_filled"] or [x for x in r["proofs"] if x["kind"] == "plan_screenshot"]
    if shot:
        cap = "Filled in our test browser. Submit was not pressed." if shot[0]["kind"] == "dry_run_filled" else "What the page shows today."
        out.append(f'<figure><img src="{thumb(shot[0]["storage_path"])}" alt="{esc(p["place"])} submit page" loading="lazy"><figcaption>{cap}</figcaption></figure>')
    if fills:
        out.append('<section><h3>We can fill</h3><ul class="kv">' + "".join(
            f'<li><span>{esc(LABEL.get(f["key"], f["label"].title()))}</span><b>{esc(f["value"] if f["key"] != "category" else next((o["text"] for o in f.get("options") or [] if o["value"] == f["value"]), f["value"]))}</b><em>from {esc(SRC.get(f["key"], "your brief"))}</em></li>' for f in fills) + "</ul></section>")
    if drafts:
        out.append('<section><h3>Waiting on your words</h3>' + "".join(
            f'<p>{esc(LABEL.get(f["key"], f["label"]))}{" (up to " + re.search(r"max (\\d+)", f["note"]).group(1) + " characters)" if f.get("note") and re.search(r"max (\\d+)", f["note"]) else ""}: drafted from your own words and sent to you before anything goes out.</p>' for f in drafts) + "</section>")
    if asks:
        out.append('<section><h3>We need from you</h3>' + "".join(f'<p>{esc(f["question"])}</p>' for f in asks) + "</section>")
    for title, group in (("Your step first", handoff), ("Stops for your yes", yes)):
        if not group: continue
        rows = []
        for s in group:
            t, body = STOP_COPY.get(s["code"], (s["code"], s["detail"]))
            if s["code"] == "fee": body = "There is a paid fast track ($19.99, one time). We take the free listing. Paying is only ever your call."
            if s["code"] == "conditions": body = "Free, if you add their badge to your site and upvote 3 other products. Say yes or we skip it."
            if s["code"] == "terms": body = esc(s["detail"])
            rows.append(f'<li><b>{esc(t)}</b><span>{esc(body)}</span></li>')
        out.append(f'<section><h3>{title}</h3><ul class="stops">' + "".join(rows) + "</ul></section>")
    skipped = [f for f in p["fields"] if f["state"] == "skip"]
    if skipped:
        out.append(f'<p class="foot">{len(skipped)} optional field{"s" if len(skipped) != 1 else ""} left empty: {esc(", ".join(f["label"].capitalize() for f in skipped))}.</p>')
    out.append("</article>")
    return "".join(out)

CSS = """
:root{--ink:#111;--body:#3a3a3a;--muted:#6b6b6b;--line:#ececec;--cream:#F5F3EF;--red:#E8201B;--b:18px;--s:14px;--gut:48px;--font:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
@media (max-width:760px){:root{--b:17px;--gut:20px}}
*{box-sizing:border-box}body{margin:0;background:#fff;color:var(--ink);font:400 var(--b)/1.55 var(--font);-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
.wrap{max-width:calc(1120px + var(--gut)*2);margin:0 auto;padding:0 var(--gut)}
.nav{height:76px;display:flex;align-items:center;justify-content:space-between}.nav img{height:26px;width:auto;display:block}.nav .who{font-size:var(--s);color:var(--muted)}
.hd{max-width:720px;margin:40px 0 0}.lt{font-size:clamp(30px,3.4vw,44px);line-height:1.1;letter-spacing:-.03em;font-weight:300;margin:0;text-wrap:balance}.lt b{font-weight:600}
.sub{margin:14px 0 0;color:var(--body);max-width:620px}
.note{display:inline-flex;gap:8px;align-items:center;margin:18px 0 0;padding:6px 14px;border:1px solid var(--line);border-radius:999px;font-size:var(--s);color:var(--body);background:var(--cream)}
.note i{width:8px;height:8px;border-radius:50%;background:var(--red)}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;margin:32px 0 0;align-items:start}
@media (max-width:1100px){.grid{grid-template-columns:1fr;max-width:640px}}
.card{border:1px solid var(--line);border-radius:16px;background:#fff;overflow:hidden}
.card header{display:flex;flex-direction:column;align-items:flex-start;gap:12px;padding:20px 22px 16px}
.cat{margin:0;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.card h2{margin:2px 0 0;font-size:22px;font-weight:600;letter-spacing:-.01em;line-height:1.25}
.host{font-size:var(--s);color:var(--muted);text-decoration:none}.host:hover{text-decoration:underline}
.pill{flex:none;font-size:13px;font-weight:600;padding:5px 12px;border-radius:999px;border:1px solid var(--line);white-space:nowrap}
.pill.warn{background:#fff4f3;border-color:#f6cfcc;color:#b3140f}.pill.mid{background:var(--cream);color:var(--ink)}.pill.ok{background:#eef8f0;border-color:#cfe9d5;color:#1d6b33}
figure{margin:0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);background:var(--cream)}
figure img{display:block;width:100%;height:220px;object-fit:cover;object-position:top}
figcaption{font-size:13px;color:var(--muted);padding:8px 22px;background:#fff}
section{padding:16px 22px;border-bottom:1px solid var(--line)}section:last-of-type{border-bottom:0}
h3{margin:0 0 8px;font-size:var(--s);font-weight:600;letter-spacing:.01em}
section p{margin:0;font-size:var(--s);color:var(--body)}
.kv{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.kv li{display:grid;grid-template-columns:110px 1fr;column-gap:12px;font-size:var(--s)}
.kv span{color:var(--muted)}.kv b{font-weight:600;min-width:0}.kv em{grid-column:2;font-style:normal;font-size:12px;color:var(--muted)}
.stops{list-style:none;margin:0;padding:0;display:grid;gap:12px}.stops li{display:grid;gap:2px;font-size:var(--s)}.stops b{font-weight:600}.stops span{color:var(--body)}
.foot{margin:0;padding:12px 22px 18px;font-size:13px;color:var(--muted);border-top:1px solid var(--line)}
.cta{margin:40px 0 0;display:flex;flex-wrap:wrap;gap:16px;align-items:center}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 28px;border-radius:999px;background:var(--red);color:#fff;font:600 var(--b) var(--font);border:0;cursor:pointer}
.btn:hover{background:#c91913}.cta p{margin:0;font-size:var(--s);color:var(--muted);max-width:460px}
@media (max-width:760px){.note{border-radius:14px}.btn{width:100%}.kv li{grid-template-columns:96px 1fr}}
main{padding:8px 0 96px}
"""

cards = "".join(card(r, i) for i, r in enumerate(D["results"]))
page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow">
<title>Submission plans · PRmonster</title><link rel="icon" href="/a/favicon-32.png" sizes="32x32">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet"><style>{CSS}</style></head>
<body><div class="wrap"><nav class="nav"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"><span class="who">Aloya CY</span></nav><main>
<div class="hd"><h1 class="lt">Three places, <b>planned</b>. Nothing sent.</h1>
<p class="sub">We opened each submit page, read the form, and matched it to what we know about Aloya CY. Here is what we can fill, what we still need, and where we stop for your yes.</p>
<span class="note"><i></i>Dry run on {esc(D["ran_at"][:10])}. Submit was never pressed.</span></div>
<div class="grid">{cards}</div>
<div class="cta"><button class="btn" id="go" type="button">Approve PWA Directory</button><p id="ctan">We send you the short description first. The listing goes out only after you approve both.</p></div>
</main></div><script>document.getElementById('go').onclick=function(){{document.getElementById('ctan').textContent='Lab only: this would call POST /api/submissions/:id/approve.'}}</script></body></html>"""
assert "\u2014" not in page and "\u2013" not in page, "no dashes"
(ROOT / "submission-plan.html").write_text(page)
W = ROOT / "../alive/lab/worker.js"; w = W.read_text()  # re-read right before writing: other builders edit this file
START, END = "/*SUBDESK-START*/", "/*SUBDESK-END*/"
if START in w: w = w[:w.index(START)] + w[w.index(END) + len(END) + 1:]
inject = START + "Object.assign(PAGES," + json.dumps({"submission-plan": page}) + ");" + END + "\n"
i = w.index("export default{"); w = w[:i] + inject + w[i:]
W.write_text(w)
print(len(page))
