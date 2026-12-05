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
  '<p class="x-plan__price">$25 <small>/ month</small></p>\n                <p class="x-body">Listings, applications, articles, podcasts and stories drafted in your words, up to 3 a day, ready to approve, plus profile upgrades and Placement Proof.</p>')
html = html.replace('<p class="x-plan__price">$199 <small>/ month</small></p>\n                <p class="x-body">Up to three stories a month, plus syndication to partner outlets.</p>',
  '<p class="x-plan__price">$100 <small>/ month</small></p>\n                <p class="x-body">Everything in Starter, more of it, and faster: up to 5 a day and 80 a month, worked twice a day and first in line, rapid reaction, AI-citation tracking, emails to journalists, and up to 5 workspaces.</p>')
assert "$99" not in html and "$199" not in html, "pricing not replaced"
# Vision fix 6 (Sam 2026-12-05): the Shape step names the whole ladder, not pitches (copy only, no redesign).
html = html.replace("We turn your work into stories, articles and pitches, in your words.", "We turn your work into listings, applications, articles and stories, in your words.")
old = html[html.index("            timer = setTimeout(function () {"):]
old = old[:old.index("          });\n        })();") ]
new = '''            var idem = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())), req;
            // File scans (2026-11-26): the file goes up as multipart with the optional name or link; the server sniffs the real type.
            if (file) { var fd = new FormData(); fd.append("file", file, file.name); if (input.value.trim()) fd.append("input", input.value.trim()); req = { method: "POST", headers: { "idempotency-key": idem }, body: fd }; }
            else req = { method: "POST", headers: { "content-type": "application/json", "idempotency-key": idem }, body: JSON.stringify({ input: input.value.trim() }) };
            if (file) msg.textContent = "Uploading " + file.name + "\u2026";
            fetch("/api/scans", req)
              .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
              .then(function (x) {
                if (x.ok && x.j.scan_id && x.j.token) { msg.textContent = file ? "Reading " + file.name + ". Opening the scan\u2026" : "Your firm is on it. Opening the scan\u2026";
                  // Every scan opens the scan screen at /scan/:id (main address since 2026-11-27); a file scan can stop there to ask what to promote.
                  var go = function () { location.href = "/scan/" + x.j.scan_id + "#t=" + x.j.token; };
                  if (reduceMotion) { go(); return; }
                  document.documentElement.classList.add("x-leaving"); setTimeout(go, 520); return; }
                status.classList.remove("is-running"); status.classList.add("is-done"); btn.disabled = false;
                msg.textContent = (x.status === 413 || x.status === 415) && x.j && x.j.detail ? x.j.detail
                  : x.status === 429 ? "Too many scans from here right now. Try again in a minute."
                  : x.status === 503 ? "Scans are paused for a moment. Try again shortly."
                  : (x.j && /input/.test(x.j.error || "")) ? "That didn't look like a link or a name. Try again." : "Something went wrong. Try again.";
              })
              .catch(function () { status.classList.remove("is-running"); status.classList.add("is-done"); btn.disabled = false; msg.textContent = "Network error. Try again."; });
'''
html = html.replace(old, new, 1)

# File scans (2026-11-26): the drop zone takes what the server reads (same list as the /v3 scan screen), up to 25 MB.
html = html.replace('accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"', 'accept=".pdf,.docx,.docm,.xlsx,.xlsm,.xls,.ods,.odt,.pptx,.pptm,.odp,.epub,.rtf,.html,.htm,.xml,.csv,.txt,.md,.json,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.heic,.heif,.avif,.mp3,.m4a,.wav,.ogg,.flac,.aac,.opus"', 1)
html = html.replace('if (!/\\.(pdf|docx?|txt|jpe?g|png)$/i.test(f.name)) { hint.textContent = "Use a PDF, DOC, DOCX, TXT, JPG or PNG file."; return; }',
  'if (!/\\.(pdf|docx|docm|xlsx|xlsm|xls|ods|odt|pptx|pptm|odp|epub|rtf|html|htm|xml|csv|txt|md|json|jpg|jpeg|png|webp|gif|bmp|tif|tiff|heic|heif|avif|mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(f.name)) { hint.textContent = "We can\u2019t read that kind of file. Try a PDF, Word, PowerPoint, an image or audio."; return; }', 1)
html = html.replace('if (f.size > 10 * 1048576) { hint.textContent = "That file is over 10 MB."; return; }', 'if (f.size > 25 * 1048576) { hint.textContent = "That file is over 25 MB. Try a smaller one."; return; }', 1)
html = html.replace("PDF, DOCX, TXT, JPG or PNG · up to 10 MB", "PDF, Word, images or audio · up to 25 MB", 1)
assert "up to 10 MB" not in html and "10 * 1048576" not in html and 'accept=".pdf,.doc,' not in html, "file drop not rewired"
assert "Concept preview" not in html
out = ["// GENERATED by tools/build-home.py from the approved Concept C page. Do not edit by hand.",
       "export const homepage = " + json.dumps(html) + ";",
       "export const assets: Record<string, [string, string]> = " + json.dumps({k: [t, base64.b64encode(b).decode()] for k, (t, b) in assets.items()}) + ";"]
pathlib.Path("src/pages/home.gen.ts").write_text("\n".join(out))
print({k: len(b) for k, (t, b) in assets.items()}, sum(len(b) for _, b in assets.values()))
