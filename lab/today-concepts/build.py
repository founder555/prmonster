"""Build the three Today concepts (lab only): python3 build.py -> a-briefing.html, b-decisions.html, c-ladder.html.
Data: Aloya CY records from lab/concepts/app1/data/{today,review}.json (brief v6, Pitch Desk drafts of 28 Nov, open questions,
plan places). Statuses after 28 Nov (TechIsland submitted 3 Dec, checking live) are illustrative of Phase 2, not real events."""
import pathlib
D = pathlib.Path(__file__).parent

I = {  # nav icons, 24px stroke
 'today': '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
 'review': '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.2l2.7 2.7L16.2 9.4"/></svg>',
 'out': '<svg viewBox="0 0 24 24"><path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/></svg>',
 'results': '<svg viewBox="0 0 24 24"><path d="M4 20h16M7 16v-4M12 16V8M17 16v-7"/></svg>',
 'brief': '<svg viewBox="0 0 24 24"><path d="M6.5 3.5H14l4 4v13H6.5z"/><path d="M14 3.5V8h4M9.5 12.5h5M9.5 16h5"/></svg>',
 'places': '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
 'settings': '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
 'more': '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
}
FAV = lambda d: f'<img class="fv" src="img/{d}.png" width="20" height="20" alt="">'
CV = '<svg class="cv" viewBox="0 0 10 10"><path d="M2 3.5l3 3 3-3"/></svg>'

def shell(title, css, body):
    rail = ''.join(f'<a href="#"{" class=on" if k=="today" else ""}>{I[k]}{n}</a>' for k, n in
                   [('today','Today'),('review','Review'),('out','Out the door'),('results','Results'),('brief','Brief'),('places','Places')])
    tabs = ''.join(f'<a href="#"{" class=on" if k=="today" else ""}>{I[k]}{n}</a>' for k, n in
                   [('today','Today'),('review','Review'),('out','Out the door'),('results','Results'),('more','More')])
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><title>{title} · Today concept · PRmonster lab</title>
<link rel="stylesheet" href="shell.css"><style>{css}</style></head><body><div class="app">
<aside class="rail"><a class="lg" href="#"><img src="img/logo.png" alt="PRmonster"></a><nav>{rail}</nav>
<nav class="low"><a href="#">{I['settings']}Settings</a></nav></aside>
<main class="main"><header class="top"><a class="plg" href="#"><img src="img/logo.png" alt="PRmonster"></a>
<button class="ws" aria-label="Switch workspace">{FAV('aloya.cy')}Aloya CY {CV}</button></header>
{body}
</main><nav class="tabs">{tabs}</nav></div></body></html>'''

# ---------------- A. The morning briefing ----------------
A_CSS = '''
.br{display:grid;grid-template-columns:minmax(0,640px) 248px;justify-content:space-between;column-gap:64px;padding-top:32px}
.dl{margin-bottom:16px}
.lead{margin-top:16px}
.sec{margin-top:48px}
.sec h2{margin-bottom:8px}
.items{margin-top:16px;border-top:1px solid var(--line)}
.items li{display:grid;grid-template-columns:20px minmax(0,1fr) auto;column-gap:16px;padding:16px 0;border-bottom:1px solid var(--line);align-items:start}
.items .fv{margin-top:3px}
.items .t{display:block}
.items .when{text-align:right}
.cta{margin-top:24px;display:flex;align-items:center;gap:24px;flex-wrap:wrap}
.only{margin-top:16px;padding-left:16px;border-left:2px solid var(--red)}
.only p+p{margin-top:8px}
.feed li{display:grid;grid-template-columns:56px minmax(0,1fr);column-gap:16px;padding:8px 0}
.side{padding-top:8px}
.side h2{margin-bottom:16px}
.side li{padding:0 0 16px}
.side li+li{padding-top:16px;border-top:1px solid var(--line)}
.score{margin-top:40px}
@media (max-width:899px){.br{display:block;padding-top:8px}.side{margin-top:48px}.items .when{display:none}.items li{grid-template-columns:20px minmax(0,1fr)}}
'''
A_BODY = f'''<div class="br"><article>
<p class="s m dl">Saturday 5 December</p>
<h1 class="d">Your first outside listing is being checked<span class="k">.</span></h1>
<p class="lead bd">Your team submitted Aloya CY to the Cyprus Tech Ecosystem Map on Thursday. TechIsland reviews new profiles by hand, so it is not live yet. We open the page every morning and tell you the day it appears.</p>

<section class="sec"><h2>Ready for your approval</h2><p class="s bd">Three items, about 6 minutes. Nothing goes out until you say yes.</p>
<ol class="items">
<li>{FAV('software.gallery')}<div><span class="t w">Showcase listing on software.gallery</span><span class="s bd">"Every bus, bike and scooter in Cyprus in one app."</span></div><span class="s m when nw">2 min</span></li>
<li>{FAV('podcasts.apple.com')}<div><span class="t w">Guest request to Made In Cyprus Podcast</span><span class="s bd">A Nicosia founder building one planner for every bus, bike and scooter across Cyprus. One line only you can write.</span></div><span class="s m when nw">2 min</span></li>
<li>{FAV('ideacy.net')}<div><span class="t w">Application to IDEA Innovation Center, 12th Cycle</span><span class="s bd">Closes 12 Feb 2027. Four answers only you can give.</span></div><span class="s m when nw">2 min</span></li>
</ol>
<div class="cta"><a class="btn" href="#">Open Review</a></div></section>

<section class="sec"><h2>Only you can do this</h2>
<div class="only"><p class="bd">Claim the Aloya profile on TechIsland. It needs a sign-in with your @aloya.cy email, so it has to be you. About 5 minutes.</p>
<p class="s"><a class="lnk r" href="#">Show me the steps</a></p></div></section>

<section class="sec"><h2>Since yesterday</h2><ol class="feed">
<li><time class="s m num">06:00</time><p class="s bd">Your team checked the Place Bank and found two new places that fit: the Cyprus Startup Directory and in-cyprus.</p></li>
<li><time class="s m num">06:12</time><p class="s bd">Drafted the showcase listing for software.gallery from your own words on aloya.cy.</p></li>
<li><time class="s m num">06:20</time><p class="s bd">Opened the TechIsland map. Aloya is not on it yet.</p></li>
</ol></section>
<p class="s m score">Your score is 35, counted from what we can source. <a class="lnk" href="#">How it is counted</a></p>
</article>
<aside class="side"><h2>Coming up</h2><ul>
<li><p class="s w">Tomorrow, 06:00</p><p class="s bd">Next run. Approved items go out then.</p></li>
<li><p class="s w">Every morning</p><p class="s bd">The TechIsland page is checked until Aloya is live.</p></li>
<li><p class="s w">12 Feb 2027</p><p class="s bd">IDEA 12th Cycle closes.</p></li>
<li><p class="s w">4 questions open</p><p class="s bd">A dated usage number helps most. <a class="lnk" href="#">Answer it</a></p></li>
</ul></aside></div>'''

# ---------------- B. The decisions inbox ----------------
B_CSS = '''
.dx{display:grid;grid-template-columns:300px minmax(0,600px);column-gap:56px;padding-top:32px;align-items:start}
.q h1{margin-bottom:24px}
.q li{display:grid;grid-template-columns:20px minmax(0,1fr);column-gap:12px;padding:12px;border-radius:10px;margin:0 -12px}
.q li.on{background:var(--paper)}
.q .fv{margin-top:2px}
.q .t{display:block}
.done{margin-top:24px}
.it .pos{margin-bottom:8px}
.it h2.d{font-size:var(--d)}
.why{margin-top:16px}
.fields{margin-top:32px;border-top:1px solid var(--line)}
.fields div{display:grid;grid-template-columns:140px minmax(0,1fr);column-gap:16px;padding:16px 0;border-bottom:1px solid var(--line)}
.fields dd sup{color:var(--muted);font-size:var(--s);margin-left:4px}
.gap dd{display:grid;gap:8px}.fld{display:block;padding:12px 14px;border:1px solid #dcd8d2;border-radius:12px;background:#fff}.gap dt{color:var(--red-ink)}
.act{margin-top:32px;display:flex;align-items:center;gap:24px;flex-wrap:wrap}
.after{margin-top:24px}
.phq{display:none}
@media (max-width:899px){.dx{display:block;padding-top:8px}.q{display:none}.phq{display:block;margin-bottom:24px}
 .fields div{grid-template-columns:1fr;row-gap:4px}.act .btn{width:100%}}
'''
B_BODY = f'''<div class="dx"><section class="q" aria-label="Your decisions">
<h1 class="d">3 decisions, about 6 minutes<span class="k">.</span></h1>
<ol>
<li class="on">{FAV('software.gallery')}<div><span class="t s w">Showcase listing</span><span class="s bd">software.gallery</span></div></li>
<li>{FAV('podcasts.apple.com')}<div><span class="t s w">Guest request</span><span class="s bd">Made In Cyprus Podcast</span></div></li>
<li>{FAV('ideacy.net')}<div><span class="t s w">Application, closes 12 Feb</span><span class="s bd">IDEA Innovation Center</span></div></li>
<li>{FAV('thetechisland.org')}<div><span class="t s w">Your step: sign in</span><span class="s bd">Claim Aloya on TechIsland</span></div></li>
</ol>
<p class="s m done">Then you are done for today. Your team keeps going on its own.</p>
</section>
<article class="it">
<p class="s m phq">1 of 4 for today. About 6 minutes in all.</p>
<p class="s m pos">Showcase listing · software.gallery</p>
<h2 class="d">List Aloya CY in the software.gallery showcase<span class="k">.</span></h2>
<p class="why bd">The angle: one app for every bus, bike and scooter in Cyprus, usable now in the browser. A listing is a public page that names Aloya and links to app.aloya.cy.</p>
<dl class="fields">
<div><dt class="s m">Name</dt><dd>Aloya</dd></div>
<div><dt class="s m">Tagline</dt><dd>Every bus, bike and scooter in Cyprus in one app</dd></div>
<div><dt class="s m">Description</dt><dd>The full rider app runs in your browser at app.aloya.cy, free for everyone. Native iOS and Android apps are on the way.</dd></div>
<div class="gap"><dt class="s m">Maker's first comment</dt><dd><span class="bd">Only you know this: the moment or frustration that led to building it.</span><span class="fld s m">Write it in a sentence or two</span><span class="bd">What should we improve first?</span></dd></div>
</dl>
<div class="act"><a class="btn" href="#">Add it and approve</a><a class="lnk s" href="#">Edit the words</a><a class="lnk s m" href="#">Skip this one</a></div>
<p class="s m after">Every other line comes from your own pages on aloya.cy. After your yes, it is submitted tomorrow at 06:00 and checked until it is live.</p>
</article></div>'''

# ---------------- C. The ladder (progress board) ----------------
C_CSS = '''
.ld{padding-top:32px;max-width:960px}
.ld .lead{margin-top:16px;max-width:600px}
.ld .cta{margin-top:24px;display:flex;align-items:center;gap:24px;flex-wrap:wrap}
.hd{display:grid;grid-template-columns:minmax(0,1fr) 336px 168px;column-gap:24px;margin-top:48px;padding-bottom:8px;border-bottom:1px solid var(--ink)}
.hd .st{display:grid;grid-template-columns:repeat(4,1fr)}
.rung{margin-top:32px}
.rung h2{margin-bottom:4px}
.row{display:grid;grid-template-columns:minmax(0,1fr) 336px 168px;column-gap:24px;align-items:center;padding:14px 0;border-bottom:1px solid var(--line)}
.pl{display:flex;align-items:center;gap:12px;min-width:0}
.trk{position:relative;display:grid;grid-template-columns:repeat(4,1fr);height:20px;align-items:center}
.trk:before{content:"";position:absolute;left:6px;right:calc(25% - 6px);top:50%;height:1px;background:var(--line2)}
.trk i{position:relative;width:11px;height:11px;border-radius:50%;background:#fff;border:1.5px solid #cfcac3}
.trk i.dn{background:var(--ink);border-color:var(--ink)}
.trk i.you{border-color:var(--red);background:var(--red)}
.trk .fill{position:absolute;left:6px;top:50%;height:1.5px;background:var(--ink);margin-top:-.25px}
.state.you{color:var(--red-ink);font-weight:600}
.later{margin-top:32px}
@media (max-width:899px){.ld{padding-top:8px}.hd{grid-template-columns:1fr;margin-top:40px}.hd>span:not(.st){display:none}
 .row{grid-template-columns:minmax(0,1fr) auto;row-gap:8px}.row .trk{grid-column:1 / -1;grid-row:2}.row .state{grid-row:1;grid-column:2;text-align:right}}
'''
def row(dom, name, done, you, state, s_you=False):
    marks = ''.join(f'<i class="{"dn" if k < done else ("you" if (you and k == done) else "")}"></i>' for k in range(4))
    fill = f'<span class="fill" style="width:calc({max(done-1,0)*25}% )"></span>' if done > 1 else ''
    return (f'<div class="row"><div class="pl">{FAV(dom)}<span class="s w">{name}</span></div>'
            f'<div class="trk" aria-label="{state}">{fill}{marks}</div><span class="s state{" you" if s_you else " bd"}">{state}</span></div>')
C_BODY = f'''<div class="ld">
<h1 class="d">Aloya CY is one step from its first outside listing<span class="k">.</span></h1>
<p class="lead bd">Your team works from the easiest wins up: listings first, then showcases, programs and podcasts. Three items wait for your yes, and one listing is out the door.</p>
<div class="cta"><a class="btn" href="#">Review 3 items</a><a class="lnk s" href="#">See all places</a></div>
<div class="hd" aria-hidden="true"><span class="s m">Place</span><span class="st s m"><span>Drafted</span><span>Approved</span><span>Sent</span><span>Live</span></span><span class="s m">Now</span></div>
<section class="rung"><h2>Listings</h2>
{row('thetechisland.org','Cyprus Tech Ecosystem Map',3,False,'Checking it is live')}
{row('sfccy.com','Cyprus Startup Directory',1,False,'Your team is drafting')}
</section>
<section class="rung"><h2>Showcases and programs</h2>
{row('software.gallery','software.gallery',1,True,'Waiting for you',True)}
{row('ideacy.net','IDEA Innovation Center, 12th Cycle',1,True,'Waiting for you',True)}
</section>
<section class="rung"><h2>Podcasts and articles</h2>
{row('podcasts.apple.com','Made In Cyprus Podcast',1,True,'Waiting for you',True)}
</section>
<p class="s m later">Journalists come last, after your first listings are live: in-cyprus and Cyprus Mail are on your list for Pro.</p>
</div>'''

for fn, t, css, body in [('a-briefing.html', 'A. Morning briefing', A_CSS, A_BODY), ('b-decisions.html', 'B. Decisions', B_CSS, B_BODY), ('c-ladder.html', 'C. The ladder', C_CSS, C_BODY)]:
    (D / fn).write_text(shell(t, css, body))
print('built')
