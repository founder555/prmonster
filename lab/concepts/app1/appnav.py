# App shell for the lab app1 routes (2026-11-28): the six destinations of 33-app-blueprint.md (Today, Review, Out the door,
# Results, Brief, You). Phone/tablet (<1024px): bottom tab bar with safe areas. Desktop (>=1024px): left sidebar with the logo.
# Only Brief and Review link anywhere (Brief -> /app-brief, Review -> the review concept); the rest are present but inert.
# Light only, no shadows, no gradients, no icon tiles. Class prefix .an to stay clear of each page's own CSS.
I = {
    'today': '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    'review': '<circle cx="12" cy="12" r="9"/><path d="m8.4 12.3 2.5 2.5 4.8-5.2"/>',
    'out': '<path d="M21 3 10.6 13.4"/><path d="M21 3 14.5 21l-3.9-7.6L3 9.5 21 3z"/>',
    'results': '<path d="M4 20.5h16M7 16.5v-4M12 16.5v-8M17 16.5v-11"/>',
    'brief': '<path d="M6.5 3.5H14l4 4v13H6.5z"/><path d="M14 3.5V8h4M9.5 12.5h5M9.5 16h5"/>',
    'you': '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20.5c1.2-3.7 4-5.6 7.2-5.6s6 1.9 7.2 5.6"/>',
}
TABS = [('today', 'Today'), ('review', 'Review'), ('out', 'Out the door'), ('results', 'Results'), ('brief', 'Brief'), ('you', 'You')]
LOGO = '/a/prmonster-logo-transparent-onlight-1200.webp'

CSS = """
/* app shell (lab app1): bottom tabs on phone, sidebar on desktop */
:root{--tabh:calc(58px + env(safe-area-inset-bottom));--rail:0px}
body{padding-bottom:var(--tabh)}
.an{position:fixed;z-index:40;left:0;right:0;bottom:0;background:#fff;border-top:1px solid #ececec;padding:0 max(4px,env(safe-area-inset-right)) env(safe-area-inset-bottom) max(4px,env(safe-area-inset-left));font-family:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
.an-lg,.an-sp{display:none}
.an-l{list-style:none;margin:0;padding:0;display:flex;height:58px}.an-l li{flex:1 1 0;min-width:0;display:flex}.an-l li:nth-child(3){flex-grow:1.35}
.an-i{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;color:#7a7a7a;text-decoration:none;font-size:11px;line-height:1.2;font-weight:400;letter-spacing:-.005em;-webkit-tap-highlight-color:transparent;cursor:default;user-select:none}
.an-i span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.an-i svg{width:24px;height:24px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
a.an-i{cursor:pointer}a.an-i:active{opacity:.6}
.an-i[aria-current=page]{color:#111;font-weight:600}.an-i[aria-current=page] svg{stroke-width:2}
.an-i:focus-visible{outline:2px solid #E8201B;outline-offset:-4px;border-radius:10px}
@media (max-width:1023px){body .bar,body .acts{bottom:var(--tabh)}}
@media (max-width:899px){body .bar,body .acts{padding-bottom:12px}}
@media (max-width:360px){.an-i{font-size:10px}}
@media (min-width:1024px){
 :root{--tabh:0px;--rail:232px}
 body{padding-bottom:0;padding-left:var(--rail)}
 .an{top:0;right:auto;width:var(--rail);border-top:0;border-right:1px solid #ececec;padding:0 16px 24px;display:flex;flex-direction:column}
 .an-lg{display:flex;align-items:center;height:76px;padding:0 12px;flex:none}.an-lg img{height:24px;width:auto;display:block}
 .an-l{flex-direction:column;height:auto;gap:2px;margin-top:8px}.an-l li{flex:none}
 .an-l.an-b{margin-top:auto}
 .an-i{flex-direction:row;justify-content:flex-start;gap:12px;height:44px;padding:0 12px;border-radius:10px;font-size:15px;color:#6b6b6b}
 .an-i svg{width:20px;height:20px}
 a.an-i:hover{background:#f7f6f3;color:#111}
 .an-i[aria-current=page]{background:#F5F3EF;color:#111}
 .nav>.lg,.nav>a[aria-label=PRmonster]{display:none}.nav{justify-content:flex-end}
}
"""


def html(active, review_href):
    def item(k, label):
        svg = '<svg viewBox="0 0 24 24" aria-hidden="true">' + I[k] + '</svg><span>' + label + '</span>'
        cur = ' aria-current="page"' if k == active else ''
        href = {'today': '/today', 'brief': '/app-brief', 'review': review_href}.get(k)
        if href:
            return f'<li><a class="an-i" href="{href}"{cur}>{svg}</a></li>'
        return f'<li><span class="an-i" aria-disabled="true" title="Not in this lab yet">{svg}</span></li>'
    main = ''.join(item(k, l) for k, l in TABS if k != 'you')
    you = item('you', 'You')
    # phone: one row of six; desktop: five on top, You pinned to the bottom of the sidebar
    return ('<nav class="an" aria-label="PRmonster">'
            f'<a class="an-lg" href="/app-brief" aria-label="PRmonster"><img src="{LOGO}" width="1200" height="198" alt="PRmonster"></a>'
            f'<ul class="an-l">{main}<li class="an-ph">{you[4:-5]}</li></ul>'
            f'<ul class="an-l an-b">{you}</ul></nav>')

CSS += """
.an-b{display:none}
@media (min-width:1024px){.an-ph{display:none!important}.an-l.an-b{display:flex}}
"""
