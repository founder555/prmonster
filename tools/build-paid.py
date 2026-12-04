# Builds web/paid.html (post-payment handoff page, 2026-12-04) from web/callback.html's Confirm-screen head and CSS,
# without the step bar and the document card. Run once when callback.html's look changes; then tools/build-ui.py.
import pathlib, re
W = pathlib.Path(__file__).resolve().parent.parent / 'web'
cb = (W / 'callback.html').read_text()
head = cb[:cb.index('<style>')].replace('<title>Confirming · PRmonster</title>', '<title>Payment · PRmonster</title>')
css = cb[cb.index('<style>') + 7:cb.index('</style>')]
keep = []
for line in css.split('\n'):
    t = line.strip()
    if re.match(r'\.(steps|doc|cf|row|lk|fav|sk|q )', t) or t.startswith('@keyframes fl') or 'Seal breaks' in t or t.startswith('@media (max-width: 760px) { .steps'): continue
    if t.startswith('@media (max-width:700px)'): line = '@media (max-width:700px) { .hd1 { margin-top:28px; } .sub { max-width:34ch; } .cta .btn { width:100%; } .nav .who { display:none; } }'
    if t.startswith('@media (max-width: 380px)'): line = '@media (max-width: 380px) { .lt { font-size:30px; } }'
    keep.append(line)
css = "/* After payment (2026-12-04): Stripe returns here; the page moves the payer, signed in, into the app. Confirm screen type and spacing. */\n" + '\n'.join(keep) + """
.btn[aria-disabled=true] { opacity:.6; pointer-events:none; }
.alt { margin-top:16px; text-align:center; font-size:var(--s); color:var(--muted); }
.alt a, .alt button { color:var(--ink); font:inherit; background:none; border:0; padding:0; cursor:pointer; text-decoration:underline; text-decoration-color:#cfc9c0; text-underline-offset:4px; }
.wt { display:inline-flex; gap:6px; margin-left:2px; vertical-align:middle; }
.wt i { width:5px; height:5px; border-radius:50%; background:var(--red); opacity:.25; animation:wt 1.2s var(--e) infinite; }
.wt i:nth-child(2) { animation-delay:.15s; } .wt i:nth-child(3) { animation-delay:.3s; }
@keyframes wt { 0%,100% { opacity:.25; } 50% { opacity:1; } }
"""
body = (W / 'paid.body.html').read_text()
(W / 'paid.html').write_text(head + '<style>\n' + css + '</style>\n</head>\n' + body)
print('paid.html', len(head) + len(css) + len(body))
