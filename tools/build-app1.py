# Builds src/pages/app1.gen.ts: the approved lab app screens (lab/concepts/app1, lab ab16f907) for signed-in owners.
#   appBriefPage  = the live /brief page (v3BriefPage, byte for byte) with the lab /app-brief patches: app shell, app header,
#                   no step bar, no subscribe block, "What changed" card + version history. Data comes from the page's own
#                   GET /api/v3/scans/:id/brief; versions are injected by the server (__APP_HIST__). No lab shim, no simulation.
#   appReviewPage = lab /review (Desk list, Margin view, underline approve, Approved folder), D injected by the server
#                   (__APP_D__). Approve calls POST /api/pitches/:id/edit (only when gaps were filled) then /approve. Nothing sends.
# Lab-only lines (Lab tag, "In the lab nothing is sent", simulated updates) are removed; no new visible copy is added.
# Run: python3 tools/build-app1.py
import json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; L = R / 'lab/concepts/app1'
sys.path.insert(0, str(L)); import appnav  # noqa: E402

def rep(h, a, b, n=1):
    assert h.count(a) == n, (a[:90], h.count(a)); return h.replace(a, b)

def nav(active):
    h = appnav.html(active, '/app/review').replace('href="/app-brief"', 'href="/app/brief"').replace('href="/today"', 'href="/app/today"').replace(' title="Not in this lab yet"', '')
    assert h.count('href="/app/today"') == 1 and 'href="/today"' not in h, 'today tab'
    assert 'this lab' not in h, 'lab copy in nav'
    return h

# ---------------------------------------------------------------- Brief
s = (R / 'src/pages/v3.gen.ts').read_text()
H = json.loads(re.search(r'^export const v3BriefPage = (".*");$', s, re.M).group(1))
CSS = """
/* app: live brief additions (What changed card + version history) */
.wc{margin-top:32px;border-radius:16px;background:var(--cream);padding:20px 24px}
.wc-t{display:flex;gap:16px;align-items:flex-start}.wc-t .msc{margin-top:2px}.wc-b{min-width:0}
.wc-m{margin-top:4px;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}
.wc-m button{color:var(--ink)}.vh{list-style:none;padding:16px 0 0;margin-top:16px;border-top:1px solid #e6e1d9;display:grid;gap:12px}.vh li{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}.vh .hl{flex-basis:100%}
#cst .blur{filter:none}
@media (max-width:700px){.wc{margin-top:24px;padding:16px}.wc-t{gap:12px}}
.nav .apw{display:flex;align-items:center;gap:8px;font-size:var(--s);color:var(--muted)}.nav .apw b{color:var(--ink);font-weight:600}
.nav .apw img.fv{width:20px;height:20px;display:block;border-radius:4px;flex:none}
main>#chg.wc:first-child{margin-top:8px}
.c-who .who .m{margin-left:0}
@media (min-width:1001px){.kinds{grid-template-columns:repeat(4,minmax(0,1fr))}}
"""
APPJS = r"""<script>window.__HIST=__APP_HIST__;</script><script>
(function () { "use strict";
  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
  window.__APP = { boot: function (B) { var HIST = window.__HIST || [];
    var site = B.site_host || host(B.site || ""), name = typeof B.subject === "string" ? B.subject : (B.subject && B.subject.name) || "";
    var w = document.getElementById("apw"); if (w) w.innerHTML = (site ? '<img class="fv" src="/api/fav?sz=64&amp;domain=' + encodeURIComponent(site) + '" width="20" height="20" alt="">' : "") + "<b>" + E(name) + "</b>";
    var box = document.getElementById("chg"); if (!box) return; var last = HIST[HIST.length - 1];
    var head = '<p class="wc-l"><span class="w">Up to date.</span> <span class="bd">Your team updates this brief as things happen.</span></p>' +
      '<p class="wc-m s m"><span>Version ' + E(B.version) + (last ? ", " + E(last.when) : "") + "</span>" +
      '<button type="button" class="lnk" id="vhb" aria-expanded="false" aria-controls="vh">Version history</button></p>';
    var rows = HIST.slice().reverse().map(function (h) { return '<li><span class="w num">Version ' + E(h.v) + '</span><span class="m">' + E(h.when) + "</span>" + (h.v === 1 ? '<span class="bd hl">Your first brief.</span>' : "") + "</li>"; }).join("");
    box.innerHTML = '<div class="wc-t">' + (window.__MSC || "") + '<div class="wc-b">' + head + '<ol class="vh s" id="vh" hidden>' + rows + "</ol></div></div>";
    var vb = box.querySelector("#vhb"); vb.onclick = function () { var o = vb.getAttribute("aria-expanded") === "true"; vb.setAttribute("aria-expanded", String(!o)); box.querySelector("#vh").hidden = o;
      if (!o && !RM) box.querySelector("#vh").animate([{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "cubic-bezier(.16,1,.3,1)" }); };
  } };
})();
</script>
"""
h = H
h = rep(h, '</style>', CSS + appnav.CSS + '</style>')
h = rep(h, '<body>\n<div class="wrap">', '<body>\n' + nav('brief') + '\n<div class="wrap">')
h = rep(h, """var WHO = '<p class="who s">' + (SF ? '<img src="' + SF + '" width="20" height="20" alt="" class="fv">' : "") + '<span class="w" data-fit>' + nb(B.subject) + '</span><span class="m">' +""",
        """var WHO = '<p class="who s"><span class="m">' +""")
h = rep(h, """(FM.minutes ? ' <span class="m">About ' + FM.minutes + " minutes.</span>" : "")""", """' <a class="lnk" href="/app/review">Drafted, waiting for you in Review.</a>'""")
h = rep(h, 'document.getElementById("body").innerHTML = COVER + DOSSIER + PLACES_S + BUY;', 'document.getElementById("body").innerHTML = COVER + DOSSIER + PLACES_S;')
h = rep(h, "if(nx+w/2>W-4)t.setAttribute('x',W-4-w/2)}", "if(nx+w/2>W-4)t.setAttribute('x',W-4-w/2);[].forEach.call(G.querySelectorAll('text.nn'),function(o){if(o===t)return;var a=t.getBBox(),b=o.getBBox();if(a.x<b.x+b.width+12&&a.x+a.width>b.x-12&&Math.abs(a.y-b.y)<14)t.setAttribute('y',+t.getAttribute('y')+(g.side<0?18:-18))})}")
h = rep(h, "  f.addEventListener('submit', function (e) {", "  f && f.addEventListener('submit', function (e) {")
h = rep(h, '<header class="nav"><a href="/" aria-label="PRmonster home"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a><span class="who" id="who"></span></header>',
        '<header class="nav"><a class="lg" href="/app/brief" aria-label="PRmonster"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a>'
        '__APP_WS__<span class="apw" id="apw"></span><span id="who" hidden></span></header>')
h = rep(h, '  <ol class="steps" id="st" aria-label="Progress"><li class="ok"><i>1</i><span>Scan</span></li><li class="ok"><i>2</i><span>Sign in</span></li><li class="ok"><i>3</i><span>Confirm</span></li><li class="on" aria-current="step"><i>4</i><span>Brief</span></li></ol>\n',
        '<section class="wc" id="chg" aria-live="polite"></section>\n')
h = rep(h, 'Subscribe and PRmonster prepares an entry for every one that fits, for your approval.', 'PRmonster prepares an entry for every one that fits, best fit first. Nothing goes out without your approval.')
h = rep(h, "They open when you subscribe. PRmonster checks each one\\u2019s rules, prepares your submission in your words and sends nothing without your approval.",
        "PRmonster works through these for you, best fit first. It checks each one\\u2019s rules, prepares your submission in your words and sends nothing without your approval.")
h = rep(h, '<p class="s r"><a class="lnk" href="#subscribe">See plans</a></p></div>\';', '</div>\';')
h = rep(h, 'pc.innerHTML=\'<span class="ic"><svg class="lk" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg></span>',
        'pc.innerHTML=\'<span class="ic"><img src="\'+MASCOT+\'" width="20" height="20" alt=""></span>')
i = h.index('function wireCommon() {'); j = h.index('\n}\n', i)
wc = h[i:j].replace('function wireCommon() {', 'function wireCommon() { var first = !window.__wc; window.__wc = 1;').replace('document.addEventListener(', 'first && document.addEventListener(').replace('setInterval(', 'first && setInterval(')
h = h[:i] + wc + h[j:]
h = rep(h, 'fetch("/api/me"', 'window.__MSC = mascot();\nfetch("/api/me"')
h = rep(h, 'render(x.j); fitNames();', 'render(x.j); fitNames(); window.__APP && window.__APP.boot(x.j);')
k = h.index('<script>'); h = h[:k] + APPJS + h[k:]
BRIEF = h

# ---------------------------------------------------------------- Review
V = L / 'review'
core = (V / 'core.js').read_text(); r0 = (V / 'r0.js').read_text()
core = rep(core, "function fav(d) { return 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(d); }", "function fav(d) { return '/api/fav?sz=64&domain=' + encodeURIComponent(d); }")
core = rep(core, "var ORDER = ['directory', 'pwa', 'journalist', 'podcast', 'showcase', 'program'];\nvar ITEMS = ORDER.map(function (id) { return D.items.filter(function (x) { return x.id === id; })[0]; });", "var ITEMS = D.items;")
core = rep(core, """var LOGO = '<a class="lg" href="/app-brief" """, """var LOGO = '<a class="lg" href="/app/brief" """)
core = rep(core, """var WHO = '<span class="who"><img class="fv" src="' + fav('aloya.cy') + '" width="20" height="20" alt=""><b>Aloya CY</b></span>';""",
           """var WHO = '<span class="who">' + (D.subject.site ? '<img class="fv" src="' + fav(D.subject.site) + '" width="20" height="20" alt="">' : '') + '<b>' + E(D.subject.name) + '</b></span>';""")
core = rep(core, """var LABNOTE = '<span class="sim">Lab</span><span>Real drafts for Aloya CY from our Pitch Desk. Nothing was sent, and approving here sends nothing.</span>';""", "var LABNOTE = '';")
r0 = rep(r0, """<img src="' + fav('aloya.cy') + '" alt="Aloya CY logo" width="48" height="48">""", """<img src="' + fav(D.subject.site) + '" alt="' + E(D.subject.name) + ' logo" width="48" height="48">""")
r0 = rep(r0, 'The code after each time is a fingerprint of the exact words you approved. Nothing is sent from the lab.', 'The code after each time is a fingerprint of the exact words you approved.')
r0 = rep(r0, ' These exact words are what goes out. In the lab nothing is sent.', ' These exact words are what goes out.')
# approve: persist first (filled gaps -> edit, then approve on the exact hash), animate only when the server says approved
r0 = rep(r0, "busy = true; var at = clock(); S.done[it.id] = { at: at }; sha(plainText(it)).then(function (h) { S.done[it.id].hash = h; });",
         "busy = true; saveApproval(it).then(function (hh) { var at = clock(); S.done[it.id] = { at: at, hash: hh };")
r0 = rep(r0, "setTimeout(function () { fall(it, fold, land, finish); }, ls.length * step + 450); }",
         "setTimeout(function () { fall(it, fold, land, finish); }, ls.length * step + 450); }, function () { busy = false; var b = $('#ok'); if (b) { b.removeAttribute('aria-disabled'); b.innerHTML = E(it.cta) + ' <span class=\"kc\" aria-hidden=\"true\">A</span>'; } }); }")
SAVE = r"""
  function post(u, b) { return fetch(u, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  // The approvals queue (2026-12-04): the draft's pending card, matched on the exact words (hash) about to be approved.
  function cardFor(it, h) { if (!it.subject_id) return Promise.resolve(null);
    return fetch('/api/app/subjects/' + encodeURIComponent(it.subject_id) + '/approvals', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : { items: [] }; })
      .then(function (j) { var c = (j.items || []).filter(function (x) { return x.ref_id === it.id && x.payload_hash === h; })[0]; return c ? c.id : null; }).catch(function () { return null; }); }
  function saveApproval(it) { var f = S.fill[it.id] || {}, ed = {};
    Object.keys(f).forEach(function (k) { var l = lineOf(it, k); if (!l || l.k !== 'gap') return; var p = k.indexOf('s.') === 0 ? it.subject : it.parts[+k.split('.')[0]];
      ed[p.key] = (ed[p.key] != null ? ed[p.key] : p.text).replace('[' + l.t + ']', f[k]); });
    var parts = Object.keys(ed).map(function (key) { return { key: key, text: ed[key] }; }), base = '/api/pitches/' + encodeURIComponent(it.id);
    return (parts.length ? post(base + '/edit', { parts: parts }) : Promise.resolve({ body_hash: it.hash }))
      .then(function (v) { var h = v.body_hash;
        // Edited words get a new card (the old one went stale); unedited words use the card the page was given.
        return (parts.length || !it.card ? cardFor(it, h) : Promise.resolve(it.card.id)).then(function (cid) {
          if (cid) return post('/api/app/approvals/' + encodeURIComponent(cid) + '/decide', { decision: 'approved', shown_hash: h })
            .then(function (x) { if (x.state !== 'approved') throw new Error('not_approved'); return h; });
          return post(base + '/approve', { body_hash: h }).then(function (x) { if (x.status !== 'approved') throw new Error('not_approved'); return x.body_hash; }); }); })
      .then(function (h) { it.hash = h; it.card = null; return String(h || '').toUpperCase(); }); }
"""
r0 = rep(r0, "  function approve() {", SAVE + "  function approve() {")
r0 = rep(r0, "var q = new URLSearchParams(location.search); (q.get('skip') || '').split(',').filter(Boolean).forEach(function (id) { var it = byId(id); if (!it) return; S.done[id] = { at: '09:41' }; nApproved++; sha(plainText(it)).then(function (h) { S.done[id].hash = h; }); });",
         "var q = new URLSearchParams(location.search); ITEMS.forEach(function (it) { if (it.st !== 'approved') return; S.done[it.id] = { at: it.approved_at || '', hash: String(it.hash || '').toUpperCase() }; nApproved++; });")
css = (V / 'core.css').read_text() + (V / 'r0.css').read_text() + appnav.CSS
REVIEW = f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#FFFFFF">
<title>Review \u00b7 PRmonster</title><link rel="icon" href="/a/favicon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/a/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet">
<style>{css}</style></head><body>{nav('review')}<div class="wrap"><header class="nav" id="nav"></header>__APP_WSRO__<main id="app"></main><footer class="foot s m" id="foot"></footer></div>
<template id="wst">__APP_WS__</template><script>var D=__APP_D__;</script><script>{core}
var WST=document.getElementById('wst');document.getElementById('nav').innerHTML=LOGO+(WST?WST.innerHTML:'')+WHO;document.getElementById('foot').innerHTML=LABNOTE;</script>__APP_WSJS__<script>{r0}</script></body></html>'''
# ---------------------------------------------------------------- Today (lab Today v2, prmonster-lab /today, 2026-12-01)
# The page is the lab v2 shell and CSS (lab/concepts/app1/today-v2.html, saved from the lab); its content is rendered by the
# server from live rows (src/lib/today-html.ts) into __APP_HEAD__ and __APP_MAIN__. The lab footer note is dropped.
V2 = (L / 'today-v2.html').read_text()
v2css = re.search(r'<style>(.*?)</style>', V2, re.S).group(1)
TCSS = (V / 'core.css').read_text() + v2css[v2css.index('/* Today v2'):v2css.index('/* app shell')] + '''
/* app Today additions (2026-12-04): Next, "and N more" */
.nx .next{margin-top:16px;display:grid;gap:16px}
.next li{display:grid;grid-template-columns:20px minmax(0,1fr);column-gap:14px;align-items:start}
.next .fv{margin-top:2px}.next .ic{width:20px;height:20px;margin-top:1px;fill:none;stroke:var(--muted);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.next p.w{line-height:1.5}
.nd .mr{margin:-8px 0 20px}
span.fv{display:block;width:20px;height:20px;border-radius:4px;background:var(--cream)}
.td{grid-template-rows:auto 1fr}
@media (max-width:1023px){.nx{order:5;margin-top:48px}}
''' + appnav.CSS
TODAY = f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#FFFFFF">
<title>Today \u00b7 PRmonster</title><link rel="icon" href="/a/favicon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/a/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet">
<style>{TCSS}</style></head><body>{nav('today')}<div class="wrap"><header class="nav">__APP_HEAD__</header><main id="app">__APP_MAIN__</main><footer class="foot s m"></footer></div>__APP_JS__</body></html>'''

assert BRIEF.count('__APP_WS__') == 1 and REVIEW.count('__APP_WS__') == 1 and REVIEW.count('__APP_WSJS__') == 1
for nm, x in (('brief', BRIEF), ('review', REVIEW), ('today', TODAY)):
    assert '\u2014' not in x and '\u2013' not in x, nm
    assert 'prefers-color-scheme' not in x and 'invert(' not in x, nm
    assert 'In the lab' not in x and 'from the lab' not in x and 'Aloya' not in x and 'this lab' not in x, nm
out = '// GENERATED by tools/build-app1.py from lab/concepts/app1 and v3BriefPage. Edit those, then rerun.\n' + \
      f'export const appBriefPage = {json.dumps(BRIEF)};\nexport const appReviewPage = {json.dumps(REVIEW)};\nexport const appTodayPage = {json.dumps(TODAY)};\n'
(R / 'src/pages/app1.gen.ts').write_text(out); print('app1.gen.ts', len(BRIEF), len(REVIEW), len(TODAY))
