import json, http.server
PAGES = {"https://adaexample.dev": "Ada Example builds open-source climate data tools. Ada Example leads the Rivermap project mapping flood risk for small towns. Find me at https://github.com/adaexample and https://linkedin.com/in/adaexample"}
def res(url, title, hl, text=None, date="2026-10-01T00:00:00Z"):
    return {"url": url, "title": title, "publishedDate": date, "highlights": hl, "text": text or " ".join(hl)}
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        if self.path == "/contents":
            out = [res(u, "Ada Example", [PAGES.get(u, "")], PAGES.get(u, "")) for u in body["urls"]]
        else:
            out = [res("https://news.example.org/climate/ada-example-rivermap-flood-maps-2026", "Rivermap helps towns see flood risk", ["Rivermap, built by Ada Example, gives small towns street-level flood maps for free."]),
                   res("https://syndicate.example.net/feed/ada-example-rivermap-flood-maps-2026", "Rivermap (syndicated)", ["Rivermap, built by Ada Example, gives small towns street-level flood maps for free."]),
                   res("https://pod.example.com/guests", "Climate Tech Pod: be a guest", ["We invite builders of climate tools to apply as podcast guests."])]
        b = json.dumps({"results": out, "requestId": "mock", "costDollars": {"total": 0.005}}).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", 8899), H).serve_forever()
