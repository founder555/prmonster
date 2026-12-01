# Local preview for the lab pages: /app-brief, /review-1..3 from this folder; /a/* proxied from live prmonster (logo, favicons).
import http.server, pathlib, urllib.request, os, sys
R = pathlib.Path(__file__).parent
PAGES = {'today': 'today.html', 'app-brief': 'app-brief.html', 'review': 'review.html', 'review-1': 'review-1.html', 'review-2': 'review-2.html', 'review-3': 'review-3.html'}
CACHE = R / '.acache'; CACHE.mkdir(exist_ok=True)
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split('?')[0].split('#')[0].strip('/')
        if p.startswith('a/'):
            f = CACHE / p.replace('/', '_')
            if not f.exists():
                try: f.write_bytes(urllib.request.urlopen(urllib.request.Request('https://prmonster.stauniverse.tech/' + p, headers={'user-agent': 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/124 Safari/537.36'}), timeout=20).read())
                except Exception as e: self.send_response(502); self.end_headers(); return
            ct = 'image/webp' if p.endswith('.webp') else 'image/png' if p.endswith('.png') else 'application/octet-stream'
            self.send_response(200); self.send_header('content-type', ct); self.end_headers(); self.wfile.write(f.read_bytes()); return
        if p in PAGES and (R / PAGES[p]).exists():
            b = (R / PAGES[p]).read_bytes(); self.send_response(200); self.send_header('content-type', 'text/html;charset=utf-8'); self.end_headers(); self.wfile.write(b); return
        self.send_response(404); self.end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8765), H).serve_forever()
