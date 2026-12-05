"""python3 build.py -> today.html, review.html, step.html (native-feel concept of Today A + B's inline item).
Real data: Aloya CY review items drafted 27 and 28 Nov (lab/concepts/app1/data/review.json). Lines marked 'illustrative' are not real events."""
import pathlib
D = pathlib.Path(__file__).parent

I = dict(
  chev='<svg class="chev" viewBox="0 0 9 16"><path d="M1.5 1.5L7.5 8l-6 6.5"/></svg>',
  down='<svg viewBox="0 0 12 12"><path d="M2.5 4.5L6 8l3.5-3.5"/></svg>',
  back='<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  check='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  skip='<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  key='<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2.5 2.5M14 9l2 2"/></svg>',
  rocket='<svg viewBox="0 0 24 24"><path d="M5 19c0-3 1.5-4.5 3-5M14 4c3.5 0 6 2.5 6 6l-7 7-6-6z"/><circle cx="15" cy="9" r="1.5"/></svg>',
  pull='<svg viewBox="0 0 24 24"><path d="M12 4v15M6 13l6 6 6-6"/></svg>',
  copy='<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  ext='<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/></svg>',
  x='<svg viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8"/></svg>',
)
TABS = [('today', 'Today', '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
        ('review', 'Review', '<circle cx="12" cy="12" r="9"/><path d="M8 12.2l2.7 2.7L16.2 9.4"/>'),
        ('out', 'Out the door', '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>'),
        ('results', 'Results', '<path d="M4 20h16M7 16v-4M12 16V8M17 16v-7"/>'),
        ('more', 'More', '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>')]
HREF = {'today': 'today.html', 'review': 'review.html'}
SB = ('<div class="sb" aria-hidden="true"><span>9:41</span><span class="ic">'
      '<svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>'
      '<svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.2-1.2C13.3 1.5 10.8.5 8 .5S2.7 1.5.8 3.4L2 4.6c1.6-1.5 3.7-2.4 6-2.4zm0 3.4c1.4 0 2.6.5 3.6 1.4L12.8 5.8C11.5 4.6 9.8 3.9 8 3.9s-3.5.7-4.8 1.9L4.4 7c1-.9 2.2-1.4 3.6-1.4zm0 3.4c.6 0 1.1.2 1.5.6L8 11.1 6.5 9.6c.4-.4.9-.6 1.5-.6z"/></svg>'
      '<svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="#111" stroke-opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2z" fill-opacity=".45"/></span></div>')

def tabs(on):
    return '<nav class="tabs" aria-label="Tabs">' + ''.join(
        f'<a href="{HREF.get(k, "#")}"{" class=on aria-current=page" if k == on else ""}><svg viewBox="0 0 24 24">{p}</svg>{t}</a>' for k, t, p in TABS) + '</nav>'

def page(name, title, body, extra=''):
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#F2F2F7"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="robots" content="noindex,nofollow"><title>{title} · PRmonster lab, native feel</title>
<link rel="stylesheet" href="native.css"></head><body class="lab">{SB}
{body}{extra}<div class="home-ind" aria-hidden="true"></div><div class="toast" id="toast"></div><script src="native.js"></script></body></html>'''

def nav(title, left=None):
    left = left or '<img class="wm" src="img/wordmark.png" alt="PRmonster">'
    return (f'<header class="nav" id="nav">{left}<span class="it">{title}</span><span class="r">'
            f'<button class="ws" aria-label="Switch workspace"><img class="fv" src="img/aloya.cy.png" alt="">Aloya CY{I["down"]}</button></span></header>')

def tile(dom): return f'<span class="tile"><img src="img/{dom}.png" alt=""></span>'

# ---------- Today ----------
today = nav('Today') + f'''<main class="scroll" id="scroll">
<div class="ptr" id="ptr"><svg class="spin" viewBox="0 0 24 24"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" stroke="#8E8E93" stroke-width="2.2"/></svg></div>
<div class="lt"><p class="ov">Saturday 5 December</p><h1 id="lt">Today</h1></div>
<div class="stat"><span class="on"><i class="dot"></i>Your team is on</span><span class="nx">Next run<br>tomorrow 06:00</span></div>
<p class="hint">{I["pull"]}Pull down to refresh. Updated 06:20.</p>

<div class="sh"><span>Top story <span class="il">illustrative</span></span></div>
<div class="grp"><a class="row" href="#"><span class="tile">{'<img src="img/thetechisland.org.png" alt="">'}</span><span class="tx"><span class="t wr" style="font-weight:600">Your first listing is in review</span><span class="d">Cyprus Tech Ecosystem Map</span><span class="d">Sent Thursday. Checked daily.</span></span>{I["chev"]}</a></div>

<div class="sh"><span>Ready for you</span><b>5 · about 10 min</b></div>
<div class="grp">
 <div class="open" data-swipe="0">
  <div class="hd">{tile("software.gallery")}<span class="tx"><span class="kick">Showcase listing</span><span class="ttl">software.gallery</span></span></div>
  <div class="fld"><p class="l">Tagline</p><p class="v">Every bus, bike and scooter in Cyprus in one app</p></div>
  <div class="gap"><p class="l">Only you can write this</p><p class="q">Your first comment: why you built it.</p><div class="inp">A sentence or two</div></div>
  <div class="btns"><button class="btn s sm" data-skip>Skip</button><button class="btn p" data-approve>Add it and approve</button></div>
 </div>
 <div class="sw" data-gaps="1"><div class="act-l"><span>{I["check"]}Open</span></div><div class="act-r"><span>{I["skip"]}Skip</span></div>
  <a class="row" href="#" data-sheet="podcast">{tile("podcasts.apple.com")}<span class="tx"><span class="t">Made In Cyprus Podcast</span><span class="d">Guest request. 1 line to write.</span></span>{I["chev"]}</a></div>
 <div class="sw" data-gaps="4"><div class="act-l"><span>{I["check"]}Open</span></div><div class="act-r"><span>{I["skip"]}Skip</span></div>
  <a class="row" href="#">{tile("ideacy.net")}<span class="tx"><span class="t">IDEA Innovation Center</span><span class="d">Application. Closes 12 Feb 2027.</span></span>{I["chev"]}</a></div>
 <a class="row lnkrow" href="review.html" style="--inset:16px"><span class="tx"><span class="t">See all 5 in Review</span></span>{I["chev"]}</a>
</div>
<p class="sf">Swipe left to skip. Nothing goes out until you say yes.</p>

<div class="sh"><span>Only you can do this</span></div>
<div class="grp">
 <a class="row" href="#"><span class="tile red">{I["key"]}</span><span class="tx"><span class="t">Claim Aloya on TechIsland</span><span class="d">Your @aloya.cy sign-in. 5 min.</span></span>{I["chev"]}</a>
 <a class="row" href="step.html"><span class="tile red">{I["rocket"]}</span><span class="tx"><span class="t">Launch on Product Hunt</span><span class="d">Your own sign-in. 10 min. <span class="il">illustrative</span></span></span>{I["chev"]}</a>
</div>

<div class="sh"><span>Since yesterday <span class="il">illustrative</span></span><a class="ac" href="#">All</a></div>
<div class="grp" style="--inset:72px">
 <div class="row"><span class="tm">06:00</span><span class="tx"><span class="t">Found 2 places that fit</span><span class="d">Cyprus Startup Directory, in-cyprus</span></span></div>
 <div class="row"><span class="tm">06:12</span><span class="tx"><span class="t">Drafted software.gallery</span><span class="d">From your own words on aloya.cy</span></span></div>
 <div class="row"><span class="tm">06:20</span><span class="tx"><span class="t">Checked the TechIsland map</span><span class="d">Aloya is not on it yet</span></span></div>
</div>

<div class="sh"><span>Coming up</span></div>
<div class="grp" style="--inset:16px">
 <div class="row"><span class="tx"><span class="t">Next run</span><span class="d">Approved items go out</span></span><span class="dt">Tomorrow 06:00</span></div>
 <div class="row"><span class="tx"><span class="t">IDEA 12th Cycle closes</span><span class="d">4 answers only you can give</span></span><span class="dt">12 Feb 2027</span></div>
 <a class="row" href="#"><span class="tx"><span class="t">4 questions open</span><span class="d">A usage number helps most</span></span><span class="dt r">Answer</span>{I["chev"]}</a>
</div>
</main>''' + tabs('today')

sheet = f'''<div class="dim" data-close></div>
<section class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="Guest request to Made In Cyprus Podcast"><div class="grab"></div>
<div class="bd">
 <div class="shd">{tile("podcasts.apple.com")}<div><p class="k">Guest request</p><p class="h">Made In Cyprus Podcast</p></div><button class="x" data-close aria-label="Close"><i>{I["x"]}</i></button></div>
 <p class="why">An English podcast on Cypriot founders and builders.</p>
 <div class="sh" style="margin-top:20px"><span>The email</span><b>Drafted Sat 28 Nov</b></div>
 <div class="grp">
  <div class="para"><span class="l">Subject</span>The Nicosia founder building a transport app</div>
  <div class="para">Hi Martin,</div>
  <div class="para">The project began in 2025 under the name AURA CY. I lead Aloya CY from Nicosia, where we design and build the app.</div>
  <div class="para"><div class="gap"><p class="l">Only you can write this</p><p class="q">Your own reason for building it.</p><div class="inp">One sentence, in your words</div></div></div>
  <div class="para">Could we record an episode about building mobility tools on the island?</div>
 </div>
 <p class="sf">8 lines checked against aloya.cy/about. Skip asks you why, in one tap.</p>
</div>
<div class="foot">
 <div class="btns"><button class="btn p" data-approve>Add your line and approve</button></div>
 <div class="btns"><button class="btn s">Edit</button><button class="btn s" data-skip>Skip</button></div>
</div></section>'''

# ---------- Review ----------
def rrow(dom, t, d, dt, red=True, sheet='', peek=False, gaps=1):
    return (f'<div class="sw{" peek-l" if peek else ""}" data-gaps="{gaps}"><div class="act-l"><span>{I["check"]}{"Approve" if gaps == 0 else "Open"}</span></div><div class="act-r"><span>{I["skip"]}Skip</span></div>'
            f'<a class="row" href="#"{f" data-sheet={sheet}" if sheet else ""}>{tile(dom)}<span class="tx"><span class="t">{t}</span><span class="d">{d}</span></span><span class="dt{" r" if red else ""}">{dt}</span>{I["chev"]}</a></div>')

review = nav('Review') + f'''<main class="scroll" id="scroll">
<div class="ptr on" id="ptr"><svg class="spin" viewBox="0 0 24 24"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" stroke="#8E8E93" stroke-width="2.2"/></svg></div>
<div class="lt"><h1 id="lt">Review</h1><p class="sub">5 waiting. About 10 minutes.</p></div>
<div class="seg-wrap"><div class="seg" role="tablist"><button class="on">All</button><button>Listings</button><button>Programs</button><button>Emails</button></div></div>

<div class="sh"><span>Listings</span><a class="ac" href="#">Approve ready</a></div>
<div class="grp">
 {rrow("software.gallery", "software.gallery", "Showcase listing", "1 to fill")}
 {rrow("pwa.directory", "PWA Directory", "Listing form. Free listing.", "Ready", red=False, peek=True, gaps=0)}
</div>
<div class="sh"><span>Programs</span></div>
<div class="grp">{rrow("ideacy.net", "IDEA Innovation Center", "Closes 12 Feb 2027", "4 to fill", gaps=4)}</div>
<div class="sh"><span>Emails</span></div>
<div class="grp">
 {rrow("podcasts.apple.com", "Made In Cyprus Podcast", "Guest request", "1 to fill", sheet="podcast")}
 {rrow("in-cyprus.philenews.com", "in-cyprus", "Email to a newsroom", "1 to fill")}
</div>
<p class="sf">Swipe right to approve a ready item, left to skip. Drafted 27 and 28 Nov. Nothing goes out until you say yes.</p>
</main>''' + tabs('review')

# ---------- Needs you: guided step ----------
step = nav('Product Hunt', f'<a class="back" href="today.html">{I["back"]}Today</a>') + f'''<main class="scroll notabs" id="scroll">
<div class="stephd">{tile("producthunt.com").replace('class="tile"', 'class="tile"')}<div><h1 id="lt">Launch Aloya on Product Hunt</h1></div></div>
<p class="why" style="padding-top:8px">It needs your own sign-in, so it has to be you. About 10 minutes. <span class="il">illustrative</span></p>
<div class="prog"><span>Step 2 of 5</span><span class="bar"><i style="width:30%"></i></span></div>

<div class="sh"><span>Why it matters</span></div>
<div class="grp"><div class="row"><span class="tx"><span class="d wr" style="color:var(--ink)">A launch page that names Aloya and links to app.aloya.cy.</span></span></div></div>

<div class="sh"><span>Your steps</span></div>
<div class="grp" style="--inset:54px">
 <div class="row dn"><span class="chk done">{I["check"]}</span><span class="tx"><span class="t">Open Product Hunt and sign in</span><span class="d">Done in your own browser</span></span></div>
 <div class="row cur-step"><span class="chk cur">2</span><span class="tx"><span class="t" style="font-weight:600">Paste the name and tagline</span>
   <div class="cp"><span class="cv"><span class="l">Name</span><span class="v">Aloya</span></span><button class="copy" data-copy="Aloya">{I["copy"]}Copy</button></div>
   <div class="cp"><span class="cv"><span class="l">Tagline</span><span class="v">Every bus, bike and scooter in Cyprus in one app</span></span><button class="copy" data-copy="Every bus, bike and scooter in Cyprus in one app">{I["copy"]}Copy</button></div>
   <a class="open-btn" href="#">Open Product Hunt{I["ext"]}</a></span></div>
 <div class="row"><span class="chk">3</span><span class="tx"><span class="t">Paste the description</span><span class="d">Ready to copy</span></span></div>
 <div class="row"><span class="chk">4</span><span class="tx"><span class="t">Write your first comment</span><span class="d">Why you built it. Only you know.</span></span></div>
 <div class="row"><span class="chk">5</span><span class="tx"><span class="t">Pick a day and press Schedule</span><span class="d">Then paste the link here</span></span></div>
</div>
</main>
<div class="foot" style="position:fixed;left:0;right:0;bottom:0;z-index:50">
 <div class="btns"><button class="btn p">Done, paste the link</button></div>
 <div class="btns" style="gap:0"><button class="btn t">I can't do this</button><button class="btn t">Remind me tomorrow</button></div>
</div>'''

(D / 'today.html').write_text(page('today', 'Today', today, sheet))
(D / 'review.html').write_text(page('review', 'Review', review, sheet))
(D / 'step.html').write_text(page('step', 'Needs you step', step))
for f in ['today.html', 'review.html', 'step.html', 'native.css', 'native.js', 'build.py']:
    t = (D / f).read_text()
    assert '\u2014' not in t and '\u2013' not in t, f'dash in {f}'
print('built')
