# /app-brief (LAB ONLY, 2026-11-28): the ORIGINAL live brief page (brief-original.html, byte-identical to
# https://prmonster.stauniverse.tech/brief/:id on 2026-11-28, = src/pages/v3.gen.ts v3BriefPage on main) with the smallest
# possible patches: paid view (nothing blurred, paid copy where the free copy said "subscribe"), a "What changed" line under
# the step bar, and a lab shim (brief-live.js) that answers the page's own API calls from the real Aloya brief data.
import json, pathlib, base64
from mdclean import plain
import appnav
R = pathlib.Path(__file__).parent
H = (R / 'brief-original.html').read_text()
B = json.loads((R / 'data/brief-paid.json').read_text())
HIST = [{'v': 1, 'when': '25 Nov, 15:00'}, {'v': 2, 'when': '25 Nov, 16:21'}, {'v': 3, 'when': '25 Nov, 16:34'}, {'v': 4, 'when': '25 Nov, 16:38'},
        {'v': 5, 'when': '25 Nov, 17:18'}, {'v': 6, 'when': '26 Nov, 23:21'}]  # briefs.created_at for scan <scan-id>, in EET
SHIM = (R / 'brief-live.js').read_text().replace('"1 directories"', '"1 directory"')
# lab: evidence passages come from pages read as markdown; show them as plain text
def _clean(o):
    if isinstance(o, dict): return {k: (plain(v) if k in ('passage', 'quote') else _clean(v)) for k, v in o.items()}
    if isinstance(o, list): return [_clean(v) for v in o]
    return o
B = _clean(B)
# lab: the stored hero (heroes/<scan-id>/site-1795640337230.jpg) shows aloya.cy's cookie banner. Use a fresh 1440x900 capture of
# https://aloya.cy taken 2026-11-28 after pressing the site's own Reject button (assets/aloya-hero-nocookie.webp), inlined.
B['hero'] = dict(B['hero'], src='data:image/webp;base64,' + base64.b64encode((R / 'assets/aloya-hero-nocookie.webp').read_bytes()).decode())

def rep(h, a, b, n=1):
    assert h.count(a) == n, (a[:80], h.count(a)); return h.replace(a, b)

CSS = """
/* lab app1: live brief additions (What changed, Simulated tag, update highlight, paid: no blur) */
.wc{margin-top:32px;border-radius:16px;background:var(--cream);padding:20px 24px}
.wc-t{display:flex;gap:16px;align-items:flex-start}.wc-t .msc{margin-top:2px}.wc-b{min-width:0}
.wc-m{margin-top:4px;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}
.sim{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:999px;border:1px solid #cfcac3;background:#fff;color:var(--body);font-size:13px;line-height:1;white-space:nowrap}
.wc-m button{color:var(--ink)}.vh{list-style:none;padding:16px 0 0;margin-top:16px;border-top:1px solid #e6e1d9;display:grid;gap:12px}.vh li{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}.vh .hl{flex-basis:100%}
.chg{animation:chg 2.4s var(--e)}@keyframes chg{0%{background-color:#efe9df}100%{background-color:rgba(245,243,239,0)}}
.fmv.chg,.fd.chg{animation:chgb 2.4s var(--e)}@keyframes chgb{0%{outline:1.5px solid var(--ink);outline-offset:4px}100%{outline:1.5px solid transparent;outline-offset:4px}}
.c-h1.chg,.c-sum.chg{border-radius:8px}
.upd .rise{animation:none}.upd .dims .br i{animation:none;transition:width .9s var(--e),background-color .4s}
#cst .blur{filter:none}
.lab{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}.lab button[disabled]{color:var(--muted);text-decoration:none;cursor:default}
@media (max-width:700px){.wc{margin-top:24px;padding:16px}.wc-t{gap:12px}}
/* lab app1: app header (same as /review..3), no onboarding step bar; What changed sits where the bar was */
.nav .apw{display:flex;align-items:center;gap:8px;font-size:var(--s);color:var(--muted)}.nav .apw b{color:var(--ink);font-weight:600}
.nav .apw img.fv{width:20px;height:20px;display:block;border-radius:4px;flex:none}
main>#chg.wc:first-child{margin-top:8px}
.c-who .who .m{margin-left:0}
@media (min-width:1001px){.kinds{grid-template-columns:repeat(4,minmax(0,1fr))}}
"""
h = H
h = rep(h, '<title>Your brief \u00b7 PRmonster</title>', '<title>Your brief \u00b7 PRmonster lab</title>')
h = rep(h, '</style>', CSS + appnav.CSS + '</style>')
h = rep(h, '<body>\n<div class="wrap">', '<body>\n' + appnav.html('brief', '/review') + '\n<div class="wrap">')
# app: the subject is already in the header, so the cover line keeps only "Filed by ..."
h = rep(h, """var WHO = '<p class="who s">' + (SF ? '<img src="' + SF + '" width="20" height="20" alt="" class="fv">' : "") + '<span class="w" data-fit>' + nb(B.subject) + '</span><span class="m">' +""",
        """var WHO = '<p class="who s"><span class="m">' +""")
# app: first move says where its draft is instead of repeating the time ("under half an hour. About 20 minutes.")
h = rep(h, """(FM.minutes ? ' <span class="m">About ' + FM.minutes + " minutes.</span>" : "")""",
        """' <a class="lnk" href="/review">Drafted, waiting for you in Review.</a>'""")
# app: no plan or subscribe block inside the app (plan lives under You)
h = rep(h, 'document.getElementById("body").innerHTML = COVER + DOSSIER + PLACES_S + BUY;', 'document.getElementById("body").innerHTML = COVER + DOSSIER + PLACES_S;')
# constellation: two named places in one cloud had overlapping labels ("Cyprus Tech Eco|Cyprus Startup Directory"); stagger the later one
h = rep(h, "if(nx+w/2>W-4)t.setAttribute('x',W-4-w/2)}", "if(nx+w/2>W-4)t.setAttribute('x',W-4-w/2);[].forEach.call(G.querySelectorAll('text.nn'),function(o){if(o===t)return;var a=t.getBBox(),b=o.getBBox();if(a.x<b.x+b.width+12&&a.x+a.width>b.x-12&&Math.abs(a.y-b.y)<14)t.setAttribute('y',+t.getAttribute('y')+(g.side<0?18:-18))})}")
h = rep(h, "  f.addEventListener('submit', function (e) {", "  f && f.addEventListener('submit', function (e) {")
h = rep(h, '<header class="nav"><a href="/" aria-label="PRmonster home"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a><span class="who" id="who"></span></header>',
        '<header class="nav"><a class="lg" href="/app-brief" aria-label="PRmonster"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a>'
        '<span class="apw"><img class="fv" src="https://www.google.com/s2/favicons?sz=64&amp;domain=aloya.cy" width="20" height="20" alt=""><b>Aloya CY</b></span><span id="who" hidden></span></header>')
h = rep(h, '  <ol class="steps" id="st" aria-label="Progress"><li class="ok"><i>1</i><span>Scan</span></li><li class="ok"><i>2</i><span>Sign in</span></li><li class="ok"><i>3</i><span>Confirm</span></li><li class="on" aria-current="step"><i>4</i><span>Brief</span></li></ol>\n',
        '<section class="wc" id="chg" aria-live="polite"></section>\n')
h = rep(h, '<footer class="foot s m"><span></span></footer>',
        '<footer class="foot s m"><span class="lab"><span class="sim">Lab</span><span>Real Aloya brief, version 6, as a paying customer sees it. Anything tagged Simulated did not happen.</span>'
        '<button type="button" class="lnk" id="lnext">Play the next update</button><button type="button" class="lnk" id="lreset">Reset</button></span></footer>')
# paid copy where the free page sold the plan
h = rep(h, 'Subscribe and the firm prepares and submits to every one that fits.', 'Your team prepares and submits to every one that fits. Nothing goes out without your approval.')
h = rep(h, "They open when you subscribe. The firm checks each one\\u2019s rules, prepares your submission in your words and sends nothing without your approval.",
        "Your team works through these for you, best fit first. It checks each one\\u2019s rules, prepares your submission in your words and sends nothing without your approval.")
h = rep(h, '<p class="s r"><a class="lnk" href="#subscribe">See plans</a></p></div>\';', '</div>\';')
h = rep(h, 'pc.innerHTML=\'<span class="ic"><svg class="lk" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg></span>',
        'pc.innerHTML=\'<span class="ic"><img src="\'+MASCOT+\'" width="20" height="20" alt=""></span>')
# re-render safe: document listeners and the blink timer once only
i = h.index('function wireCommon() {'); j = h.index('\n}\n', i)
wc = h[i:j]; wc2 = wc.replace('function wireCommon() {', 'function wireCommon() { var first = !window.__wc; window.__wc = 1;').replace('document.addEventListener(', 'first && document.addEventListener(').replace('setInterval(', 'first && setInterval(')
h = h[:i] + wc2 + h[j:]
# hooks for the lab shim
h = rep(h, 'fetch("/api/me"', 'window.__PM = { render: render, applyScore: applyScore, fitNames: fitNames, cur: function () { return CUR; }, setCur: function (b) { CUR = b; } }; window.__MSC = mascot();\nfetch("/api/me"')
h = rep(h, 'render(x.j); fitNames();', 'render(x.j); fitNames(); window.__LAB && window.__LAB.boot();')
data = '<script>window.__BRIEF=' + json.dumps(B, ensure_ascii=False).replace('</', '<\\/') + ';window.__HIST=' + json.dumps(HIST) + ';</script><script>' + SHIM + '</script>\n'
k = h.index('<script>'); h = h[:k] + data + h[k:]
vis = h
assert '\u2014' not in vis and '\u2013' not in vis
(R / 'app-brief.html').write_text(h)
print('app-brief', len(h))
