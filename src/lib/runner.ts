/**
 * VPS browser: browserless (ghcr.io/browserless/chromium, pinned in vps/docker-compose.yml) on our own Alibaba ECS box
 * behind Caddy (automatic HTTPS + HTTP Basic auth whose password is RUNNER_TOKEN). This file is only a thin, typed client
 * for browserless's REST API (/function, /content, /screenshot) plus a URL guard; the browser, queue, concurrency
 * limits and timeouts are browserless's own. Server setup: vps/README.md.
 *
 * Off unless RUNNER_ENABLED="true" AND RUNNER_URL AND RUNNER_TOKEN are set. Callers treat it as one more browser in the
 * chains they already have (social.ts Source "vps_browser", the runtime browse tool, the verifier's Renderer) and fall
 * back to Cloudflare Browser Rendering / Daytona / Exa when it is off or fails.
 *
 * SSRF: publicUrl() refuses non-http(s) URLs, credentials, odd ports, localhost/internal names and private or reserved IP
 * literals before any call; answers whose page came from a private address are discarded; and on the box an iptables
 * DOCKER-USER rule rejects every container connection to private, link-local and metadata ranges (vps/egress.sh).
 */
import type { BrowseResult } from "./daytona";

export interface RunnerEnv { RUNNER_ENABLED?: string; RUNNER_URL?: string; RUNNER_TOKEN?: string }
export type RunnerErrorKind = "off" | "blocked_url" | "auth" | "busy" | "timeout" | "http" | "network" | "bad_answer";
export class RunnerError extends Error {
  constructor(public kind: RunnerErrorKind, message: string, public status: number | null = null) { super(`runner_${kind}: ${message}`.slice(0, 300)); this.name = "RunnerError"; }
}
export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export const runnerOn = (env: RunnerEnv | null | undefined): boolean =>
  !!env && env.RUNNER_ENABLED === "true" && !!env.RUNNER_URL && !!env.RUNNER_TOKEN;

// ---------- URL guard ----------
function v4num(ip: string): number | null {
  const p = ip.split("."); if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) return null;
  return p.reduce((a, x) => a * 256 + Number(x), 0);
}
const V4_BLOCKED: [number, number][] = ([
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as [string, number][]).map(([b, n]) => [v4num(b)!, n]);
/** True for loopback, private, link-local, CGNAT (incl. cloud metadata 100.100.100.200), documentation, multicast and reserved addresses. */
export function privateIp(ip: string): boolean {
  const x = ip.trim().replace(/^\[|\]$/g, "").toLowerCase();
  const n = v4num(x);
  if (n !== null) return V4_BLOCKED.some(([b, bits]) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(b / 2 ** (32 - bits)));
  if (!x.includes(":")) return false;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x); if (mapped) return privateIp(mapped[1]);
  return x === "::" || x === "::1" || /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || /^ff/.test(x) || x.startsWith("2001:db8") || x.startsWith("64:ff9b") || x.startsWith("::");
}
const BAD_HOST = /^(localhost|metadata|metadata\.google\.internal)$|\.(localhost|local|internal|intranet|lan|home\.arpa)$/i;
const OK_PORTS = new Set(["", "80", "443", "8080", "8443"]);
/** Why a URL must not be opened by the VPS browser, or null when it may. Hostnames are checked again on the box at connect time. */
export function publicUrl(raw: string): string | null {
  let u: URL; try { u = new URL(raw); } catch { return "bad_url"; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return "bad_scheme";
  if (u.username || u.password) return "credentials_in_url";
  if (!OK_PORTS.has(u.port)) return "port_not_allowed";
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (!host || BAD_HOST.test(host)) return "internal_host";
  if (/^\d+$/.test(host) || /^0x/i.test(host)) return "numeric_host";            // 2130706433, 0x7f000001
  if ((v4num(host) !== null || host.includes(":")) && privateIp(host)) return "private_ip";
  return null;
}

// ---------- transport ----------
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
async function call(env: Required<RunnerEnv>, path: string, body: unknown, ms: number, fetcher: Fetcher): Promise<Response> {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), ms);
  let r: Response;
  try {
    r = await fetcher(`${env.RUNNER_URL.replace(/\/+$/, "")}${path}`, { method: "POST", signal: ctl.signal,
      headers: { authorization: `Basic ${b64(`prm:${env.RUNNER_TOKEN}`)}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch (e) {
    throw ctl.signal.aborted ? new RunnerError("timeout", `no answer in ${ms} ms`) : new RunnerError("network", String(e));
  } finally { clearTimeout(timer); }
  if (r.ok) return r;
  const detail = (await r.text().catch(() => "")).slice(0, 200);
  if (r.status === 401 || r.status === 403) throw new RunnerError("auth", `HTTP ${r.status}`, r.status);
  if (r.status === 429 || r.status === 503) throw new RunnerError("busy", `HTTP ${r.status} ${detail}`, r.status);
  if (r.status === 408 || r.status === 504) throw new RunnerError("timeout", `HTTP ${r.status} ${detail}`, r.status);
  throw new RunnerError("http", `HTTP ${r.status} ${detail}`, r.status);
}
const guard = (url: string) => { const why = publicUrl(url); if (why) throw new RunnerError("blocked_url", why); };
const fromPrivate = (ip: string | null | undefined) => !!ip && privateIp(ip);

// ---------- the in-browser read (browserless /function, puppeteer page) ----------
/** Runs inside browserless. Same fields as daytona/browse.py: title, visible text, links {t,h}, forms, plus page metadata. */
export const READ_FN = `export default async function ({ page, context }) {
  const resp = await page.goto(context.url, { waitUntil: context.waitUntil, timeout: context.timeout }).catch((e) => ({ navError: String(e).slice(0, 200) }));
  if (context.settle) await new Promise((r) => setTimeout(r, context.settle));
  const got = await page.evaluate((maxChars) => {
    const clean = (t) => String(t || "").replace(/\\s+/g, " ").trim();
    const links = Array.from(document.querySelectorAll("a[href]")).slice(0, 200).map((a) => ({ t: clean(a.innerText).slice(0, 80), h: a.href })).filter((l) => /^https?:/.test(l.h));
    const forms = Array.from(document.forms).slice(0, 5).map((f) => ({ action: f.action, method: f.method, fields: Array.from(f.elements).slice(0, 40).map((el) => ({ tag: el.tagName.toLowerCase(), type: el.type || "", name: el.name || "", label: clean((el.labels && el.labels[0] && el.labels[0].innerText) || el.placeholder || el.getAttribute("aria-label") || "").slice(0, 80) })) }));
    const meta = {}; for (const e of document.querySelectorAll("meta[property],meta[name]")) { const k = (e.getAttribute("property") || e.getAttribute("name") || "").toLowerCase(); if (k && !meta[k] && /^(og:|twitter:|al:|description)/.test(k)) meta[k] = e.getAttribute("content") || ""; }
    const c = document.querySelector('link[rel="canonical"]'); if (c) meta.canonical = c.href;
    return { title: document.title || "", text: (document.body ? document.body.innerText : "").slice(0, maxChars), links, forms, meta };
  }, context.maxChars).catch((e) => ({ title: "", text: "", links: [], forms: [], meta: {}, evalError: String(e).slice(0, 200) }));
  const ok = !!resp && !resp.navError;
  return { url: context.url, final_url: page.url(), status: ok ? resp.status() : null, ip: ok && resp.remoteAddress ? (resp.remoteAddress().ip || null) : null, error: resp && resp.navError ? resp.navError : (got.evalError || null), ...got };
}`;

export interface VpsRead extends BrowseResult { meta?: Record<string, string> }
export interface ContentResult { status: number | null; final_url: string | null; html: string }
export interface ShotResult { bytes: Uint8Array; type: string; status: number | null; final_url: string | null }
type Wait = "load" | "domcontentloaded" | "networkidle2";

/** The VPS browser. browse() has the same shape and failure contract as Daytona.browse(): it never throws. */
export class VpsBrowser {
  constructor(private env: RunnerEnv, private fetcher: Fetcher = (i, o) => fetch(i, o), private timeoutMs = 30_000) {}
  get on(): boolean { return runnerOn(this.env); }

  async browse(url: string, maxChars = 10000, opts: { waitUntil?: Wait; settleMs?: number } = {}): Promise<VpsRead> {
    try { return await this.read(url, maxChars, opts); }
    catch (e) {
      const err = e instanceof RunnerError ? e : new RunnerError("network", String(e));
      return { ok: false, blocked: err.kind === "blocked_url", url, error: err.message };
    }
  }

  /** Like browse() but throws RunnerError, for callers that want the reason. */
  async read(url: string, maxChars = 10000, opts: { waitUntil?: Wait; settleMs?: number } = {}): Promise<VpsRead> {
    const env = this.need(); guard(url);
    const r = await call(env, "/function", { code: READ_FN, context: { url, maxChars, waitUntil: opts.waitUntil ?? "domcontentloaded", timeout: this.timeoutMs, settle: opts.settleMs ?? 2000 } }, this.timeoutMs + 20_000, this.fetcher);
    const raw = (await r.json().catch(() => null)) as any;
    const d = raw && typeof raw === "object" && raw.data && typeof raw.data === "object" && !("final_url" in raw) ? raw.data : raw; // tolerate a {data, type} wrapper
    if (!d || typeof d !== "object" || typeof d.final_url !== "string") throw new RunnerError("bad_answer", "function returned no page");
    if (fromPrivate(d.ip) || publicUrl(d.final_url)) throw new RunnerError("blocked_url", "page resolved to a private address");
    const text = String(d.text ?? "");
    return { ok: !d.error || text.length > 0, url, final_url: d.final_url, status: typeof d.status === "number" ? d.status : undefined, title: String(d.title ?? ""), text,
      links: Array.isArray(d.links) ? d.links : [], forms: Array.isArray(d.forms) ? d.forms : [], meta: d.meta && typeof d.meta === "object" ? d.meta : {}, error: d.error ?? undefined };
  }

  /** Rendered HTML (browserless /content). Throws RunnerError. */
  async content(url: string, waitUntil: Wait = "networkidle2"): Promise<ContentResult> {
    const env = this.need(); guard(url);
    const r = await call(env, "/content", { url, gotoOptions: { waitUntil, timeout: this.timeoutMs }, bestAttempt: true }, this.timeoutMs + 20_000, this.fetcher);
    if (fromPrivate(r.headers.get("x-response-ip"))) throw new RunnerError("blocked_url", "page resolved to a private address");
    const st = Number(r.headers.get("x-response-code") ?? ""); const fin = r.headers.get("x-response-url");
    return { status: Number.isFinite(st) && st > 0 ? st : null, final_url: fin || null, html: await r.text() };
  }

  /** Screenshot (browserless /screenshot). Throws RunnerError. */
  async screenshot(url: string, o: { fullPage?: boolean; type?: "png" | "jpeg"; quality?: number } = {}): Promise<ShotResult> {
    const env = this.need(); guard(url); const type = o.type ?? "jpeg";
    const r = await call(env, "/screenshot", { url, gotoOptions: { waitUntil: "load", timeout: this.timeoutMs }, bestAttempt: true,
      options: { type, fullPage: o.fullPage ?? false, ...(type === "jpeg" ? { quality: o.quality ?? 80 } : {}) } }, this.timeoutMs + 20_000, this.fetcher);
    if (fromPrivate(r.headers.get("x-response-ip"))) throw new RunnerError("blocked_url", "page resolved to a private address");
    const st = Number(r.headers.get("x-response-code") ?? "");
    return { bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get("content-type") ?? `image/${type}`, status: Number.isFinite(st) && st > 0 ? st : null, final_url: r.headers.get("x-response-url") || null };
  }

  /** GET /health on the box (browserless /pressure through Caddy; no token needed). Never throws. */
  async health(): Promise<{ ok: boolean; status?: number; pressure?: unknown; error?: string }> {
    if (!this.env.RUNNER_URL) return { ok: false, error: "no RUNNER_URL" };
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
    try { const r = await this.fetcher(`${this.env.RUNNER_URL.replace(/\/+$/, "")}/health`, { signal: ctl.signal }); const j = await r.json().catch(() => null); return { ok: r.ok, status: r.status, pressure: (j as any)?.pressure ?? j }; }
    catch (e) { return { ok: false, error: String(e).slice(0, 200) }; } finally { clearTimeout(t); }
  }

  private need(): Required<RunnerEnv> { if (!runnerOn(this.env)) throw new RunnerError("off", "RUNNER_ENABLED / RUNNER_URL / RUNNER_TOKEN not set"); return this.env as Required<RunnerEnv>; }
}
