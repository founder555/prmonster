/**
 * Novu approval sender (src/lib/novu.ts): the trigger call Novu gets, idempotency, the Resend fallback, the flag.
 */
import assert from "node:assert/strict";
import { digestNotifier, novuEnabled, novuNotifier, withFallback } from "../src/lib/novu.ts";
import type { ApprovalNotifier, DigestPayload } from "../src/lib/approval-notify.ts";

const d: DigestPayload = { subjectName: "Aloya CY", link: "https://prmonster.stauniverse.tech/app/review",
  items: [{ title: "Cyprus Mail", summary: "Journalist email \u00b7 Cyprus Mail", kind: "outreach", route_kind: "journalist", expires_at: null }] };
const calls: { url: string; init: RequestInit }[] = [];
const reply = (status: number, body: unknown) => async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status }); };

// the trigger: EU host, ApiKey header, workflow name, subscriber, payload as is, transactionId = idempotency key
{
  const n = novuNotifier({ NOVU_SECRET_KEY: "nv_test" } as any, reply(201, { data: { acknowledged: true, status: "processed", transactionId: "digest-s-2026-12-05" } }));
  const r = await n.digest("Founder@StaUniverse.tech", d, "digest-s-2026-12-05");
  assert.deepEqual(r, { ok: true, id: "novu:digest-s-2026-12-05" });
  assert.equal(calls[0].url, "https://eu.api.novu.co/v1/events/trigger");
  const h = calls[0].init.headers as Record<string, string>; assert.equal(h.authorization, "ApiKey nv_test");
  const b = JSON.parse(String(calls[0].init.body));
  assert.equal(b.name, "approval-needed"); assert.equal(b.transactionId, "digest-s-2026-12-05");
  assert.deepEqual(b.to, { subscriberId: "founder@stauniverse.tech", email: "Founder@StaUniverse.tech" });
  // payload = the digest as is, plus a dateline for the Front Page masthead (filled in Nicosia when the caller gave none)
  const { dateline: dl, ...rest } = b.payload; assert.deepEqual(rest, d); assert.match(dl, /^\d{1,2} [A-Z][a-z]+ \d{4}$/);
  const n2 = novuNotifier({ NOVU_SECRET_KEY: "nv_test" } as any, reply(201, { data: { acknowledged: true } }));
  await n2.digest("a@b.c", { ...d, dateline: "5 December 2026" }, "k0"); assert.equal(JSON.parse(String(calls[1].init.body)).payload.dateline, "5 December 2026");
}
// 409 = this transactionId already went out: ok, no second send
assert.equal((await novuNotifier({ NOVU_SECRET_KEY: "k" } as any, reply(409, {})).digest("a@b.c", d, "k1")).ok, true);
// errors and missing key are failures
assert.deepEqual(await novuNotifier({ NOVU_SECRET_KEY: "k" } as any, reply(500, {})).digest("a@b.c", d, "k1"), { ok: false, error: "novu_500" });
assert.equal((await novuNotifier({} as any, reply(201, {})).digest("a@b.c", d, "k1")).error, "novu_not_configured");
assert.equal((await novuNotifier({ NOVU_SECRET_KEY: "k" } as any, async () => { throw new Error("net down"); }).digest("a@b.c", d, "k1")).ok, false);

// fallback: Resend only when Novu failed; provider says who delivered
{
  const sent: string[] = [];
  const mk = (p: "novu" | "resend", ok: boolean): ApprovalNotifier => ({ provider: p, digest: async () => { sent.push(p); return ok ? { ok: true, id: p } : { ok: false, error: `${p}_x` }; } });
  const a = withFallback(mk("novu", true), mk("resend", true)); assert.equal((await a.digest("a@b.c", d, "k")).id, "novu"); assert.equal(a.provider, "novu");
  assert.deepEqual(sent, ["novu"]);
  sent.length = 0; const b = withFallback(mk("novu", false), mk("resend", true));
  assert.equal((await b.digest("a@b.c", d, "k")).id, "resend"); assert.equal(b.provider, "resend"); assert.deepEqual(sent, ["novu", "resend"]);
  const c = withFallback(mk("novu", false), mk("resend", false)); assert.deepEqual(await c.digest("a@b.c", d, "k"), { ok: false, error: "novu_x;resend_x" });
}

// flag: off unless NOVU_ENABLED="true" and a key
assert.equal(novuEnabled({}), false); assert.equal(novuEnabled({ NOVU_ENABLED: "true" }), false);
assert.equal(novuEnabled({ NOVU_ENABLED: "true", NOVU_SECRET_KEY: "k" }), true);
assert.equal(digestNotifier({ RESEND_API_KEY: "r" } as any).provider, "resend");
{ // Novu down: the wired notifier mails through Resend
  const seen: string[] = []; const f = async (u: string) => { seen.push(u); return new Response("{}", { status: 503 }); };
  const g = globalThis.fetch; (globalThis as any).fetch = async (u: string) => { seen.push(String(u)); return new Response(JSON.stringify({ id: "re_9" }), { status: 200 }); };
  try { const n = digestNotifier({ NOVU_ENABLED: "true", NOVU_SECRET_KEY: "k", RESEND_API_KEY: "r" } as any, f);
    const r = await n.digest("a@b.c", d, "k2"); assert.deepEqual(r, { ok: true, id: "re_9" }); assert.equal(n.provider, "resend");
    assert.deepEqual(seen, ["https://eu.api.novu.co/v1/events/trigger", "https://api.resend.com/emails"]); }
  finally { (globalThis as any).fetch = g; }
}
console.log("novu.test: ok");
