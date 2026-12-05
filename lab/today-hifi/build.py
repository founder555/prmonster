"""python3 build.py -> today.html, review.html, step.html (hi-fi pass of lab/today-native, same structure and content).
Real data: Aloya CY review items drafted 27 and 28 Nov (lab/concepts/app1/data/review.json). Lines marked 'illustrative' are not real events.
Icons: Phosphor (MIT), inlined from icons/. Logos: each place's own mark, fetched from its own site (see README)."""
import pathlib, re
D = pathlib.Path(__file__).parent


def ic(name, cls=''):
    svg = (D / 'icons' / f'{name}.svg').read_text().strip()
    svg = re.sub(r'<svg ', '<svg aria-hidden="true" ', svg, count=1)
    return f'<span class="ic{" " + cls if cls else ""}">{svg}</span>'


CHEV = ic('bold-caret-right', 'chev')
LOGO = {  # file, kind: 'full' fills the tile like an app icon, 'mark' sits inside a white tile
    'sg': ('software.gallery.svg', 'mark'), 'pwa': ('pwa.directory.svg', 'mark'),
    'mic': ('made-in-cyprus.jpg', 'full'), 'idea': ('ideacy.net.png', 'mark'), 'ti': ('thetechisland.org.svg', 'mark wide'),
    'en': ('in-cyprus.philenews.com.png', 'mark'), 'ph': ('producthunt.com.png', 'mark'),
}


def logo(k):
    f, kind = LOGO[k]
    return f'<span class="logo{"" if kind == "full" else " " + kind}"><img src="img/{f}" alt=""></span>'


TABS = [('today', 'Today', 'sun'), ('review', 'Review', 'check-circle'), ('out', 'Out the door', 'paper-plane-tilt'),
        ('results', 'Results', 'chart-bar'), ('more', 'More', 'dots-three')]
HREF = {'today': 'today.html', 'review': 'review.html'}

SB = ('<div class="sb" aria-hidden="true"><span>9:41</span><span class="sys">'
      '<svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="7.5" width="3.2" height="4.5" rx="1"/><rect x="4.9" y="5" width="3.2" height="7" rx="1"/><rect x="9.8" y="2.5" width="3.2" height="9.5" rx="1"/><rect x="14.7" y="0" width="3.2" height="12" rx="1"/></svg>'
      '<svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 2.3c2.3 0 4.4.9 5.9 2.4l1.2-1.2C13.3 1.6 10.8.6 8 .6S2.7 1.6.9 3.5l1.2 1.2C3.6 3.2 5.7 2.3 8 2.3zm0 3.4c1.4 0 2.6.5 3.5 1.4l1.2-1.2C11.5 4.7 9.8 4 8 4s-3.5.7-4.7 1.9l1.2 1.2c.9-.9 2.1-1.4 3.5-1.4zm0 3.4c.5 0 1 .2 1.4.6L8 11.1 6.6 9.7c.4-.4.9-.6 1.4-.6z"/></svg>'
      '<svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" stroke-opacity=".35"/><rect x="2" y="2" width="20" height="9" rx="2.4" fill="currentColor"/><path d="M25 4.4v4.2c.8-.3 1.4-1.1 1.4-2.1s-.6-1.8-1.4-2.1z" fill="currentColor" fill-opacity=".4"/></svg>'
      '</span></div>')


def tabs(on):
    return '<nav class="tabs" aria-label="Tabs">' + ''.join(
        f'<a href="{HREF.get(k, "#")}"{" class=on aria-current=page" if k == on else ""}>{ic(("fill-" if k == on else "regular-") + i)}{t}</a>'
        for k, t, i in TABS) + '</nav>'


def page(title, body, extra=''):
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#F6F6F7"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="robots" content="noindex,nofollow"><title>{title} · PRmonster lab, hi-fi</title>
<link rel="preload" href="font/geist-latin-wght.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="hifi.css"></head><body class="lab">{SB}
<div class="page" id="page">{body}</div>{extra}<div class="home-ind" aria-hidden="true"></div><div class="toast" id="toast"></div><script src="hifi.js"></script></body></html>'''


def nav(title, left=None):
    left = left or '<img class="wm" src="img/wordmark.png" alt="PRmonster">'
    return (f'<header class="nav" id="nav">{left}<span class="it">{title}</span><span class="r">'
            f'<button class="ws" aria-label="Switch workspace"><img src="img/aloya.cy.png" alt="">Aloya CY{ic("bold-caret-down")}</button></span></header>')


IL = '<span class="il">illustrative</span>'
# the real mascot in layers (monster.py): body, eyeball, iris that looks around, fur eyelid that blinks
MON = ('<span class="mon" aria-hidden="true"><img class="body" src="img/monster-body.png" alt="">'
       '<span class="eye"><img class="sclera" src="img/monster-sclera.png" alt=""><img class="iris" src="img/monster-iris.png" alt=""><span class="lid"></span></span></span>')
SPIN = '<svg class="spinner" viewBox="0 0 24 24" aria-hidden="true">' + ''.join(
    f'<rect x="11" y="2" width="2" height="6" rx="1" fill="currentColor" opacity="{0.25 + 0.75 * i / 7:.2f}" transform="rotate({i * 45} 12 12)"/>' for i in range(8)) + '</svg>'

# ---------- Today ----------
today = nav('Today') + f'''<main class="scroll" id="scroll">
<div class="ptr" id="ptr">{SPIN}</div>
<div class="lt"><h1 id="lt">Today</h1><p class="sub">Saturday 5 December</p></div>
<div class="stat" role="status">{MON}<span class="tx"><span class="on">Your team is on</span><span class="nx">Next run <b>tomorrow 06:00</b></span></span></div>
<p class="hint">{ic("regular-arrow-down")}Pull down to refresh. Updated 06:20.</p>

<div class="sh"><span>Top story{IL}</span></div>
<div class="grp"><a class="row" href="#">{logo("ti")}<span class="tx"><span class="t b">Your first listing is in review</span><span class="d">Cyprus Tech Ecosystem Map</span><span class="d">Sent Thursday. Checked daily.</span></span>{CHEV}</a></div>

<div class="sh"><span>Ready for you</span><span class="meta">5 · about 10 min</span></div>
<div class="grp">
 <div class="open" data-swipe="0">
  <div class="hd">{logo("sg")}<span class="tx"><span class="t b">software.gallery</span><span class="d">Showcase listing</span></span></div>
  <div class="fld"><p class="lbl">Tagline</p><p class="v">Every bus, bike and scooter in Cyprus in one app</p></div>
  <div class="gap"><p class="lbl">{ic("regular-pencil-simple")}Only you can write this</p><p class="q">Your first comment: why you built it.</p><div class="inp">A sentence or two</div></div>
  <div class="btns"><button class="btn s" data-skip>Skip</button><button class="btn p" data-approve>Add it and approve</button></div>
 </div>
 <div class="sw" data-gaps="1"><div class="act-l"><span>{ic("bold-check")}Open</span></div><div class="act-r"><span>{ic("bold-x")}Skip</span></div>
  <a class="row" href="#" data-sheet="podcast">{logo("mic")}<span class="tx"><span class="t">Made In Cyprus Podcast</span><span class="d">Guest request. 1 line to write.</span></span>{CHEV}</a></div>
 <div class="sw" data-gaps="4"><div class="act-l"><span>{ic("bold-check")}Open</span></div><div class="act-r"><span>{ic("bold-x")}Skip</span></div>
  <a class="row" href="#">{logo("idea")}<span class="tx"><span class="t">IDEA Innovation Center</span><span class="d">Application. Closes 12 Feb 2027.</span></span>{CHEV}</a></div>
 <a class="row one lnk" href="review.html" style="--inset:16px"><span class="tx"><span class="t">See all 5 in Review</span></span>{CHEV}</a>
</div>
<p class="sf">Swipe left to skip. Nothing goes out until you say yes.</p>

<div class="sh"><span>Only you can do this</span></div>
<div class="grp">
 <a class="row" href="#">{logo("ti")}<span class="tx"><span class="t">Claim Aloya on TechIsland</span><span class="d">Your @aloya.cy sign-in</span></span><span class="dt">5 min</span>{CHEV}</a>
 <a class="row" href="step.html">{logo("ph")}<span class="tx"><span class="t">Launch on Product Hunt</span><span class="d">Your own sign-in{IL}</span></span><span class="dt">10 min</span>{CHEV}</a>
</div>

<div class="sh"><span>Since yesterday{IL}</span><a class="ac" href="#" style="color:var(--ink)">All</a></div>
<div class="grp" style="--inset:72px">
 <div class="row"><span class="tm">06:00</span><span class="tx"><span class="t">Found 2 places that fit</span><span class="d">Cyprus Startup Directory, in-cyprus</span></span></div>
 <div class="row"><span class="tm">06:12</span><span class="tx"><span class="t">Drafted software.gallery</span><span class="d">From your own words on aloya.cy</span></span></div>
 <div class="row"><span class="tm">06:20</span><span class="tx"><span class="t">Checked the TechIsland map</span><span class="d">Aloya is not on it yet</span></span></div>
</div>

<div class="sh"><span>Coming up</span></div>
<div class="grp" style="--inset:16px">
 <div class="row"><span class="tx"><span class="t">Next run</span><span class="d">Approved items go out</span></span><span class="dt">Tomorrow 06:00</span></div>
 <div class="row"><span class="tx"><span class="t">IDEA 12th Cycle closes</span><span class="d">4 answers only you can give</span></span><span class="dt">12 Feb 2027</span></div>
 <a class="row" href="#"><span class="tx"><span class="t">4 questions open</span><span class="d">A usage number helps most</span></span><span class="dt act">Answer</span>{CHEV}</a>
</div>
</main>''' + tabs('today')

sheet = f'''<div class="dim" data-close></div>
<section class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="Guest request to Made In Cyprus Podcast"><div class="grab"></div>
<div class="bd">
 <div class="shd">{logo("mic")}<div><p class="h">Made In Cyprus Podcast</p><p class="k">Guest request. An English podcast on Cypriot founders and builders.</p></div><button class="x" data-close aria-label="Close"><i>{ic("bold-x")}</i></button></div>
 <div class="sh"><span>The email</span><span class="meta">Drafted Sat 28 Nov</span></div>
 <div class="mail">
  <div class="para subj"><span class="lbl">Subject</span><span class="v">The Nicosia founder building a transport app</span></div>
  <div class="para">Hi Martin,</div>
  <div class="para">The project began in 2025 under the name AURA CY. I lead Aloya CY from Nicosia, where we design and build the app.</div>
  <div class="para you"><div class="gap"><p class="lbl">{ic("regular-pencil-simple")}Only you can write this</p><p class="q">Your own reason for building it.</p><div class="inp">One sentence, in your words</div></div></div>
  <div class="para">Could we record an episode about building mobility tools on the island?</div>
 </div>
 <p class="chk-note">{ic("regular-check-circle")}<span>8 lines checked against aloya.cy/about. Skip asks you why, in one tap.</span></p>
</div>
<div class="foot">
 <button class="btn p lg" data-approve>Add your line and approve</button>
 <div class="pair"><button class="btn t">Edit</button><button class="btn t" data-skip>Skip</button></div>
</div></section>'''


# ---------- Review ----------
def rrow(k, t, d, state, act=True, sheet_='', peek=False, gaps=1):
    lab = 'Approve' if gaps == 0 else 'Open'
    return (f'<div class="sw{" peek-l" if peek else ""}" data-gaps="{gaps}"><div class="act-l"><span>{ic("bold-check")}{lab}</span></div><div class="act-r"><span>{ic("bold-x")}Skip</span></div>'
            f'<a class="row" href="#"{f" data-sheet={sheet_}" if sheet_ else ""}>{logo(k)}<span class="tx"><span class="t">{t}</span><span class="d">{d}</span></span>'
            f'<span class="dt{" act" if act else ""}">{state}</span>{CHEV}</a></div>')


review = nav('Review') + f'''<main class="scroll" id="scroll">
<div class="ptr on" id="ptr">{SPIN}</div>
<div class="lt"><h1 id="lt">Review</h1><p class="sub">5 waiting. About 10 minutes.</p></div>
<div class="seg" role="tablist"><button class="on">All</button><button>Listings</button><button>Programs</button><button>Emails</button></div>

<div class="sh"><span>Listings</span><a class="ac" href="#">Approve ready</a></div>
<div class="grp">
 {rrow("sg", "software.gallery", "Showcase listing", "1 to fill")}
 {rrow("pwa", "PWA Directory", "Listing form. Free listing.", "Ready", act=False, peek=True, gaps=0)}
</div>
<div class="sh"><span>Programs</span></div>
<div class="grp">{rrow("idea", "IDEA Innovation Center", "Closes 12 Feb 2027", "4 to fill", gaps=4)}</div>
<div class="sh"><span>Emails</span></div>
<div class="grp">
 {rrow("mic", "Made In Cyprus Podcast", "Guest request", "1 to fill", sheet_="podcast")}
 {rrow("en", "in-cyprus", "Email to a newsroom", "1 to fill")}
</div>
<p class="sf">Swipe right to approve a ready item, left to skip. Drafted 27 and 28 Nov. Nothing goes out until you say yes.</p>
</main>''' + tabs('review')


# ---------- Needs you: guided step ----------
def cp(label, value):
    return (f'<div class="cp"><span class="cph"><span class="lbl">{label}</span><button class="copy" data-copy="{value}">{ic("regular-copy")}Copy</button></span>'
            f'<span class="v">{value}</span></div>')


step = nav('Product Hunt', f'<a class="back" href="today.html">{ic("bold-caret-left")}Today</a>') + f'''<main class="scroll notabs" id="scroll">
<div class="stephd">{logo("ph")}<h1 id="lt">Launch Aloya on Product Hunt</h1></div>
<p class="why" style="padding-top:12px">It needs your own sign-in, so it has to be you. About 10 minutes.{IL}</p>
<div class="prog"><span>Step 2 of 5</span><span class="bar"><i style="width:30%"></i></span></div>

<div class="sh"><span>Why it matters</span></div>
<div class="grp"><div class="row one"><span class="tx"><span class="t wr" style="font:var(--t-body)">A launch page that names Aloya and links to app.aloya.cy.</span></span></div></div>

<div class="sh"><span>Your steps</span></div>
<div class="grp steps" style="--inset:56px">
 <div class="row dn"><span class="num done">{ic("bold-check")}</span><span class="tx"><span class="t">Open Product Hunt and sign in</span><span class="d">Done in your own browser</span></span></div>
 <div class="row"><span class="num cur">2</span><span class="tx"><span class="t b">Paste the name and tagline</span>
   {cp("Name", "Aloya")}
   {cp("Tagline", "Every bus, bike and scooter in Cyprus in one app")}
   <a class="btn s open-btn" href="#">Open Product Hunt{ic("regular-arrow-square-out")}</a></span></div>
 <div class="row"><span class="num">3</span><span class="tx"><span class="t">Paste the description</span><span class="d">Ready to copy</span></span></div>
 <div class="row"><span class="num">4</span><span class="tx"><span class="t">Write your first comment</span><span class="d">Why you built it. Only you know.</span></span></div>
 <div class="row"><span class="num">5</span><span class="tx"><span class="t">Pick a day and press Schedule</span><span class="d">Then paste the link here</span></span></div>
</div>
</main>
<div class="foot" style="position:fixed;left:0;right:0;bottom:0;z-index:50">
 <button class="btn p lg">Done, paste the link</button>
 <div class="pair"><button class="btn t mute">I can't do this</button><button class="btn t mute">Remind me tomorrow</button></div>
</div>'''

(D / 'today.html').write_text(page('Today', today, sheet))
(D / 'review.html').write_text(page('Review', review, sheet))
(D / 'step.html').write_text(page('Needs you step', step))
for f in ['today.html', 'review.html', 'step.html', 'hifi.css', 'hifi.js', 'build.py']:
    t = (D / f).read_text()
    assert '\u2014' not in t and '\u2013' not in t, f'dash in {f}'
print('built')
