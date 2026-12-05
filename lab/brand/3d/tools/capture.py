"""Render stills / loop frames / GLB from lab/brand/3d/monster.html in headless Chromium.

Run from lab/brand/3d (needs: pip install playwright && playwright install chromium):
  python3 tools/capture.py still  --size 1024 --bg light --view front --t 0.5 --out x.png [--look 0,0.3] [--lids 64,-70]
  python3 tools/capture.py frames --size 512 --bg transparent --fps 30 --out frames/ [--start 0 --end 120]
  python3 tools/capture.py glb    --out monster.glb
"""
import argparse, base64, functools, http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    srv = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=HERE))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv.server_address[1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["still", "frames", "glb"])
    ap.add_argument("--size", type=int, default=512)
    ap.add_argument("--bg", default="light")
    ap.add_argument("--view", default="front")
    ap.add_argument("--shells", type=int, default=96)
    ap.add_argument("--t", type=float, default=0.0)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--end", type=int, default=-1)
    ap.add_argument("--look", default="")   # "x,y" radians
    ap.add_argument("--lids", default="")   # "top,bottom" degrees
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    port = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        pg = b.new_page(viewport={"width": a.size, "height": a.size}, device_scale_factor=1)
        pg.on("pageerror", lambda e: print("[pageerror]", e, file=sys.stderr))
        pg.on("console", lambda m: m.type == "error" and print("[console]", m.text, file=sys.stderr))
        pg.goto(f"http://127.0.0.1:{port}/monster.html?capture=1&size={a.size}&bg={a.bg}&view={a.view}&shells={a.shells}")
        pg.wait_for_function("window.monsterReady === true", timeout=120000)

        def grab(path):
            data = pg.evaluate("() => document.getElementById('stage').toDataURL('image/png')")
            with open(path, "wb") as f:
                f.write(base64.b64decode(data.split(",", 1)[1]))

        if a.mode == "still":
            pg.evaluate(f"window.renderAt({a.t})")
            js = []
            if a.look:
                x, y = (float(v) for v in a.look.split(","))
                js.append(f"window.monster3d.eyeBall.rotation.set({-y}, {x}, 0)")
            if a.lids:
                t_, b_ = (float(v) for v in a.lids.split(","))
                js.append(f"window.monster3d.setLids({t_}, {b_})")
            if js:
                pg.evaluate("() => {" + ";".join(js) + "; window.renderOnly(); }")
            grab(a.out)
        elif a.mode == "frames":
            os.makedirs(a.out, exist_ok=True)
            n = int(round(4.0 * a.fps))
            end = n if a.end < 0 else min(a.end, n)
            for i in range(a.start, end):
                if os.path.exists(os.path.join(a.out, f"f{i:04d}.png")):
                    continue  # resume: chunks can be re-run until the loop is complete
                pg.evaluate(f"window.renderAt({i / a.fps})")
                grab(os.path.join(a.out, f"f{i:04d}.png"))
        else:
            data = pg.evaluate("window.exportGLB()")
            with open(a.out, "wb") as f:
                f.write(base64.b64decode(data))
        b.close()


if __name__ == "__main__":
    main()
