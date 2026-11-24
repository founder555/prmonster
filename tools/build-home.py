# Ports the approved Concept C page into the Worker: compresses images, embeds assets, wires the real scan.
import base64, io, json, re, pathlib
from PIL import Image
SRC = pathlib.Path("/workspace/built/sites/ba556a38-fc1b-419b-8d4a-4884b941a35a")
html = (SRC / "index.html").read_text()
assets = {}
LOCAL = pathlib.Path("web/img")
def img(name, w):
    im = Image.open(LOCAL / name if (LOCAL / name).exists() else SRC / name); im.thumbnail((w, w * 4))
    b = io.BytesIO(); im.save(b, "WEBP", quality=82, method=6)
    new = re.sub(r"\.png$", ".webp", name); assets[new] = ("image/webp", b.getvalue()); return new
for n, w in [("obj-newspaper-hd.png", 1000), ("obj-mic-hd.png", 600), ("obj-verified-hd.png", 700), ("obj-link-hd.png", 760), ("obj-chart-hd.png", 640),
             ("prmonster-monster-512.png", 320), ("prmonster-logo-transparent-onlight-1200.png", 900)]:
    new = img(n, w); html = html.replace(f'"{n}"', f'"/a/{new}"')
for n, t in [("hark.css", "text/css"), ("hark-hero.css", "text/css"), ("hark.js", "text/javascript"), ("favicon.ico", "image/x-icon"),
             ("favicon-32.png", "image/png"), ("apple-touch-icon.png", "image/png"), ("og-light.png", "image/png")]:
    assets[n] = (t, (SRC / n).read_bytes()); html = html.replace(f'"{n}"', f'"/a/{n}"')
# Owner rule (2026-11-24): the monster mascot is favicon/app icon only. The closing CTA object becomes the verified seal.
html = html.replace('id="x-cta-monster" data-rot="0" role="img" aria-label="PRmonster"', 'id="x-cta-monster" data-rot="0" aria-hidden="true"')
html = html.replace('<img src="/a/prmonster-monster-512.webp" width="512" height="512"', '<img src="/a/obj-verified-hd.webp" width="700" height="740"')
assert "prmonster-monster-512.webp\" width" not in html and 'src="/a/prmonster-monster' not in html, "monster still in homepage"
html = html.replace("<head>", '<head>\n<meta name="robots" content="noindex,nofollow">', 1)
# Exit transition into the scan theatre: hero folds away, the scan card lifts, then a cross-document View Transition (fade fallback).
LEAVE = """
      @view-transition { navigation: auto; }
      .x-brand { view-transition-name: brand; }
      .x-site main > *, .x-site .x-foot { transition: opacity 420ms cubic-bezier(.16,1,.3,1), transform 520ms cubic-bezier(.16,1,.3,1), filter 420ms ease; }
      .x-leaving .x-site main > *:not(#scan), .x-leaving .x-site .x-foot { opacity: 0; transform: translateY(-24px); filter: blur(4px); }
      .x-leaving #scan .x-hook__head, .x-leaving #scan .x-examples, .x-leaving #scan .x-hook__note, .x-leaving #x-drop { opacity: 0; transform: translateY(-16px); transition: opacity 360ms ease, transform 480ms cubic-bezier(.16,1,.3,1); }
      .x-leaving #x-scan-form .x-field { transform: scale(.985); border-color: #E8201B; transition: transform 480ms cubic-bezier(.34,1.36,.64,1), border-color 200ms ease; }
      @media (prefers-reduced-motion: reduce) { @view-transition { navigation: none; } }
    </style>"""
html = html.replace("    </style>", LEAVE, 1)
html = html.replace('<p class="x-plan__price">$99 <small>/ month</small></p>\n                <p class="x-body">One story a month, placed and tracked.</p>',
  '<p class="x-plan__price">$25 <small>/ month</small></p>\n                <p class="x-body">Opportunity Radar, pitches drafted for you to approve, profile upgrades and Placement Proof.</p>')
html = html.replace('<p class="x-plan__price">$199 <small>/ month</small></p>\n                <p class="x-body">Up to three stories a month, plus syndication to partner outlets.</p>',
  '<p class="x-plan__price">$100 <small>/ month</small></p>\n                <p class="x-body">Everything in Starter, plus autonomous outreach and follow-ups, expert quotes, backlink campaigns and AI-citation tracking.</p>')
assert "$99" not in html and "$199" not in html, "pricing not replaced"
old = html[html.index("            timer = setTimeout(function () {"):]
old = old[:old.index("          });\n        })();") ]
new = '''            if (file && !input.value.trim()) {
              status.classList.remove("is-running"); status.classList.add("is-done");
              msg.textContent = "File scans open soon. Paste a link or type your name for now.";
              btn.disabled = false; return;
            }
            fetch("/api/scans", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())) },
              body: JSON.stringify({ input: input.value.trim() }) })
              .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
              .then(function (x) {
                if (x.ok && x.j.scan_id && x.j.token) { msg.textContent = "Your firm is on it. Opening the scan…";
                  var go = function () { location.href = "/scan/" + x.j.scan_id + "#t=" + x.j.token; };
                  if (reduceMotion) { go(); return; }
                  document.documentElement.classList.add("x-leaving"); setTimeout(go, 520); return; }
                status.classList.remove("is-running"); status.classList.add("is-done"); btn.disabled = false;
                msg.textContent = x.status === 429 ? "Too many scans from here right now. Try again in a minute."
                  : x.status === 503 ? "Scans are paused for a moment. Try again shortly."
                  : (x.j && /input/.test(x.j.error || "")) ? "That didn't look like a link or a name. Try again." : "Something went wrong. Try again.";
              })
              .catch(function () { status.classList.remove("is-running"); status.classList.add("is-done"); btn.disabled = false; msg.textContent = "Network error. Try again."; });
'''
html = html.replace(old, new, 1)
assert "Concept preview" not in html
out = ["// GENERATED by tools/build-home.py from the approved Concept C page. Do not edit by hand.",
       "export const homepage = " + json.dumps(html) + ";",
       "export const assets: Record<string, [string, string]> = " + json.dumps({k: [t, base64.b64encode(b).decode()] for k, (t, b) in assets.items()}) + ";"]
pathlib.Path("src/pages/home.gen.ts").write_text("\n".join(out))
print({k: len(b) for k, (t, b) in assets.items()}, sum(len(b) for _, b in assets.values()))
