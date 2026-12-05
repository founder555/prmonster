"""python3 desktop.py -> desktop.html: Today on desktop (about 1440x900), the same content and copy as today.html.
Sidebar in place of the tab bar, the Today column, and the item open in a detail pane (as Mail and Linear do) instead of inline or in a sheet.
Same kit: hifi.css (tokens, Geist, mascot, logos, buttons, fields) plus desktop.css; behaviour in desktop.js."""
import pathlib, re
D = pathlib.Path(__file__).parent


def ic(name, cls=''):
    svg = (D / 'icons' / f'{name}.svg').read_text().strip()
    svg = re.sub(r'<svg ', '<svg aria-hidden="true" ', svg, count=1)
    return f'<span class="ic{" " + cls if cls else ""}">{svg}</span>'


CHEV = ic('bold-caret-right', 'chev')
LOGO = {'sg': ('software.gallery.svg', 'mark'), 'mic': ('made-in-cyprus.jpg', 'full'), 'idea': ('ideacy.net.png', 'mark'),
        'ti': ('thetechisland.org.svg', 'mark wide'), 'ph': ('producthunt.com.png', 'mark')}


def logo(k, cls=''):
    f, kind = LOGO[k]
    return f'<span class="logo{"" if kind == "full" else " " + kind}{" " + cls if cls else ""}"><img src="img/{f}" alt=""></span>'


IL = '<span class="il">illustrative</span>'
MON = ('<span class="mon" aria-hidden="true"><img class="body" src="img/monster-body.png" alt="">'
       '<span class="eye"><img class="sclera" src="img/monster-sclera.png" alt=""><img class="iris" src="img/monster-iris.png" alt=""><span class="lid"></span></span></span>')

NAV = [('today', 'Today', 'sun', 'today.html', ''), ('review', 'Review', 'check-circle', 'review.html', '5'),
       ('out', 'Out the door', 'paper-plane-tilt', '#', ''), ('results', 'Results', 'chart-bar', '#', ''), ('more', 'More', 'dots-three', '#', '')]


def side(on='today'):
    items = ''.join(
        f'<a href="{h}"{" class=on aria-current=page" if k == on else ""}>{ic(("fill-" if k == on else "regular-") + i)}<span class=l>{t}</span>'
        f'{f"<span class=n>{n}</span>" if n else ""}</a>' for k, t, i, h, n in NAV)
    return (f'<aside class="side"><div class="brand"><img class="wm" src="img/wordmark.png" alt="PRmonster"></div>'
            f'<button class="ws" aria-label="Switch workspace"><img src="img/aloya.cy.png" alt=""><span>Aloya CY</span>{ic("bold-caret-down")}</button>'
            f'<nav class="snav" aria-label="Sections">{items}</nav></aside>')


def row(k, t, d, href='#', sel=None, right='', bold=False):
    attr = f' data-sel="{sel}"' if sel else ''
    return (f'<a class="dr" href="{href}"{attr}>{logo(k)}<span class="tx"><span class="t{" b" if bold else ""}">{t}</span>{d}</span>{right}{CHEV}</a>')


def d(*lines):
    return ''.join(f'<span class="d">{x}</span>' for x in lines)


col = f'''<section class="col" aria-label="Today"><div class="in">
<header class="hd"><h1>Today</h1><p class="sub">Saturday 5 December</p></header>
<div class="stat" role="status">{MON}<span class="tx"><span class="on">Your team is on</span><span class="nx">Next run <b>tomorrow 06:00</b></span></span>
 <span class="upd">Updated 06:20</span><button class="icb" aria-label="Refresh" data-refresh>{ic("regular-arrow-clockwise")}</button></div>

<div class="sh"><span>Top story{IL}</span></div>
<div class="list">{row("ti", "Your first listing is in review", d("Cyprus Tech Ecosystem Map", "Sent Thursday. Checked daily."), bold=True)}</div>

<div class="sh"><span>Ready for you</span><span class="meta">5 · about 10 min</span></div>
<div class="list">
 {row("sg", "software.gallery", d("Showcase listing"), sel="sg")}
 {row("mic", "Made In Cyprus Podcast", d("Guest request. 1 line to write."), sel="mic")}
 {row("idea", "IDEA Innovation Center", d("Application. Closes 12 Feb 2027."))}
 <a class="dr one lnk" href="review.html"><span class="tx"><span class="t">See all 5 in Review</span></span>{CHEV}</a>
</div>

<div class="sh"><span>Only you can do this</span></div>
<div class="list">
 {row("ti", "Claim Aloya on TechIsland", d("Your @aloya.cy sign-in"), right='<span class="dt">5 min</span>')}
 {row("ph", "Launch on Product Hunt", f'<span class="d">Your own sign-in{IL}</span>', href="step.html", right='<span class="dt">10 min</span>')}
</div>

<div class="sh"><span>Since yesterday{IL}</span><a class="ac" href="#">All</a></div>
<div class="list tl">
 <div class="dr"><span class="tm">06:00</span><span class="tx"><span class="t">Found 2 places that fit</span><span class="d">Cyprus Startup Directory, in-cyprus</span></span></div>
 <div class="dr"><span class="tm">06:12</span><span class="tx"><span class="t">Drafted software.gallery</span><span class="d">From your own words on aloya.cy</span></span></div>
 <div class="dr"><span class="tm">06:20</span><span class="tx"><span class="t">Checked the TechIsland map</span><span class="d">Aloya is not on it yet</span></span></div>
</div>

<div class="sh"><span>Coming up</span></div>
<div class="list plain">
 <div class="dr"><span class="tx"><span class="t">Next run</span><span class="d">Approved items go out</span></span><span class="dt">Tomorrow 06:00</span></div>
 <div class="dr"><span class="tx"><span class="t">IDEA 12th Cycle closes</span><span class="d">4 answers only you can give</span></span><span class="dt">12 Feb 2027</span></div>
 <a class="dr" href="#"><span class="tx"><span class="t">4 questions open</span><span class="d">A usage number helps most</span></span><span class="dt act">Answer</span>{CHEV}</a>
</div>
</div></section>'''

GAP = lambda q, ph: (f'<div class="gap"><p class="lbl">{ic("regular-pencil-simple")}Only you can write this</p><p class="q">{q}</p>'
                     f'<div class="inp area">{ph}</div></div>')

det_sg = f'''<article class="det" data-item="sg" aria-label="software.gallery">
<div class="dbar"><span>Ready for you</span><span class="pos">1 of 5</span></div>
<div class="body">
 <div class="ihd">{logo("sg", "lg")}<div><h2>software.gallery</h2><p class="k">Showcase listing</p></div></div>
 <div class="fld"><p class="lbl">Tagline</p><p class="v">Every bus, bike and scooter in Cyprus in one app</p></div>
 {GAP("Your first comment: why you built it.", "A sentence or two")}
 <div class="acts"><button class="btn s" data-skip>Skip</button><button class="btn p" data-approve>Add it and approve</button></div>
 <p class="sf">Nothing goes out until you say yes.</p>
</div></article>'''

det_mic = f'''<article class="det" data-item="mic" aria-label="Guest request to Made In Cyprus Podcast" hidden>
<div class="dbar"><span>Ready for you</span><span class="pos">2 of 5</span></div>
<div class="body">
 <div class="ihd">{logo("mic", "lg")}<div><h2>Made In Cyprus Podcast</h2><p class="k">Guest request. An English podcast on Cypriot founders and builders.</p></div></div>
 <div class="sh in"><span>The email</span><span class="meta">Drafted Sat 28 Nov</span></div>
 <div class="mail">
  <div class="para subj"><span class="lbl">Subject</span><span class="v">The Nicosia founder building a transport app</span></div>
  <div class="para">Hi Martin,</div>
  <div class="para">The project began in 2025 under the name AURA CY. I lead Aloya CY from Nicosia, where we design and build the app.</div>
  <div class="para you">{GAP("Your own reason for building it.", "One sentence, in your words")}</div>
  <div class="para">Could we record an episode about building mobility tools on the island?</div>
 </div>
 <p class="chk-note">{ic("regular-check-circle")}<span>8 lines checked against aloya.cy/about. Skip asks you why, in one tap.</span></p>
 <div class="acts"><button class="btn t">Edit</button><button class="btn s" data-skip>Skip</button><button class="btn p" data-approve>Add your line and approve</button></div>
</div></article>'''

html = f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#F6F6F7"><meta name="robots" content="noindex,nofollow"><title>Today · PRmonster lab, hi-fi desktop</title>
<link rel="preload" href="font/geist-latin-wght.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="hifi.css"><link rel="stylesheet" href="desktop.css"></head>
<body class="desk"><div class="app">{side()}<main class="panel">{col}<section class="pane" aria-label="Open item">{det_sg}{det_mic}</section></main></div>
<div class="toast" id="toast"></div><script src="desktop.js"></script></body></html>'''

(D / 'desktop.html').write_text(html)
for f in ['desktop.html', 'desktop.css', 'desktop.js', 'desktop.py']:
    t = (D / f).read_text()
    assert '\u2014' not in t and '\u2013' not in t, f'dash in {f}'
print('built desktop.html')
