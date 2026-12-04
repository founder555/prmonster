"""Builds the PNGs for the three email concepts (lab only). Run: python3 lab/email/concepts/build-assets.py
Everything is drawn from the real brand kit (lab/brand): wordmark, furry monster, flat monster. Nothing is rotated or recoloured.
Images are flattened onto the colour they sit on, so a client that forces dark mode still shows them as designed."""
import math, pathlib
from PIL import Image, ImageDraw, ImageFont
H = pathlib.Path(__file__).resolve().parent; B = H.parent.parent / 'brand'; O = H / 'img'; F = H / 'fonts'
RED = (232, 32, 27); INK = (17, 17, 17); CREAM = (245, 243, 239); WHITE = (255, 255, 255); LINE = (229, 226, 220)
logo = Image.open(B / 'logo/prmonster-logo-transparent-onlight-2400.png').convert('RGBA')
fur = Image.open(B / 'icon/prmonster-monster-512.png').convert('RGBA')
flat = Image.open(B / 'icon/prmonster-flat-256.png').convert('RGBA')

def flatten(im, bg):
    c = Image.new('RGBA', im.size, bg + (255,)); c.alpha_composite(im); return c.convert('RGB')
def fit_w(im, w):
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
def save(im, name): im.save(O / name, optimize=True); print(name, im.size)

# Logos at 2x of their display width.
save(flatten(fit_w(logo, 880), CREAM), 'a-logo.png')      # A masthead, shown 440 wide
save(flatten(fit_w(logo, 400), WHITE), 'b-logo.png')      # B letterhead, shown 200 wide
save(flatten(fit_w(logo, 352), WHITE), 'c-logo.png')      # C letterhead, shown 176 wide

# Furry monster: A byline portrait (shown 56), cropped to its own bounds first so it centres optically.
fb = fur.crop(fur.getbbox())
def square(im, side, bg, pad=0.0):
    s = round(side * (1 - pad)); m = im.copy(); m.thumbnail((s, s), Image.LANCZOS)
    c = Image.new('RGBA', (side, side), bg + (255,)); c.alpha_composite(m, ((side - m.width) // 2, (side - m.height) // 2)); return c.convert('RGB')
save(square(fb, 112, CREAM), 'a-monster.png')

# B: the seal. A notary style ring in Monster Red, mono text on the ring, the flat monster upright in the middle.
def seal(text, name, px=432, main=''):
    S = px * 2  # draw at 2x, then downsample for clean edges
    im = Image.new('RGBA', (S, S), WHITE + (255,)); d = ImageDraw.Draw(im); c = S / 2
    def ring(r, w): d.ellipse((c - r, c - r, c + r, c + r), outline=RED, width=round(w))
    u = S / 144  # one display px
    ring(71 * u, 2.5 * u); ring(49 * u, 1.5 * u)
    font = ImageFont.truetype(str(F / 'plexmono600.ttf'), round(10.5 * u))
    chars = list(text); n = len(chars); r = 60 * u
    for i, ch in enumerate(chars):
        a = -math.pi / 2 + 2 * math.pi * (i - (len(main) - 1) / 2) / n
        g = Image.new('RGBA', (round(16 * u), round(16 * u)), (0, 0, 0, 0)); gd = ImageDraw.Draw(g)
        gd.text((g.width / 2, g.height / 2), ch, font=font, fill=RED, anchor='mm')
        g = g.rotate(-math.degrees(a) - 90, resample=Image.BICUBIC)
        x = c + r * math.cos(a); y = c + r * math.sin(a)
        im.alpha_composite(g, (round(x - g.width / 2), round(y - g.height / 2)))
    m = flat.crop(flat.getbbox()); side = round(62 * u); m = m.resize((side, round(side * m.height / m.width)), Image.LANCZOS)
    im.alpha_composite(m, (round(c - m.width / 2), round(c - m.height / 2 + 2 * u)))
    save(im.resize((px, px), Image.LANCZOS).convert('RGB'), name)
seal('EMBARGOED UNTIL YOU APPROVE \u00b7 PRMONSTER \u00b7 ', 'b-seal-digest.png', main='EMBARGOED UNTIL YOU APPROVE')
seal('FOR THE ADDRESSEE ONLY \u00b7 PRMONSTER \u00b7 ', 'b-seal-signin.png', main='FOR THE ADDRESSEE ONLY')

# C: the team photo clipped to the memo. A flat print with a white border and a hairline edge, the furry monster on cream,
# and a paper clip in ink over its top edge. No shadow.
def clip_photo(name):
    u = 2; W, Hh = 112 * u, 136 * u; top = 20 * u
    im = Image.new('RGBA', (W, Hh + top), WHITE + (255,)); d = ImageDraw.Draw(im)
    d.rectangle((0, top, W - 1, top + Hh - 1), fill=WHITE, outline=LINE, width=u)
    b = 8 * u; d.rectangle((b, top + b, W - b - 1, top + Hh - 32 * u - 1), fill=CREAM)
    inner = W - 2 * b; m = fb.copy(); m.thumbnail((round(inner * 0.84), round(inner * 0.84)), Image.LANCZOS)
    im.alpha_composite(m, ((W - m.width) // 2, top + b + (Hh - 32 * u - b - m.height) // 2 + u))
    f = ImageFont.truetype(str(F / 'plexmono500.ttf'), 9 * u)
    d.text((W / 2, top + Hh - 16 * u), 'YOUR PR TEAM', font=f, fill=INK, anchor='mm')
    # paper clip (a Gem clip seen flat): one continuous wire, legs at 0, s, 2s, 3s. Drawn at 4x, scaled down. Ink, no shadow.
    k = 4; sp = 5.5 * u * k; sw = 2.2 * u * k; Hc = 60 * u * k; pad = sw
    cw, ch = round(3 * sp + 2 * pad), round(Hc + 2 * pad); clip = Image.new('RGBA', (cw, ch), (0, 0, 0, 0)); cd = ImageDraw.Draw(clip)
    X = lambda x: pad + x; Y = lambda y: pad + y
    pts = []
    def seg(x1, y1, x2, y2, n=40): pts.extend((X(x1 + (x2 - x1) * t / n), Y(y1 + (y2 - y1) * t / n)) for t in range(n + 1))
    def arc(cx, cy, r, a0, a1, n=60): pts.extend((X(cx + r * math.cos(math.radians(a0 + (a1 - a0) * t / n))), Y(cy + r * math.sin(math.radians(a0 + (a1 - a0) * t / n)))) for t in range(n + 1))
    seg(sp, Hc * 0.22, sp, Hc - 2.2 * sp)                 # start: inner free end, down
    arc(1.5 * sp, Hc - 2.2 * sp, 0.5 * sp, 180, 0)        # inner bottom turn (180 -> 0 through the bottom, y down)
    pts.reverse(); pts.reverse()
    seg(2 * sp, Hc - 2.2 * sp, 2 * sp, sp)                # up the third leg
    arc(sp, sp, sp, 0, -180)                              # top turn over to the left leg
    seg(0, sp, 0, Hc - 1.5 * sp)                          # down the outer left leg
    arc(1.5 * sp, Hc - 1.5 * sp, 1.5 * sp, 180, 0)        # outer bottom turn
    seg(3 * sp, Hc - 1.5 * sp, 3 * sp, Hc * 0.16)         # up the right leg to its free end
    cd.line(pts, fill=INK, width=round(sw), joint='curve')
    for x, y in (pts[0], pts[-1]): cd.ellipse((x - sw / 2, y - sw / 2, x + sw / 2, y + sw / 2), fill=INK)
    clip = clip.resize((cw // k, ch // k), Image.LANCZOS)
    im.alpha_composite(clip, (W - 34 * u, 2 * u))
    save(im.convert('RGB'), name)
clip_photo('c-team.png')
