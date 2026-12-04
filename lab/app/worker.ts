/**
 * LAB ONLY: the real PRmonster app (src/index.ts, this branch) running on prmonster-lab as a preview version, with every
 * outside service replaced in-process so nothing reaches production (Sam 2026-12-04: lab first, no prod writes):
 *   - Supabase (PostgREST + Auth)  -> an in-memory copy of one owner's rows (lab/app/fixture.json, a read-only snapshot)
 *   - Stripe                       -> a test double with a lab checkout page (test card 4242 shown, no charge, no Stripe call)
 *   - Resend                       -> the lab outbox (/lab/outbox): sign-in links land there instead of an inbox
 *   - Inngest                      -> events dropped
 *   - anything else                -> refused (503), so a missed path fails loudly instead of calling out
 * State lives in the isolate's memory (a reset or a new isolate starts from the snapshot). Stripe sessions, subscriptions
 * and auth tokens are encoded in their ids, so they survive an isolate change. Lab routes: /lab, /lab/outbox, /lab/reset.
 */
import app from "../../src/index";
import FIXTURE from "./fixture.json";

type Obj = Record<string, any>;
const DB_HOST = "lab-db.prmonster.invalid";
const LAB_ENV: Obj = {
  SUPABASE_URL: `https://${DB_HOST}`, SUPABASE_SERVICE_ROLE_KEY: "lab-service-role", BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "sk_test_lab",
  RESEND_API_KEY: "re_lab", APP_APPROVALS_ENABLED: "true", PITCH_DESK_ENABLED: "true", SUBMISSION_DESK_ENABLED: "true", SUBMISSIONS_LIVE: "false",
  INNGEST_EVENT_KEY: "lab", INNGEST_SIGNING_KEY: "signkey-test-00", FIRM_DEFAULT: "true",
};
const F = FIXTURE as Obj;
const OWNER = F.user as { id: string; email: string };
const SCAN = F.scans[0]?.id as string;
const uuid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();

// ---------------------------------------------------------------- in-memory database (PostgREST subset)
let T: Record<string, Obj[]> = {};
function reset(paid = false) {
  T = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(F).filter(([k]) => k !== "user"))));
  if (!paid) { T.subscriptions = []; for (const s of T.subjects) s.active_scan_id = null; } // the payment is what anchors the subject
  T.audit_log = []; T.billing_events = [];
}
reset();
const outbox: { to: string; subject: string; html: string; text: string; at: string }[] = [];

function splitTop(s: string): string[] { const out: string[] = []; let d = 0, cur = "";
  for (const ch of s) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { out.push(cur); cur = ""; } else cur += ch; }
  if (cur) out.push(cur); return out; }
const unq = (v: string) => decodeURIComponent(v).replace(/^"|"$/g, "");
function test(r: Obj, k: string, rest: string): boolean {
  const neg = rest.startsWith("not."); const body = neg ? rest.slice(4) : rest; const d = body.indexOf(".");
  const op = body.slice(0, d), v = body.slice(d + 1), x = r[k];
  let t: boolean;
  switch (op) {
    case "eq": t = String(x) === unq(v); break; case "neq": t = String(x) !== unq(v); break;
    case "gt": t = String(x) > unq(v); break; case "gte": t = String(x) >= unq(v); break;
    case "lt": t = String(x) < unq(v); break; case "lte": t = String(x) <= unq(v); break;
    case "in": t = splitTop(v.replace(/^\(|\)$/g, "")).map(unq).includes(String(x)); break;
    case "is": t = v === "null" ? x == null : v === "true" ? x === true : v === "false" ? x === false : true; break;
    case "like": case "ilike": { const re = new RegExp("^" + unq(v).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/%/g, ".*") + "$", op === "ilike" ? "i" : ""); t = re.test(String(x ?? "")); break; }
    default: t = true;
  }
  return neg ? !t : t;
}
const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function filterRows(rows: Obj[], params: URLSearchParams) {
  return rows.filter((r) => { for (const [k, v] of params) { if (RESERVED.has(k)) continue; if (k === "or" || k === "and") continue; if (!test(r, k, v)) return false; } return true; });
}
function project(r: Obj, sel: string | null) {
  if (!sel || sel === "*") return { ...r };
  const o: Obj = {};
  for (const it of splitTop(sel)) {
    const s = it.trim(); if (!s) continue; if (s === "*") { Object.assign(o, r); continue; }
    const m = /^(?:([a-z_]+):)?([a-z_]+)(?:!([a-z_]+))?(?:\((.*)\))?$/.exec(s); if (!m) continue;
    const [, alias, col, , inner] = m; const key = alias ?? col; let val = r[col];
    if (inner != null && val && typeof val === "object" && !Array.isArray(val) && inner !== "*") { const sub: Obj = {}; for (const c of splitTop(inner)) { const cc = c.trim(); if (cc in val) sub[cc] = val[cc]; } val = sub; }
    o[key] = val === undefined ? null : val;
  }
  return o;
}
function orderRows(rows: Obj[], ord: string | null) {
  if (!ord) return rows;
  const keys = ord.split(",").map((x) => { const [c, dir] = x.split("."); return { c, desc: dir === "desc" }; });
  return [...rows].sort((a, b) => { for (const k of keys) { const x = a[k.c], y = b[k.c]; if (x === y) continue; if (x == null) return 1; if (y == null) return -1;
    const cmp = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y)); if (cmp) return k.desc ? -cmp : cmp; } return 0; });
}
async function sha256(s: string) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
/** The DB triggers the app relies on in these flows: outreach body_hash (and a changed body clears its approval and stales its card). */
async function triggers(t: string, r: Obj, old?: Obj) {
  if (t === "outreach") {
    r.body_hash = await sha256(`${r.subject_line ?? ""}\n${r.body ?? ""}\n${r.destination ?? ""}\n${r.recipient_hash ?? ""}`);
    if (old && old.body_hash !== r.body_hash) {
      r.approved_hash = null; r.approved_at = null; if (r.state === "approved") r.state = "awaiting_approval";
      for (const a of T.approvals ?? []) if (a.kind === "outreach" && a.ref_id === r.id && a.state === "pending" && a.payload_hash !== r.body_hash) { a.state = "stale"; a.reason = "content changed after it was shown"; }
    }
  }
  if (t === "approvals") { r.state ??= "pending"; r.requested_at ??= nowIso(); }
}
const json = (o: unknown, status = 200, h: Obj = {}) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", ...h } });

async function rpc(fn: string, a: Obj) {
  switch (fn) {
    case "anchor_subject": {
      const s = T.scans.find((x) => x.id === a.p_scan); if (!s || s.owner_user_id !== a.p_user) return json({ code: "PM403", message: "scan not owned by user" }, 400);
      const sj = T.subjects.find((x) => x.id === s.subject_id); if (!sj) return json({ code: "PM404", message: "no subject" }, 400);
      sj.active_scan_id = s.id; return json([{ subject_id: sj.id, active_scan_id: s.id }]);
    }
    case "append_subject_event": {
      const seq = Math.max(0, ...T.subject_events.filter((e) => e.subject_id === a.p_subject).map((e) => e.seq)) + 1;
      T.subject_events.push({ id: uuid(), subject_id: a.p_subject, seq, kind: a.p_kind, actor: a.p_actor, message: a.p_message, refs: a.p_refs ?? {}, customer_visible: a.p_visible !== false, created_at: nowIso() });
      return json(seq);
    }
    case "scans_for_user": return json(T.scans.filter((s) => s.owner_user_id === a.p_user).map((s) => ({ id: s.id, input_raw: s.input_raw, state: s.state, created_at: s.created_at })));
    case "scan_by_token": return json([]);
    case "append_scan_event": return json(0);
    default: return json(null);
  }
}

async function postgrest(req: Request, url: URL) {
  const path = url.pathname.replace(/^\/rest\/v1\//, "");
  if (path.startsWith("rpc/")) return rpc(path.slice(4), await req.json().catch(() => ({})) as Obj);
  const t = path; const rows = (T[t] ??= []); const p = url.searchParams;
  if (req.method === "GET") {
    let out = orderRows(filterRows(rows, p), p.get("order"));
    const total = out.length;
    const range = req.headers.get("range"); let from = Number(p.get("offset") ?? 0), to = Infinity;
    if (range) { const [a, b] = range.split("-").map(Number); from = a; to = b; }
    const lim = p.get("limit"); out = out.slice(from, lim ? from + Number(lim) : to === Infinity ? undefined : to + 1);
    return json(out.map((r) => project(r, p.get("select"))), 200, { "content-range": `${from}-${from + Math.max(0, out.length - 1)}/${total}` });
  }
  if (req.method === "POST") {
    const body = await req.json() as Obj | Obj[]; const list = Array.isArray(body) ? body : [body]; const on = p.get("on_conflict");
    const ignore = (req.headers.get("prefer") ?? "").includes("ignore-duplicates"); const res: Obj[] = [];
    for (const b of list) {
      const hit = on ? rows.find((r) => on.split(",").every((k) => r[k] === b[k])) : t === "billing_events" ? rows.find((r) => r.id === b.id) : null;
      if (hit && !on) return json({ code: "23505", message: "duplicate key" }, 409);
      if (hit) { if (!ignore) { const old = { ...hit }; Object.assign(hit, b); await triggers(t, hit, old); } res.push({ ...hit }); continue; }
      if (t === "approvals" && rows.some((r) => r.kind === b.kind && r.ref_id === b.ref_id && r.state === "pending")) return json({ code: "23505", message: "one pending card per item" }, 409);
      const r: Obj = { id: uuid(), created_at: nowIso(), ...b }; await triggers(t, r); rows.push(r); res.push({ ...r });
    }
    return json(res, 201);
  }
  if (req.method === "PATCH") {
    const patch = await req.json() as Obj; const res: Obj[] = [];
    for (const r of filterRows(rows, p)) { const old = { ...r }; Object.assign(r, patch, { updated_at: nowIso() }); await triggers(t, r, old); res.push({ ...r }); }
    return json(res);
  }
  if (req.method === "DELETE") { const kill = new Set(filterRows(rows, p)); T[t] = rows.filter((r) => !kill.has(r)); return new Response(null, { status: 204 }); }
  return json({ message: "method" }, 405);
}

// ---------------------------------------------------------------- auth (tokens carry the user; nothing to store)
const b64u = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
const tokenFor = (u: { id: string; email: string }) => "lab_" + b64u(JSON.stringify({ sub: u.id, email: u.email }));
const userOf = (tok: string | null | undefined): { id: string; email: string } | null => {
  if (!tok?.startsWith("lab_")) return null; try { const j = JSON.parse(unb64u(tok.slice(4))); return j.sub ? { id: j.sub, email: j.email } : null; } catch { return null; } };
async function userForEmail(email: string) { const e = email.toLowerCase(); return e === OWNER.email ? OWNER : { id: (await sha256(e)).replace(/^(.{8})(.{4})(.{3})(.{3})(.{12}).*$/, "$1-$2-4$3-8$4-$5"), email: e }; }
const session = (u: { id: string; email: string }) => `access_token=${tokenFor(u)}&refresh_token=${tokenFor(u)}&expires_in=3600&token_type=bearer&type=magiclink`;

async function auth(req: Request, url: URL) {
  const p = url.pathname.replace(/^\/auth\/v1/, "");
  if (p === "/user") { const u = userOf(req.headers.get("authorization")?.replace(/^Bearer /, "")); return u ? json({ id: u.id, email: u.email }) : json({ message: "invalid" }, 401); }
  if (p === "/token") { const b = await req.json() as Obj; const u = userOf(b.refresh_token); return u ? json({ access_token: tokenFor(u), refresh_token: tokenFor(u), expires_in: 3600 }) : json({ message: "invalid" }, 400); }
  if (p === "/admin/generate_link") { const b = await req.json() as Obj; const u = await userForEmail(String(b.email)); const to = String(b.redirect_to ?? b.options?.redirect_to);
    return json({ action_link: `${to}#${session(u)}`, properties: { action_link: `${to}#${session(u)}` } }); }
  if (p.startsWith("/admin/users/")) { const id = decodeURIComponent(p.slice(13)); return id === OWNER.id ? json({ id, email: OWNER.email }) : json({ message: "not found" }, 404); }
  if (p === "/admin/users" || p === "/otp") return json({});
  return json({ message: "lab auth: unknown path" }, 404);
}

// ---------------------------------------------------------------- Stripe test double (state in the ids)
// session id: cs_test_lab + state (o open, c complete, l complete but the subscription reports incomplete for 10 s)
//             + plan (s/p) + user 32 hex + scan 32 hex (0s = none) + time base36
const hex = (u: string | null | undefined) => (u ?? "").replace(/-/g, "").padEnd(32, "0").slice(0, 32);
const unhex = (h: string) => (/^0+$/.test(h) ? null : `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`);
const sessId = (st: string, plan: string, user: string, scan: string | null, t = Date.now()) => `cs_test_lab${st}${plan[0]}${hex(user)}${hex(scan)}${t.toString(36)}`;
function decodeSess(id: string) { const m = /^(?:cs_test_lab|sub_lab)([ocl])([sp])([0-9a-f]{32})([0-9a-f]{32})([0-9a-z]+)$/.exec(id); if (!m) return null;
  return { st: m[1], plan: m[2] === "p" ? "pro" : "starter", user: unhex(m[3])!, scan: unhex(m[4]), t: parseInt(m[5], 36), tail: id.replace(/^(cs_test_lab|sub_lab)/, "") }; }
const LOOKUP: Obj = { starter: ["prmonster_starter_monthly", 2500], pro: ["prmonster_pro_monthly", 10000] };
function parseForm(b: string): Obj { const out: Obj = {};
  for (const [k, v] of new URLSearchParams(b)) { const path = k.replace(/\]/g, "").split("["); let o = out;
    path.forEach((q, i) => { const last = i === path.length - 1; const key: any = /^\d+$/.test(q) ? Number(q) : q; if (last) o[key] = v; else { if (o[key] == null) o[key] = /^\d+$/.test(path[i + 1]) ? [] : {}; o = o[key]; } }); }
  return out; }
const list = (data: Obj[]) => ({ object: "list", data, has_more: false, url: "/v1/x" });
const subObj = (d: NonNullable<ReturnType<typeof decodeSess>>) => ({ id: `sub_lab${d.tail}`, object: "subscription", customer: `cus_lab${hex(d.user)}`,
  status: d.st === "l" && Date.now() - d.t < 10_000 ? "incomplete" : "active", cancel_at_period_end: false, metadata: { user_id: d.user, plan: d.plan },
  items: { object: "list", data: [{ id: "si_lab", current_period_end: Math.floor(d.t / 1000) + 30 * 86400, price: { id: `price_lab_${d.plan}`, lookup_key: LOOKUP[d.plan][0] } }] } });
async function stripe(req: Request, url: URL, origin: string) {
  const p = url.pathname; const body = req.method === "POST" ? parseForm(await req.text()) : {}; const q = parseForm(url.search.slice(1));
  if (p === "/v1/prices") { const keys: string[] = Object.values(q.lookup_keys ?? {});
    return json(list(Object.entries(LOOKUP).filter(([, v]) => keys.includes(v[0])).map(([plan, v]) => ({ id: `price_lab_${plan}`, object: "price", active: true, currency: "usd", unit_amount: v[1], lookup_key: v[0], recurring: { interval: "month" } })))); }
  if (p === "/v1/customers" && req.method === "GET") return json(list([]));
  if (p === "/v1/customers") return json({ id: `cus_lab${hex(body.metadata?.user_id)}`, object: "customer", email: body.email, metadata: body.metadata ?? {} });
  if (p === "/v1/checkout/sessions" && req.method === "POST") {
    const id = sessId("o", body.metadata?.plan ?? "starter", body.client_reference_id, body.metadata?.scan_id ?? null);
    const back = new URL(body.success_url).origin;
    return json({ id, object: "checkout.session", url: `${back}/lab/stripe/checkout/${id}?ok=${encodeURIComponent(body.success_url)}&no=${encodeURIComponent(body.cancel_url)}`, ...body }); }
  let m = /^\/v1\/checkout\/sessions\/(.+)$/.exec(p);
  if (m) { const d = decodeSess(m[1]); if (!d) return json({ error: { message: "No such checkout.session" } }, 404);
    return json({ id: m[1], object: "checkout.session", mode: "subscription", status: d.st === "o" ? "open" : "complete", payment_status: d.st === "o" ? "unpaid" : "paid",
      client_reference_id: d.user, subscription: d.st === "o" ? null : `sub_lab${d.tail}`, metadata: { user_id: d.user, plan: d.plan, ...(d.scan ? { scan_id: d.scan } : {}) },
      customer_details: { email: d.user === OWNER.id ? OWNER.email : null } }); }
  m = /^\/v1\/subscriptions\/(.+)$/.exec(p);
  if (m) { const d = decodeSess(m[1]); return d ? json(subObj(d)) : json({ error: { message: "No such subscription" } }, 404); }
  if (p === "/v1/billing_portal/sessions") return json({ id: "bps_lab", object: "billing_portal.session", url: `${origin}/lab` });
  return json({ error: { message: `lab stripe: ${req.method} ${p} not in the lab` } }, 404);
}

// ---------------------------------------------------------------- outbound fetch: only the doubles above
let ORIGIN = "https://prmonster-lab.invalid";
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = new Request(input as any, init); const url = new URL(req.url);
  if (url.hostname === DB_HOST) return url.pathname.startsWith("/auth/v1") ? auth(req, url) : postgrest(req, url);
  if (url.hostname === "api.stripe.com") return stripe(req, url, ORIGIN);
  if (url.hostname === "api.resend.com") { const b = await req.json() as Obj; outbox.unshift({ to: [].concat(b.to).join(", "), subject: b.subject, html: b.html, text: b.text, at: nowIso() }); outbox.length = Math.min(outbox.length, 20); return json({ id: uuid() }); }
  if (/(^|\.)inngest\.com$|(^|\.)inn\.gs$/.test(url.hostname)) return json({ ids: [], status: 200 });
  void realFetch;
  return new Response(JSON.stringify({ error: `lab: outbound call to ${url.hostname} refused` }), { status: 503, headers: { "content-type": "application/json" } });
}) as typeof fetch;

// ---------------------------------------------------------------- lab pages (not customer copy; plain, no dashes)
const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const page = (title: string, body: string) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${E(title)} · PRmonster lab</title>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600&display=swap" rel="stylesheet"><style>body{margin:0;font:16px/1.55 "Plus Jakarta Sans",system-ui,sans-serif;color:#111;background:#fff}main{max-width:640px;margin:0 auto;padding:48px 24px}
h1{font-size:30px;font-weight:600;letter-spacing:-.02em;margin:0}h1 .k{color:#E8201B}p{color:#3a3a3a}.m{color:#6b6b6b;font-size:14px}a{color:#111}.btn{display:inline-flex;align-items:center;justify-content:center;height:48px;padding:0 24px;border-radius:999px;background:#E8201B;color:#fff;font-weight:600;text-decoration:none;border:0;font:inherit;font-weight:600;cursor:pointer}
.ghost{background:#fff;color:#111;border:1px solid #ddd}.row{display:flex;gap:12px;flex-wrap:wrap;margin-top:24px}.card{border:1px solid #ececec;border-radius:16px;padding:20px 24px;margin-top:24px}.tag{display:inline-block;font-size:12px;font-weight:600;color:#c91913;margin-bottom:8px}
input{font:inherit;height:44px;border:1px solid #ddd;border-radius:10px;padding:0 12px;width:100%;box-sizing:border-box;margin-top:6px}label{display:block;margin-top:14px;font-size:14px;color:#6b6b6b}li{margin:6px 0}</style></head><body><main>${body}</main></body></html>`,
  { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
const cookie = (name: string, v: string, max: number) => `${name}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${max}`;

async function lab(req: Request, url: URL): Promise<Response | null> {
  const p = url.pathname;
  if (p === "/" || p === "/lab") return page("App lab", `<span class="tag">Lab</span><h1>PRmonster app lab<span class="k">.</span></h1>
<p>The real app code of branch feat/app-build, with a copy of one owner's rows in memory. Stripe, email and the database are lab doubles: nothing reaches production and nothing is charged.</p>
<div class="card"><p class="m">Try the paying path</p><ol><li><a href="/lab/signin">Sign in as the lab owner</a> (or skip it to try the signed out path)</li><li>Open <a href="/brief/${E(SCAN)}">the brief</a>, pick a plan in Let the firm run this for you</li><li>Pay on the lab checkout page, then watch the handoff land you in the app</li></ol>
<p class="m">Signed out after paying? The sign-in link goes to the <a href="/lab/outbox">lab outbox</a>.</p></div>
<div class="row"><a class="btn" href="/lab/signin">Sign in as the lab owner</a><a class="btn ghost" href="/app/today">Open the app</a><a class="btn ghost" href="/lab/reset">Start again</a></div>`);
  if (p === "/lab/signin") return new Response(null, { status: 302, headers: [["location", url.searchParams.get("next") ?? "/lab"], ["set-cookie", cookie("pm_at", tokenFor(OWNER), 3600)], ["set-cookie", cookie("pm_rt", tokenFor(OWNER), 2592000)]] });
  if (p === "/lab/signout") return new Response(null, { status: 302, headers: [["location", url.searchParams.get("next") ?? "/lab"], ["set-cookie", cookie("pm_at", "", 0)], ["set-cookie", cookie("pm_rt", "", 0)]] });
  if (p === "/lab/reset") { reset(url.searchParams.get("paid") === "1"); outbox.length = 0; return new Response(null, { status: 302, headers: { location: "/lab" } }); }
  if (p === "/lab/outbox") return page("Outbox", `<span class="tag">Lab</span><h1>Lab outbox<span class="k">.</span></h1><p class="m">Emails the app sent in this lab. Nothing left the lab.</p>` +
    (outbox.length ? outbox.map((m) => `<div class="card"><p class="m">To ${E(m.to)}, ${E(m.at.slice(11, 19))} UTC</p><p><b>${E(m.subject)}</b></p>${(/href="([^"]+)"/.exec(m.html) ? `<p><a class="btn" href="${E(/href="([^"]+)"/.exec(m.html)![1].replace(/&amp;/g, "&"))}">Open the link in this email</a></p>` : "")}<p class="m">${E(m.text.split("\n")[0])}</p></div>`).join("") : `<div class="card"><p>No emails yet.</p></div>`));
  let m = /^\/lab\/stripe\/checkout\/(cs_test_lab[0-9a-z]+)$/.exec(p);
  if (m) { const d = decodeSess(m[1]); if (!d) return page("Checkout", "<h1>Unknown session.</h1>"); const [, amt] = LOOKUP[d.plan];
    const ok = url.searchParams.get("ok") ?? "/app/paid?session_id={CHECKOUT_SESSION_ID}", no = url.searchParams.get("no") ?? "/lab";
    const pay = (st: string) => `/lab/stripe/pay/${m![1]}?st=${st}&ok=${encodeURIComponent(ok)}`;
    return page("Checkout", `<span class="tag">Lab Stripe test checkout</span><h1>PRmonster ${d.plan === "pro" ? "Pro" : "Starter"}<span class="k">.</span></h1><p>$${amt / 100} a month. Test mode, nothing is charged.</p>
<div class="card"><label>Card number<input value="4242 4242 4242 4242" readonly></label><label>Expiry and CVC<input value="12 / 34   123" readonly></label></div>
<div class="row"><a class="btn" href="${E(pay("c"))}">Pay $${amt / 100}</a><a class="btn ghost" href="${E(pay("l"))}">Pay, webhook arrives late</a><a class="btn ghost" href="${E(no)}">Back</a></div>
<p class="m">Pay, webhook arrives late: Stripe reports the subscription as incomplete for 10 seconds, so the handoff shows its pending state first.</p>`); }
  m = /^\/lab\/stripe\/pay\/(cs_test_lab[0-9a-z]+)$/.exec(p);
  if (m) { const d = decodeSess(m[1])!; const st = url.searchParams.get("st") === "l" ? "l" : "c"; const id = sessId(st, d.plan, d.user, d.scan);
    const ok = (url.searchParams.get("ok") ?? "/app/paid?session_id={CHECKOUT_SESSION_ID}").replace("{CHECKOUT_SESSION_ID}", id);
    return new Response(null, { status: 303, headers: { location: ok } }); }
  return null;
}

export default {
  async fetch(req: Request, env: Obj, ctx: ExecutionContext) {
    const url = new URL(req.url); ORIGIN = url.origin;
    const l = await lab(req, url); if (l) return l;
    if (url.pathname === "/api/inngest") return json({ error: "lab: no Inngest" }, 404);
    return app.fetch(req, { ...env, ...LAB_ENV }, ctx);
  },
};
