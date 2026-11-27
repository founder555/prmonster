// "Email me when it's ready" dedupe fix (2026-11-27): the sealed brief never asks for the email a second time. Server side,
// "Send it again" mints a fresh link to the address already on the scan, rate limited, and keeps earlier links claimable.
import assert from "node:assert/strict";
import { addClaimHash, claimHashes, hashMatches, sendAgain, KEEP_HASHES, AGAIN_COOLDOWN_S } from "../src/lib/notify";
import { sha256Hex } from "../src/lib/crypto";
import { v3Page } from "../src/pages/v3.gen";

const H = (c: string) => c.repeat(64);
// hash list: a legacy single hash is a list of one; newest last; capped; no duplicates; junk ignored
assert.deepEqual(claimHashes(H("a")), [H("a")]);
assert.equal(hashMatches(H("a"), H("a")), true);
assert.equal(hashMatches(null, H("a")), false);
assert.equal(hashMatches("nonsense " + H("b"), H("b")), true);
let list: string | null = null;
for (const c of ["1", "2", "3", "4"]) list = addClaimHash(list, H(c));
assert.deepEqual(claimHashes(list), ["2", "3", "4"].map(H)); assert.equal(KEEP_HASHES, 3);
assert.deepEqual(claimHashes(addClaimHash(list, H("3"))), ["2", "4", "3"].map(H));

// fake scans row + PostgREST-ish filters, fake Supabase admin + Resend
type Row = { notify_email: string | null; notify_sent_at: string | null; notify_claim_hash: string | null; input_raw: string; state: string };
function world(row: Row) {
  const mails: any[] = [], links: string[] = [];
  const db: any = {
    select: async (t: string) => t === "scans" ? [{ ...row }] : [{ subject: "Aloya" }],
    update: async (t: string, q: string, patch: Partial<Row>) => {
      const m = q.match(/notify_sent_at=(is\.null|eq\.(.+))$/);
      if (m) { const want = m[1] === "is.null" ? null : decodeURIComponent(m[2]); if (row.notify_sent_at !== want) return []; }
      Object.assign(row, patch); return [{ id: "s" }];
    },
  };
  (globalThis as any).fetch = async (url: string, init: any) => {
    const b = JSON.parse(init.body);
    if (url.includes("/admin/generate_link")) { links.push(b.redirect_to); return new Response(JSON.stringify({ action_link: "https://sb/verify?redirect_to=" + encodeURIComponent(b.redirect_to) }), { status: 200 }); }
    if (url.includes("api.resend.com")) { mails.push({ ...b, key: init.headers["idempotency-key"] }); return new Response(JSON.stringify({ id: "m" + mails.length }), { status: 200 }); }
    throw new Error("unexpected fetch " + url);
  };
  return { db, row, mails, links };
}
const env: any = { SUPABASE_URL: "https://sb.example", SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r" };
const ID = "11111111-2222-3333-4444-555555555555";
const nonceOf = (redirect: string) => new URL(redirect).searchParams.get("n")!;

// 1. nothing on file: refused, nothing sent (the page shows the normal email form)
{ const w = world({ notify_email: null, notify_sent_at: null, notify_claim_hash: null, input_raw: "aloya.cy", state: "succeeded" });
  assert.deepEqual(await sendAgain(env, w.db, ID), { sent: false, reason: "not_requested" }); assert.equal(w.mails.length, 0); }
// 2. still running: refused
{ const w = world({ notify_email: "sam@aloya.cy", notify_sent_at: null, notify_claim_hash: null, input_raw: "aloya.cy", state: "running" });
  assert.equal((await sendAgain(env, w.db, ID)).reason, "not_ready"); assert.equal(w.mails.length, 0); }
// 3. ready but the ready email has not gone (race or earlier failure): this is the first send, to the stored address
{ const w = world({ notify_email: "sam@aloya.cy", notify_sent_at: null, notify_claim_hash: null, input_raw: "aloya.cy", state: "succeeded" });
  const r = await sendAgain(env, w.db, ID); assert.equal(r.sent, true);
  assert.equal(w.mails.length, 1); assert.deepEqual(w.mails[0].to, ["sam@aloya.cy"]); assert.equal(w.mails[0].subject, "Your PRmonster brief is ready");
  assert.ok(w.row.notify_sent_at); assert.ok(hashMatches(w.row.notify_claim_hash, await sha256Hex(nonceOf(w.links[0])))); }
// 4. already sent long ago: a fresh link goes to the same address, the earlier link still claims, the new one claims too
{ const first = "f".repeat(64), old = new Date(Date.now() - 5 * 60_000).toISOString();
  const w = world({ notify_email: "sam@aloya.cy", notify_sent_at: old, notify_claim_hash: await sha256Hex(first), input_raw: "aloya.cy", state: "partial" });
  const r = await sendAgain(env, w.db, ID); assert.equal(r.sent, true);
  assert.equal(w.mails.length, 1); assert.deepEqual(w.mails[0].to, ["sam@aloya.cy"]); assert.equal(w.mails[0].subject, "A fresh link to your PRmonster brief");
  assert.ok(w.links[0].startsWith("https://prmonster.stauniverse.tech/auth/callback?notify=" + ID + "&n="));
  assert.ok(hashMatches(w.row.notify_claim_hash, await sha256Hex(first)), "earlier email's link still works");
  assert.ok(hashMatches(w.row.notify_claim_hash, await sha256Hex(nonceOf(w.links[0]))), "new link works");
  assert.notEqual(w.row.notify_sent_at, old);
  // 5. a second tap inside the cooldown sends nothing
  const again = await sendAgain(env, w.db, ID); assert.deepEqual(again, { sent: false, reason: "rate_limited" }); assert.equal(w.mails.length, 1);
  // ...and is allowed after the cooldown
  assert.equal((await sendAgain(env, w.db, ID, undefined, Date.now() + (AGAIN_COOLDOWN_S + 1) * 1000)).sent, true); assert.equal(w.mails.length, 2);
  assert.notEqual(w.mails[0].key, w.mails[1].key); }
// 6. two taps racing on the same row: only one wins the claim on notify_sent_at
{ const old = new Date(Date.now() - 5 * 60_000).toISOString();
  const w = world({ notify_email: "sam@aloya.cy", notify_sent_at: old, notify_claim_hash: null, input_raw: "aloya.cy", state: "succeeded" });
  const rs = await Promise.all([sendAgain(env, w.db, ID), sendAgain(env, w.db, ID)]);
  assert.equal(rs.filter((r) => r.sent).length, 1); assert.equal(w.mails.length, 1); }

// Page: the sealed brief checks for an email already on file before it shows the email field, and never shows the raw address.
assert.ok(v3Page.includes("function notifyLock(d)") && v3Page.includes('if (d.stage === "done" && notifyLock(d)) return;'));
assert.ok(v3Page.includes("/notify/again") && !/notify\/again[^"]*email/.test(v3Page));
assert.ok(!v3Page.includes("We also emailed"), "the old done line that asked for the email again is gone");
for (const line of ["Your link is on its way to ", "Send it again", "It opens your brief.", " a link that opens it."]) { assert.ok(v3Page.includes(line), line); }
assert.ok(!/[\u2013\u2014]/.test(v3Page.slice(v3Page.indexOf("function notifyOf"), v3Page.indexOf("function sbData"))));
console.log("notify ok");
