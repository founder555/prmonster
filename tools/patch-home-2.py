# Second copy-only patch of src/pages/home.gen.ts (2026-12-15, public website gaps from the completeness audit).
# Run once: python3 tools/patch-home-2.py. Each change asserts it matched exactly once; a second run fails on purpose.
# No redesign. What changes: head tags (og:type, og:site_name, og:image:alt, JSON-LD, manifest), the Google Fonts link is
# replaced by the system font (standing rule; no third-party request), hero images are re-encoded smaller (same files, same
# aspect), a "Sign in" link in the nav, the CTA monster is no longer aria-hidden (the page script makes it a focusable
# button), the pricing footnote names USD and links /pricing and /refunds, the footer names the operator and links the
# new pages. {{PUBLIC_ORIGIN}} and {{OPERATOR_NAME}} are filled at load (src/index.ts).
import json, pathlib, re, base64, io
from PIL import Image
P = pathlib.Path("src/pages/home.gen.ts"); src = P.read_text()
m = re.search(r'^export const homepage = (".*");$', src, re.M); html = json.loads(m.group(1))
def rep(a, b):
    global html
    assert html.count(a) == 1, (a[:90], html.count(a)); html = html.replace(a, b)

# Head: social tags, structured data (only what the page shows; no ratings), manifest. System font instead of Google Fonts.
rep('<meta name="twitter:card" content="summary_large_image" />',
    '<meta property="og:type" content="website" />\n    <meta property="og:site_name" content="PRmonster" />\n'
    '    <meta property="og:image:alt" content="PRmonster" />\n    <meta name="twitter:card" content="summary_large_image" />\n'
    '    <link rel="manifest" href="/site.webmanifest" />\n    {{JSON_LD}}')
rep('    <link rel="preconnect" href="https://fonts.googleapis.com" />\n    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n'
    '    <link\n      rel="stylesheet"\n      href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;700&display=swap"\n    />\n', "")
rep('--x-font: "Plus Jakarta Sans", system-ui, sans-serif;',
    '--x-font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;')

# Nav: Sign in (the sign-in page is /account; /login redirects there).
rep('<a class="x-hide-sm" href="/about">About</a>\n            <button', '<a class="x-hide-sm" href="/about">About</a>\n            <a href="/account">Sign in</a>\n            <button')
rep('<a href="/about">About</a>\n              <a href="#scan">Run free Press Scan</a>', '<a href="/about">About</a>\n              <a href="/faq">FAQ</a>\n              <a href="#scan">Run free Press Scan</a>')

# A11y: the CTA monster becomes a focusable button in the page script, so it cannot sit inside aria-hidden.
rep('<div class="x-obj x-obj--cta" id="x-cta-monster" data-rot="0" aria-hidden="true">', '<div class="x-obj x-obj--cta" id="x-cta-monster" data-rot="0" role="img" aria-label="PRmonster">')

# Pricing footnote: currency, billing status, links.
rep('<p class="x-muted">We never guarantee placement. We show you exactly what happened.</p>',
    '<p class="x-muted">We never guarantee placement. We show you exactly what happened.</p>\n'
    '              <p class="x-muted">Prices in US dollars (USD), billed monthly. Billing opens soon. <a href="/pricing">Full pricing</a> · <a href="/refunds">Refunds and cancellation</a></p>')

# Footer: operator line and the new pages.
rep('<p>© 2026 {{OPERATOR_NAME}} · Nicosia, Cyprus</p>\n          <a href="/about">About</a>\n          <a href="/contact">Contact</a>\n          <a href="/privacy">Privacy</a>\n          <a href="/terms">Terms</a>',
    '<p>{{FOOTER_LINE}}</p>\n          <a href="/about">About</a>\n          <a href="/pricing">Pricing</a>\n          <a href="/faq">FAQ</a>\n          <a href="/contact">Contact</a>\n'
    '          <a href="/privacy">Privacy</a>\n          <a href="/terms">Terms</a>\n          <a href="/refunds">Refunds</a>\n          <a href="/security">Security</a>\n          <a href="/account">Sign in</a>')
for bad in ["fonts.googleapis", "fonts.gstatic", "Plus Jakarta", 'id="x-cta-monster" data-rot="0" aria-hidden']: assert bad not in html, bad
src = src[:m.start(1)] + json.dumps(html) + src[m.end(1):]

# Hero images: same files, smaller (the cluster is at most 600 CSS px wide; each object is sized for 2x screens).
WIDTH = {"obj-newspaper-hd.webp": 720, "obj-mic-hd.webp": 340, "obj-verified-hd.webp": 400, "obj-link-hd.webp": 420}
for name, w in WIDTH.items():
    mm = re.search(r'("%s": \["image/webp", ")([A-Za-z0-9+/=]+)(")' % re.escape(name), src); assert mm, name
    im = Image.open(io.BytesIO(base64.b64decode(mm.group(2)))); assert im.width > w, (name, im.size)
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    out = io.BytesIO(); im.save(out, "WEBP", quality=80, method=6)
    src = src[:mm.start(2)] + base64.b64encode(out.getvalue()).decode() + src[mm.end(2):]
    print(name, im.size, len(out.getvalue()))
P.write_text(src.replace("then tools/patch-home.py (2026-12-14).", "then tools/patch-home.py (2026-12-14) and tools/patch-home-2.py (2026-12-15).", 1))
print("homepage patched", len(html))
