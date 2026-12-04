/**
 * Workspaces (src/lib/workspaces.ts, src/lib/workspace-html.ts): limits Free 1 / Starter 1 / Pro 5, grouping of rescans,
 * View only extras for accounts already over the limit, the claim refusal, the switcher markup and the remembered choice.
 * In-memory PostgREST-ish fake; no network.
 */
import assert from "node:assert/strict";
import { checkClaim, limitBody, listWorkspaces, pickWorkspace, readCookie, readOnlyBody, setCookie, subjectActive, workspaceKey, WORKSPACE_LIMITS } from "../src/lib/workspaces.ts";
import { switcherHtml, viewOnlyLine } from "../src/lib/workspace-html.ts";

type Row = Record<string, any>;
function fakeDb(T: Record<string, Row[]>) {
  const match = (r: Row, cond: string) => {
    const i = cond.indexOf("="); const col = cond.slice(0, i); const op = cond.slice(i + 1);
    if (["select", "order", "limit"].includes(col)) return true;
    const v = r[col];
    if (op.startsWith("eq.")) return String(v) === decodeURIComponent(op.slice(3));
    if (op.startsWith("in.(")) return op.slice(4, -1).split(",").map(decodeURIComponent).includes(String(v));
    if (op === "is.null") return v == null; if (op === "not.is.null") return v != null;
    throw new Error("op " + op);
  };
  return { calls: 0, async select<X = Row>(t: string, q: string): Promise<X[]> {
    this.calls++; const rows = (T[t] ?? []).filter((r) => q.split("&").every((c) => match(r, c)));
    if (/order=created_at\.desc/.test(q)) rows.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return rows as X[];
  } };
}
const U = "11111111-1111-4111-8111-111111111111";
let n = 0; const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
function world(plan: "starter" | "pro" | null, status = "active") {
  const T: Record<string, Row[]> = { scans: [], subjects: [], subscriptions: [], audit_log: [], briefs: [] };
  if (plan) T.subscriptions.push({ user_id: U, plan, status, stripe_subscription_id: "sub_x", cancel_at_period_end: false, current_period_end: "2027-01-04T16:14:27Z" });
  const scan = (input: string, o: Row = {}) => {
    const kind = /\./.test(input) && !/\s/.test(input) ? "url" : "name";
    const sj = { id: id(), display_name: o.display_name ?? (kind === "url" ? input.replace(/^https?:\/\//, "") : input), primary_url: kind === "url" ? (input.startsWith("http") ? input : `https://${input}`) : null,
      owner_user_id: o.verified ? U : null, active_scan_id: null as string | null, kind: kind === "url" ? "company" : "person" };
    const sc = { id: id(), subject_id: sj.id, input_kind: kind, input_raw: input, input_normalized: kind === "url" ? sj.primary_url : input, state: o.state ?? "succeeded",
      created_at: o.at ?? new Date(Date.UTC(2026, 10, 20 + n)).toISOString(), claimed_at: null, owner_user_id: o.owner === undefined ? U : o.owner };
    if (o.anchored !== false && sc.owner_user_id === U) sj.active_scan_id = sc.id;
    T.subjects.push(sj); T.scans.push(sc); T.briefs.push({ scan_id: sc.id });
    return { sc, sj };
  };
  return { T, db: fakeDb(T), scan };
}

// keys: rescans group; names ignore case, spaces, hyphens, accents
assert.equal(workspaceKey({ primary_url: "https://www.aloya.cy/" }), "site:aloya.cy");
assert.equal(workspaceKey({ display_name: "Samuel Adu Berekorang" }), workspaceKey({ display_name: "samuel adu-berekorang" }));
assert.equal(workspaceKey(null, { input_kind: "url", input_normalized: "https://aloya.cy" }), "site:aloya.cy");
assert.deepEqual(WORKSPACE_LIMITS, { free: 1, starter: 1, pro: 5 });

// ---------- Starter: one workspace; a rescan of it is fine, a new brand is refused with the Pro line
{
  const { db, scan } = world("starter");
  scan("aloya.cy"); scan("https://aloya.cy");
  const ws = await listWorkspaces(db, U);
  assert.deepEqual([ws.tier, ws.limit, ws.used, ws.items[0].name, ws.items[0].readOnly], ["starter", 1, 1, "aloya.cy", false]);
  assert.equal(ws.items[0].scanIds.length, 2);
  const again = scan("www.aloya.cy", { owner: null }).sc; assert.equal((await checkClaim(db, U, again.id)).ok, true, "rescan of the same site");
  const other = scan("vuneli.com", { owner: null }).sc; const r = await checkClaim(db, U, other.id);
  assert.equal(r.ok, false); assert.ok(!r.ok && r.tier === "starter" && r.limit === 1);
  const b = limitBody("starter", 1); assert.equal(b.error, "workspace_limit"); assert.match(b.body, /Pro lets you run up to 5/); assert.equal(b.href, "/account");
  // a failed scan of something new does not take a workspace and may be saved
  const failed = scan("tally.so", { owner: null, state: "failed" }).sc; assert.equal((await checkClaim(db, U, failed.id)).ok, true);
}
// ---------- Free: one workspace (first claim fine, second new subject refused)
{
  const { db, scan } = world(null);
  const first = scan("Rubin Colwill", { owner: null }).sc; assert.equal((await checkClaim(db, U, first.id)).ok, true);
  first.owner_user_id = U;
  const same = scan("rubin colwill", { owner: null }).sc; assert.equal((await checkClaim(db, U, same.id)).ok, true, "same person, other casing");
  const second = scan("Tiny Ruins", { owner: null }).sc; const r = await checkClaim(db, U, second.id); assert.ok(!r.ok && r.tier === "free");
  assert.match(limitBody("free", 1).body, /^The free plan runs one workspace\. Pro lets you run up to 5/);
  // a plan that is not live counts as Free
  const w2 = world("pro", "canceled"); w2.scan("a.com"); assert.equal((await listWorkspaces(w2.db, U)).tier, "free");
}
// ---------- Pro: up to 5; the 5th is fine, the 6th gets the limit message (no upgrade button)
{
  const { db, scan } = world("pro");
  for (const s of ["a.com", "b.com", "c.com", "d.com"]) scan(s);
  const fifth = scan("e.com", { owner: null }).sc; assert.equal((await checkClaim(db, U, fifth.id)).ok, true); fifth.owner_user_id = U;
  const sixth = scan("f.com", { owner: null }).sc; const r = await checkClaim(db, U, sixth.id); assert.ok(!r.ok && r.tier === "pro" && r.limit === 5);
  const m = limitBody("pro", 5); assert.equal(m.title, "You are running 5 workspaces."); assert.equal(m.cta, null); assert.match(m.body, /Pro runs up to 5/);
  const ws = await listWorkspaces(db, U); assert.equal(ws.items.filter((w) => w.readOnly).length, 0);
  assert.equal((await checkClaim(db, U, scan("a.com", { owner: null }).sc.id)).ok, true, "rescan at the limit");
}
// ---------- Starter account already over the limit: nothing taken away, extras View only; paid-from wins, then verified, then oldest
{
  const { T, db, scan } = world("starter");
  const old = scan("google.com", { at: "2026-11-24T10:00:00Z" });
  const mine = scan("https://stauniverse.tech", { at: "2026-11-25T10:00:00Z", verified: true });
  const aloya = scan("aloya.cy", { at: "2026-11-26T10:00:00Z" });
  let ws = await listWorkspaces(db, U);
  assert.deepEqual(ws.items.map((w) => [w.key, w.readOnly]), [["site:stauniverse.tech", false], ["site:google.com", true], ["site:aloya.cy", true]], "verified first, then oldest");
  assert.equal(await subjectActive(db, mine.sj.id), true); assert.equal(await subjectActive(db, aloya.sj.id), false); assert.equal(await subjectActive(db, old.sj.id, U), false);
  const ro = await readOnlyBody(db, U); assert.deepEqual([ro.error, ro.title], ["workspace_read_only", "This workspace is view only."]); assert.match(ro.body, /Starter runs one workspace/);
  // paying from the Aloya brief (anchor_subject audit by the user) makes it the active one
  T.audit_log.push({ action: "subject.anchored", actor: `user:${U}`, entity_id: aloya.sj.id, at: "2026-12-04T16:14:42Z" });
  ws = await listWorkspaces(db, U);
  assert.deepEqual(ws.items.map((w) => [w.key, w.readOnly]), [["site:aloya.cy", false], ["site:stauniverse.tech", true], ["site:google.com", true]]);
  assert.equal(await subjectActive(db, aloya.sj.id), true);
  // someone else's subject, no owner found: the plan gate decides
  assert.equal(await subjectActive(db, "99999999-9999-4999-8999-999999999999"), true);

  // ---------- switcher: every workspace, current ticked, View only line, plan line, no dashes; remembered choice
  const cur = pickWorkspace(ws, null, null)!; assert.equal(cur.key, "site:aloya.cy", "first active by default");
  assert.equal(pickWorkspace(ws, null, "site:google.com")!.key, "site:google.com", "cookie choice");
  assert.equal(pickWorkspace(ws, "site:stauniverse.tech", "site:google.com")!.key, "site:stauniverse.tech", "?w= beats the cookie");
  assert.equal(pickWorkspace(ws, "site:evil.com", null)!.key, "site:aloya.cy", "unknown key ignored");
  const h = switcherHtml(ws, cur, "/app/today");
  assert.equal((h.match(/class="ws-i"/g) ?? []).length, 3);
  assert.equal((h.match(/aria-current="true"/g) ?? []).length, 1);
  assert.equal((h.match(/View only/g) ?? []).length, 2);
  assert.match(h, /Starter: 1 of 1 workspace in use\. 2 more are view only\./); assert.match(h, /Pro lets you run up to 5\./);
  assert.match(h, /href="\/app\/w\?k=site%3Agoogle\.com&amp;next=%2Fapp%2Ftoday"/);
  assert.ok(!/[\u2013\u2014]/.test(h), "no en/em dashes"); assert.ok(!/box-shadow|gradient/.test(h), "no shadows or gradients");
  assert.match(viewOnlyLine(ws, ws.items[1]), /This workspace is view only\. Starter runs one workspace\./); assert.equal(viewOnlyLine(ws, cur), "");
  const ck = setCookie("site:aloya.cy"); assert.match(ck, /^pm_ws=site%3Aaloya\.cy; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal(readCookie("a=1; pm_ws=site%3Aaloya.cy; b=2"), "site:aloya.cy"); assert.equal(readCookie("a=1"), null);
  // cancellation shows in the plan line
  T.subscriptions[0].cancel_at_period_end = true; ws = await listWorkspaces(db, U);
  assert.match(switcherHtml(ws, ws.items[0], "/app/today"), /Cancels 4 Jan 2027\./);
}
// ---------- person names in the switcher are capitalized; scans of the same person by name and by file group together
{
  const { db, scan } = world("pro");
  scan("samuel Adu-Berekorang"); scan("Samuel Adu Berekorang");
  const ws = await listWorkspaces(db, U); assert.equal(ws.used, 1); assert.equal(ws.items[0].name.startsWith("Samuel"), true);
}
console.log("workspaces.test: ok");
