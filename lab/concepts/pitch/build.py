# Pitch Desk review page (LAB ONLY, 2026-11-27; v5 2026-11-28: angle plan, no-repeat drafts, gap questions). Builds /pitch-review from ten real Pitch Desk drafts, all five place types
# for two subjects (work/prm-pitch-data/v4/*.json: Aloya brief c5aa0156 / scan b3e674b2 and Tally brief c8b6ec54 / scan
# a0ce2afb; real StaRouter: writer, Copy Desk, claim check) and patches it into ../alive/lab/worker.js (prmonster-lab)
# between PITCH markers only. No API calls from the page.
import html, json, pathlib, re, sys
from urllib.parse import urlparse
ROOT = pathlib.Path(__file__).parent
DATA = ROOT.parent.parent / "prm-pitch-data"
# 2026-11-27 v4: ten drafts (plan.json order within each subject: email, listing, showcase, guest request, application).
# "Before" on each card = the writer's draft before the Copy Desk and the claim check (result.writer).
# 2026-11-28 v5: the same places with the angle planner; each card shows the planned angle and the questions its gaps ask.
PLAN = json.loads((DATA / "v5" / "plan.json").read_text())
SUBJECTS = [("aloya", "Aloya CY", "Rider app for Cyprus, Nicosia"), ("tally", "Tally", "Form builder, Ghent")]
ORDER = ["journalist", "directory", "showcase", "podcast", "program"]
DRAFTS = {k: [json.loads((DATA / "v5" / f"{k}-{t}.json").read_text()) for t in ORDER] for k, _, _ in SUBJECTS}
TYPE = {"directory_listing": "Directory listing", "saas_showcase": "Showcase post", "journalist_email": "Email to a reporter", "podcast_guest": "Guest request", "program_application": "Application answers"}
E = html.escape

def dom(u):
    try: return urlparse(u).hostname.replace("www.", "")
    except Exception: return ""

def card(d, n):
    r = d["result"]["rendered"]; place = dict(d["place"]); place["name"] = re.sub(r"\s[-\u2013\u2014]\s", ", ", place["name"])
    srcs = []  # numbered per card, in order of first use
    def num(ref):
        if ref not in srcs: srcs.append(ref)
        return srcs.index(ref) + 1
    pack = {s["ref"]: {**s, "kind": "voice_line" if s["ref"].startswith("V") else "evidence", "quote": s.get("quote") or s["text"]} for s in d["pack"]}
    parts_html = []
    for p in r["parts"]:
        if p["key"] == "subject_line": continue
        segs = []
        for s in p["segments"]:
            t = s["text"]
            if t == "\n\n": segs.append("</p><p>"); continue
            if s["kind"] == "claim":
                sup = "".join(f'<sup><a href="#s{n}-{num(x)}">{num(x)}</a></sup>' for x in s["sources"])
                segs.append(f'<span class="cl">{E(t)}</span>{sup}')
            elif s["kind"] == "placeholder":
                segs.append(f'<mark class="gap">{E(t.strip("[]"))}</mark>')
            else:
                segs.append(E(t))
        body = " ".join(segs).replace(" </p><p> ", "</p><p>")
        parts_html.append(f'<div class="part"><div class="lab">{E(p["label"])}</div><p>{body}</p></div>')
    subj = r.get("subject_line")
    gaps = len(r["placeholders"])
    src_html = "".join(
        f'<li id="s{n}-{i+1}"><span class="n">{i+1}</span><div><div class="sl">{"Your words" if pack[ref]["kind"]=="voice_line" else E(re.sub(r"\s[-\u2013\u2014]\s", ", ", pack[ref]["label"]))}'
        f'{f" · <a href=\"{E(pack[ref]["url"])}\" target=\"_blank\" rel=\"noopener\">{E(dom(pack[ref]["url"]))}</a>" if pack[ref]["url"] else ""}</div>'
        f'<q>{E(re.sub(r"\s*[\u2013\u2014]\s*", ", ", re.sub(r"\s+", " ", pack[ref]["quote"]))[:260])}</q></div></li>' for i, ref in enumerate(srcs))
    claims = len(r["claims"])
    b = d["result"].get("writer") or r
    before_html = (f'<div class="subj old"><span class="lab">Subject</span> {E(b["subject_line"])}</div>' if b.get("subject_line") else "") + "".join(
        f'<div class="part"><div class="lab">{E(p["label"])}</div><p>{E(p["text"]).replace(chr(10)+chr(10), "</p><p>")}</p></div>' for p in b["parts"] if p["key"] != "subject_line")
    flags = d["result"]["guard"].get("claim_check", {}).get("flagged", [])
    flag_html = "".join(f'<li><span class="was">{E(f["text"])}</span><span class="why">{E(f["problem"])}</span>' + (f'<span class="now">Now: {E(f["fix"])}</span>' if f.get("fix") and f["action"] == "rewritten" else '<span class="now">Removed</span>') + '</li>' for f in flags)
    check_html = f'<details class="chk"><summary>Fact check <span class="muted">{len(flags)} line{"s" if len(flags) != 1 else ""} reworded to match the sources</span></summary><ul>{flag_html}</ul></details>' if flags else '<p class="muted chk0">Fact check: every line matches its sources.</p>'

    plan = d["result"].get("plan") or {}
    angle_html = f'<p class="angle"><span class="lab">Angle for these readers</span> {E(plan["angle"])}</p>' if plan.get("angle") else ""
    qs = d["result"]["guard"].get("questions", [])
    q_items = "".join("<li>" + E(q["question"]) + "</li>" for q in qs)
    qs_html = f'<div class="qs"><div class="lab">We will ask you</div><ul>{q_items}</ul></div>' if qs else ""
    return f'''<article class="card" data-gaps="{gaps}">
<header class="ch"><span class="fav" aria-hidden="true"><img alt="" src="https://www.google.com/s2/favicons?sz=64&domain={E(dom(place["url"]))}"></span>
<div class="pl"><h2>{E(place["name"])}</h2><a class="url" href="{E(place["url"])}" target="_blank" rel="noopener">{E(dom(place["url"]))}</a></div>
<div class="pills"><span class="pill">{TYPE[place["type"]]}</span><span class="pill st">Waiting for your OK</span></div></header>
{angle_html}
{f'<div class="subj"><span class="lab">Subject</span> {E(subj)}</div>' if subj else ""}
<div class="text">{"".join(parts_html)}</div>
{qs_html}
{check_html}
<details class="before"><summary>Before: the writer's draft, before the copy chief</summary><div class="text">{before_html}</div></details>
<details class="src"><summary>Every line, with its source <span class="muted">{claims} lines, {len(srcs)} sources</span></summary><ol>{src_html}</ol></details>
<footer class="cf"><div class="note">{f"{gaps} gap{'s' if gaps != 1 else ''} marked for you to fill. " if gaps else ""}Nothing is sent when you approve. We send only after you say so.</div>
<button class="btn" type="button">Approve</button></footer></article>'''

_n = [0]
def nxt():
    _n[0] += 1; return _n[0]
cards = "".join(
    f'<section class="subject"><div class="sh"><h2 class="sn">{E(name)}</h2><span class="muted">{E(line)} · {len(DRAFTS[k])} drafts</span></div>'
    + "".join(card(d, nxt()) for d in DRAFTS[k]) + "</section>" for k, name, line in SUBJECTS)
PAGE = f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow">
<title>Your drafts · PRmonster</title><link rel="icon" href="/a/favicon-32.png" sizes="32x32">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet">
<style>
:root{{--ink:#111;--body:#3a3a3a;--muted:#6b6b6b;--line:#ececec;--cream:#F5F3EF;--red:#E8201B;--red-ink:#c91913;--b:18px;--s:14px;--gut:48px;--font:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif}}
@media (max-width:760px){{:root{{--b:17px;--gut:20px}}}}
*{{box-sizing:border-box}}
body{{margin:0;background:#fff;color:var(--ink);font:400 var(--b)/1.55 var(--font);-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}}
a{{color:inherit}}
.wrap{{max-width:calc(880px + var(--gut)*2);margin:0 auto;padding:0 var(--gut)}}
.nav{{height:76px;display:flex;align-items:center;justify-content:space-between;gap:16px}}
.nav img{{height:26px;width:auto;display:block}}
.nav .who{{font-size:var(--s);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}}
@media (max-width:520px){{.nav .who{{display:none}}}}
h1{{font-weight:300;font-size:clamp(32px,4.4vw,48px);line-height:1.12;letter-spacing:-.02em;margin:40px 0 12px}}
.lede{{color:var(--body);max-width:640px;margin:0 0 40px}}
.card{{border:1px solid var(--line);border-radius:28px;padding:32px;margin:0 0 28px;background:#fff}}
@media (max-width:760px){{.card{{padding:22px 20px;border-radius:24px}}}}
.ch{{display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap}}
.fav{{width:40px;height:40px;border-radius:12px;border:1px solid var(--line);display:grid;place-items:center;flex:none}}
.fav img{{width:20px;height:20px}}
.pl{{flex:1 1 260px;min-width:0}}
.pl h2{{font-size:20px;font-weight:600;line-height:1.3;margin:0}}
.url{{font-size:var(--s);color:var(--muted);text-decoration:none}}
.pills{{display:flex;gap:8px;flex-wrap:wrap}}
.pill{{display:inline-flex;align-items:center;height:30px;padding:0 14px;border-radius:999px;border:1px solid var(--line);font-size:13px;color:var(--body);white-space:nowrap}}
.pill.st{{background:var(--cream);border-color:var(--cream);color:var(--ink)}}
.card.ok .pill.st{{background:#fff;border-color:var(--red);color:var(--red-ink)}}
.subj{{margin:24px 0 0;padding:14px 18px;border-radius:16px;background:var(--cream);font-weight:600}}
.subj .lab{{display:block;font-weight:400}}
.angle{{margin:18px 0 14px;font-size:14px;line-height:1.45}}.angle .lab{{display:block}}
.qs{{margin:14px 0 0;padding:12px 16px;border-radius:14px;background:var(--cream)}}.qs ul{{margin:4px 0 0;padding-left:18px}}.qs li{{font-size:14px;line-height:1.45;margin:2px 0}}
.lab{{font-size:13px;color:var(--muted);letter-spacing:.01em}}
.text{{margin-top:20px}}
.part{{padding:16px 0;border-top:1px solid var(--line)}}
.part:first-child{{border-top:0;padding-top:4px}}
.part p{{margin:6px 0 0;color:var(--ink)}}
.part p+p{{margin-top:12px}}
.cl{{text-decoration:underline;text-decoration-color:#e3dfd8;text-decoration-thickness:1.5px;text-underline-offset:5px}}
sup{{font-size:11px;line-height:0;margin-left:2px}}
sup a{{color:var(--red-ink);text-decoration:none;font-weight:600;padding:0 1px}}
sup+sup::before{{content:"";}}
.gap{{background:#fff4e5;color:#7a4a00;border-radius:999px;padding:1px 10px;font-size:.92em;box-decoration-break:clone;-webkit-box-decoration-break:clone}}
.src{{margin-top:12px;border-top:1px solid var(--line);padding-top:16px}}
.src summary{{cursor:pointer;font-weight:600;font-size:15px;list-style:none;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}}
.src summary::-webkit-details-marker{{display:none}}
.muted{{color:var(--muted);font-weight:400;font-size:var(--s)}}
.src ol{{list-style:none;margin:14px 0 0;padding:0;display:grid;gap:12px}}
.src li{{display:flex;gap:12px;font-size:15px;line-height:1.5}}
.src li:target{{background:var(--cream);border-radius:14px;margin:-6px -8px;padding:6px 8px}}
.src .n{{flex:none;width:24px;height:24px;border-radius:999px;border:1px solid var(--line);display:grid;place-items:center;font-size:12px;font-weight:600;color:var(--red-ink);margin-top:1px}}
.src .sl{{color:var(--muted);font-size:13px}}
.src q{{color:var(--body);quotes:"\\201C" "\\201D"}}
.cf{{display:flex;align-items:center;justify-content:space-between;gap:16px 24px;flex-wrap:wrap;margin-top:24px;padding-top:20px;border-top:1px solid var(--line)}}
.note{{font-size:var(--s);color:var(--muted);flex:1 1 280px}}
.btn{{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 32px;border-radius:999px;background:var(--red);color:#fff;font:600 var(--b) var(--font);border:0;cursor:pointer;transition:background-color .2s ease}}
.btn:hover{{background:var(--red-ink)}}
.btn:focus-visible{{outline:2px solid var(--ink);outline-offset:3px}}
.card.ok .btn{{background:#e7e4df;color:#595959;cursor:default}}
@media (max-width:760px){{.btn{{width:100%}}}}
.before,.chk{{margin-top:12px;border-top:1px solid var(--line);padding-top:16px}}
.before summary,.chk summary{{cursor:pointer;font-weight:600;font-size:15px;list-style:none;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}}
.before summary::-webkit-details-marker,.chk summary::-webkit-details-marker{{display:none}}
.before .text{{color:var(--muted)}} .before .part p{{color:var(--muted)}} .subj.old{{background:#fafafa;color:var(--muted);font-weight:400}}
.chk ul{{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:12px}}
.chk li{{display:grid;gap:2px;font-size:15px;line-height:1.5}}
.chk .was{{color:var(--muted);text-decoration:line-through;text-decoration-color:#d8d4cd}} .chk .why{{font-size:13px;color:#7a4a00}} .chk .now{{color:var(--ink)}}
.chk0{{margin:12px 0 0;border-top:1px solid var(--line);padding-top:16px}}
.foot{{font-size:13px;color:var(--muted);margin:8px 0 64px}}
.subject{{margin:0 0 24px}}
.sh{{display:flex;align-items:baseline;gap:6px 14px;flex-wrap:wrap;margin:8px 0 18px}}
.sn{{font-size:28px;font-weight:600;letter-spacing:-.01em;margin:0}}
</style></head><body>
<div class="wrap"><header class="nav"><a href="/" aria-label="PRmonster home"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a><span class="who">founder@stauniverse.tech</span></header>
<main><h1>Ten drafts are ready for your OK</h1>
<p class="lede">Each one is written the way that place's own readers expect, from the customer's own words and the pages we read about them. Five kinds of place, two customers. A copy chief edited every line, and a fact check matched each one to its source. Nothing is sent until you approve it.</p>
{cards}
<p class="foot">Lab preview with real drafts from two briefs (angle plan, writer, Copy Desk, fact check, repeat check; Nov. 28, 2026). Open "Before" on each card to see the writer's draft. Approving here records nothing.</p></main></div>
<script>
document.querySelectorAll(".card").forEach(function(c){{var b=c.querySelector(".btn"),n=c.querySelector(".note"),g=+c.dataset.gaps,ask=false;
b.addEventListener("click",function(){{if(c.classList.contains("ok"))return;
 if(g&&!ask){{ask=true;n.textContent="This draft still has "+g+" gap"+(g>1?"s":"")+" marked for you. Approve it as it is? You can fill them before we send.";b.textContent="Approve";b.focus();return}}
 c.classList.add("ok");c.querySelector(".pill.st").textContent="Approved";b.textContent="Approved";b.setAttribute("aria-disabled","true");
 n.textContent="Approved. Nothing was sent. We send only after you say so.";console.log("lab: would POST /api/pitches/:id/approve")}})}});
</script></body></html>'''

for bad in ["\u2014", "\u2013"]:
    assert bad not in PAGE, "no em or en dashes on the page"
(ROOT / "pitch-review.html").write_text(PAGE)
W = ROOT.parent / "alive" / "lab" / "worker.js"
s = W.read_text()
block = "/*PITCH-START*/Object.assign(PAGES," + json.dumps({"pitch-review": PAGE}) + ");/*PITCH-END*/\n"
if "/*PITCH-START*/" in s:
    s = re.sub(r"/\*PITCH-START\*/.*?/\*PITCH-END\*/\n", lambda m: block, s, flags=re.S)
else:
    k = s.rfind("export default{"); s = s[:k] + block + s[k:]
W.write_text(s)
print("ok", len(PAGE))
