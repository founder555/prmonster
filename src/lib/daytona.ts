/**
 * The agents' computer (Daytona). One long-lived sandbox labelled prmonster/agent-computer holds a headless
 * Chromium (Playwright) and Python. Agents use it to read JS-rendered pages, inspect submission forms, and run
 * small analyses. Commands go through the toolbox proxy with a per-sandbox preview token.
 * If the sandbox network cannot reach a site (Daytona's lower tiers restrict outbound traffic), the caller gets
 * { ok:false, blocked:true } and falls back to Exa Contents; nothing pretends a page was read.
 */
const API = "https://app.daytona.io/api";
const LABEL = { app: "prmonster", role: "agent-computer" };
const SNAPSHOT = "daytonaio/sandbox:0.11.0";

// Written into the sandbox once (base64), kept in sync with daytona/browse.py in the repo.
const BROWSE_PY = `import json, sys
from playwright.sync_api import sync_playwright
url = sys.argv[1]; maxc = int(sys.argv[2]) if len(sys.argv) > 2 else 12000
out = {"url": url, "ok": False}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        pg = b.new_page(user_agent="Mozilla/5.0 (compatible; PRmonsterResearch/1.0)")
        r = pg.goto(url, wait_until="domcontentloaded", timeout=25000)
        try: pg.wait_for_load_state("networkidle", timeout=6000)
        except Exception: pass
        out["status"] = r.status if r else None
        out["final_url"] = pg.url
        out["title"] = pg.title()
        out["text"] = pg.inner_text("body")[:maxc]
        out["links"] = pg.eval_on_selector_all("a[href]", "els => els.slice(0,120).map(e => ({t:(e.innerText||'').trim().slice(0,80), h:e.href}))")
        out["forms"] = pg.eval_on_selector_all("form", "fs => fs.slice(0,5).map(f => ({action:f.action, fields:[...f.querySelectorAll('input,textarea,select')].slice(0,20).map(i=>({name:i.name,type:i.type,label:(i.labels&&i.labels[0]?i.labels[0].innerText:i.placeholder||'').slice(0,60),required:i.required}))}))")
        out["ok"] = True
        b.close()
except Exception as e:
    out["error"] = str(e)[:300]
print(json.dumps(out))
`;

export interface BrowseResult { ok: boolean; blocked?: boolean; url: string; final_url?: string; status?: number; title?: string; text?: string; links?: { t: string; h: string }[]; forms?: unknown[]; error?: string }

/** Once the sandbox network refuses the open web in this isolate, skip straight to the crawler for a while. */
let webBlockedUntil = 0;
export class Daytona {
  private sandbox: { id: string; proxy: string; token: string } | null = null;
  constructor(private key: string) {}
  private async api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const r = await fetch(API + path, { ...init, headers: { authorization: `Bearer ${this.key}`, "content-type": "application/json", ...(init.headers ?? {}) } });
    if (!r.ok) throw new Error(`daytona_${r.status}:${(await r.text()).slice(0, 160)}`);
    return r.json() as Promise<T>;
  }
  /** Find or create the shared agent computer, start it if stopped, and install the browser on first use. */
  private async ensure() {
    if (this.sandbox) return this.sandbox;
    const list = await this.api<{ items?: any[] } | any[]>(`/sandbox?labels=${encodeURIComponent(JSON.stringify({ role: LABEL.role }))}`);
    const items: any[] = Array.isArray(list) ? list : list.items ?? [];
    let sb = items.find((s) => s.labels?.role === LABEL.role && s.labels?.app === LABEL.app && s.state !== "destroyed" && s.state !== "error");
    let fresh = false;
    if (!sb) { sb = await this.api<any>("/sandbox", { method: "POST", body: JSON.stringify({ snapshot: SNAPSHOT, labels: LABEL, autoStopInterval: 30, autoArchiveInterval: 10080 }) }); fresh = true; }
    if (sb.state !== "started") {
      await this.api(`/sandbox/${sb.id}/start`, { method: "POST" }).catch(() => null);
      for (let i = 0; i < 20; i++) { const s = await this.api<any>(`/sandbox/${sb.id}`); if (s.state === "started") { sb = s; break; } await new Promise((r) => setTimeout(r, 1500)); }
    }
    const pv = await this.api<{ token: string }>(`/sandbox/${sb.id}/ports/2280/preview-url`);
    const proxy = String(sb.toolboxProxyUrl ?? "https://proxy.app-eu.daytona.io/toolbox").replace(/\/$/, "");
    this.sandbox = { id: sb.id, proxy, token: pv.token };
    const ready = await this.exec("test -f ~/pm/browse.py && python3 -c 'import playwright' && echo yes", 20).catch(() => ({ exitCode: 1, result: "" }));
    if (fresh || !String(ready.result).includes("yes")) {
      await this.exec("pip install -q playwright && python3 -m playwright install --with-deps chromium >/dev/null 2>&1; echo done", 115);
    }
    const b64 = btoa(BROWSE_PY);
    await this.exec(`mkdir -p ~/pm && echo ${b64} | base64 -d > ~/pm/browse.py`, 20);
    return this.sandbox;
  }
  async exec(command: string, timeoutSec = 60): Promise<{ exitCode: number; result: string }> {
    const sb = this.sandbox ?? (await this.ensure());
    const r = await fetch(`${sb.proxy}/${sb.id}/process/execute`, { method: "POST",
      headers: { "x-daytona-preview-token": sb.token, "content-type": "application/json" },
      body: JSON.stringify({ command: `bash -lc ${shq(command)}`, timeout: timeoutSec }) });
    if (!r.ok) throw new Error(`daytona_exec_${r.status}`);
    return r.json() as Promise<{ exitCode: number; result: string }>;
  }
  async browse(url: string, maxChars = 10000): Promise<BrowseResult> {
    if (Date.now() < webBlockedUntil) return { ok: false, blocked: true, url, error: "agent computer network restricted (Daytona tier)" };
    try {
      await this.ensure();
      const r = await this.exec(`python3 ~/pm/browse.py ${shq(url)} ${maxChars}`, 55);
      const line = String(r.result).trim().split("\n").pop() ?? "{}";
      const out = JSON.parse(line) as BrowseResult;
      if (!out.ok && /ERR_CONNECTION_RESET|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_REFUSED|ERR_TIMED_OUT|ERR_TUNNEL/i.test(out.error ?? "")) { out.blocked = true; webBlockedUntil = Date.now() + 10 * 60_000; }
      return out;
    } catch (e) { return { ok: false, blocked: true, url, error: String(e).slice(0, 200) }; }
  }
  /** Runs a short Python analysis on data the agent already gathered. No network use is expected. */
  async python(code: string): Promise<{ ok: boolean; output: string }> {
    try {
      await this.ensure();
      const r = await this.exec(`mkdir -p ~/pm/run && echo ${btoa(unescape(encodeURIComponent(code)))} | base64 -d > ~/pm/run/a.py && cd ~/pm/run && timeout 40 python3 a.py 2>&1 | tail -c 4000`, 50);
      return { ok: r.exitCode === 0, output: String(r.result).slice(0, 4000) };
    } catch (e) { return { ok: false, output: String(e).slice(0, 300) }; }
  }
}
const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
