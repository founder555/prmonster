/**
 * Placement Proof (lib/proof.ts, lib/results-*.ts, routes/proof.ts): schedule (Starter once a day on the offsets, Pro twice
 * a day for two weeks), mention detection (link first, whole name, never the customer's own page, rel read from HTML),
 * the check (known pages, forced render, Exa candidates only on the place's site, page cap), what a find writes (placement
 * supported, result event "Your listing on X is live.", audit, screenshot path), dry run writes nothing, Results view and
 * page (nav, zero state, no dashes), share token, the public card. No network.
 */
import assert from "node:assert/strict";
import { PLAN_CAPS } from "../src/lib/plan-caps.ts";
import { buildProof, checkItem, dueNow, findMention, labelOf, liveLine, loadWatch, nextCheck, readShareToken, relOf, runProof, shareToken, type ProofDeps, type WatchItem } from "../src/lib/proof.ts";
import { asResultsPage, resultsMain } from "../src/lib/results-html.ts";
import { appTodayPage } from "../src/pages/app1.gen.ts";
import { makeProofRoutes } from "../src/routes/proof.ts";

type Obj = Record<string, any>;
const S = PLAN_CAPS.starter, P = PLAN_CAPS.pro;
const SUBJ = "6769db3d-0000-4000-8000-000000000001", O1 = "c0000000-0000-4000-8000-000000000001", SUB1 = "d0000000-0000-4000-8000-000000000001";
const mark = { id: SUBJ, name: "Aloya CY", domains: ["aloya.cy"] };
const went = "2026-12-01T09:00:00Z";
const at = (days: number, h = 10) => new Date(Date.parse(went) + days * 86400e3 + (h - 9) * 3600e3);

// ---- schedule
assert.equal(dueNow(went, at(0, 10), S, "am"), true, "day 0 is checked");
assert.equal(dueNow(went, at(4), S, "am"), false, "Starter skips day 4");
assert.equal(dueNow(went, at(5), S, "am"), true, "Starter checks day 5");
assert.equal(dueNow(went, at(5), S, "pm"), false, "Starter has no evening run");
assert.equal(dueNow(went, at(4), P, "pm"), true, "Pro checks every run for two weeks");
assert.equal(dueNow(went, at(16), P, "am"), false, "Pro after two weeks: offsets only");
assert.equal(dueNow(went, at(21), P, "pm"), true);
assert.equal(dueNow(went, at(S.proof_watch_days + 1), S, "am"), false, "the watch ends");
assert.equal(dueNow("not a date", at(1), S, "am"), false);
assert.equal(nextCheck(went, at(4), S), "2026-12-06", "next Starter check is day 5");
assert.equal(nextCheck(went, at(4), P), "2026-12-06".replace("06", "06"), "Pro: the next day");
assert.equal(nextCheck(went, at(95), P), null);

// ---- mention detection
const page = (text: string, links: { href: string; text: string }[] = [], url = "https://www.crunchbase.com/organization/aloya") => ({ url, final_url: url, text, links });
assert.equal(findMention(page("Startups in Nicosia: Aloya CY plans trips across the island."), mark)?.match, "name");
assert.equal(findMention(page("Aloyacy and AloyaCYPRUS are different words."), mark), null, "whole phrase only");
assert.equal(findMention(page("Apps: Aloya plans trips."), mark)?.match, "name", "the name without its country suffix counts");
assert.equal(findMention(page("Apps: Aloya plans trips."), { ...mark, name: "Ab CY" }), null, "a short remainder is not an alias");
assert.equal(findMention(page("aloya   cy is listed"), mark)?.match, "name", "case and spacing");
const lm = findMention(page("Mobility apps. Visit site", [{ href: "https://aloya.cy/?ref=cb", text: "Visit site" }]), mark, '<a href="https://aloya.cy/?ref=cb" rel="nofollow ugc">Visit site</a>');
assert.equal(lm?.match, "link"); assert.equal(lm?.link_rel, "nofollow ugc", "rel read from the anchor");
assert.equal(findMention(page("Aloya CY home", [], "https://aloya.cy/about"), mark), null, "the customer's own page proves nothing");
assert.equal(relOf('<a href="https://x.com">x</a><a rel="sponsored" href="https://www.aloya.cy/">a</a>', ["aloya.cy"]), "sponsored");
assert.ok(!/[\u2013\u2014]/.test(findMention(page("A list \u2014 Aloya CY \u2014 and more"), mark)!.snippet), "snippet has no dashes");

// ---- labels and lines
assert.equal(liveLine("listing", "Crunchbase (startups)"), "Your listing on Crunchbase is live.");
assert.equal(liveLine("journalist_email", "Cyprus Mail"), "You are featured on Cyprus Mail.");
assert.deepEqual(labelOf("listing"), { label: "owned", earned_kind: null });
assert.deepEqual(labelOf("podcast_guest"), { label: "earned", earned_kind: "contributed" });
assert.deepEqual(labelOf("rapid_reaction"), { label: "earned", earned_kind: "reported" });
assert.equal(labelOf("release").label, "syndicated");

// ---- one check
const item: WatchItem = { kind: "outreach", id: O1, subject_id: SUBJ, item: "listing", place: "Crunchbase", place_url: "https://www.crunchbase.com/", urls: ["https://www.crunchbase.com/"], went_at: went };
const reads: string[] = []; const searches: Obj[] = [];
const pages: Record<string, { text: string; links?: any[]; status?: number }> = {
  "https://www.crunchbase.com/": { text: "Discover companies." },
  "https://www.crunchbase.com/organization/aloya-cy": { text: "Aloya CY. Mobility app in Cyprus. Founded 2025." },
  "https://evil.example/aloya": { text: "Aloya CY" },
};
const deps = (over: Partial<ProofDeps> = {}): ProofDeps => ({
  read: async (u) => { reads.push(u); const p = pages[u] ?? { text: "", status: 404 }; return { url: u, final_url: u, status: p.status ?? 200, error: null, title: "", text: p.text, links: p.links ?? [], via: "fetch", shell: false, blocked: null, parked: null }; },
  search: async (k, q, host) => { searches.push({ k, q, host }); return [{ url: "https://evil.example/aloya" }, { url: "https://www.crunchbase.com/organization/aloya-cy" }]; },
  ...over,
});
let r = await checkItem(deps(), item, mark, "proof:t", at(1));
assert.equal(r.found?.url, "https://www.crunchbase.com/organization/aloya-cy"); assert.equal(r.found?.via, "exa"); assert.equal(r.exa, 1);
assert.deepEqual(searches[0], { k: "proof:t:exa", q: "Aloya CY", host: "crunchbase.com" }, "Exa only on the place's site, by name");
assert.ok(!reads.includes("https://evil.example/aloya"), "an Exa hit off the place's site is never read");
// forced render when the fetch shows nothing (JS-built page)
reads.length = 0;
r = await checkItem(deps({ search: null, render: async () => ({ html: '<p>Aloya CY</p><a href="https://aloya.cy" rel="nofollow">site</a>', final_url: "https://www.crunchbase.com/", status: 200 }),
  htmlText: (h) => ({ title: "", text: h.replace(/<[^>]+>/g, " "), links: [{ href: "https://aloya.cy", text: "site" }] }) }), item, mark, "proof:t2", at(1));
assert.equal(r.found?.match, "link"); assert.equal(r.found?.link_rel, "nofollow");
// nothing anywhere
r = await checkItem(deps({ search: async () => [] }), { ...item, urls: ["https://www.crunchbase.com/"] }, { ...mark, name: "Nobody Here" , domains: ["nobody.example"] }, "proof:t3", at(1));
assert.equal(r.found, null);

// ---- loadWatch + runProof against a mock DB
const T: Record<string, Obj[]> = {
  outreach: [{ id: "f0000000-0000-4000-8000-00000000000f", subject_id: SUBJ, state: "sent", place: { name: "Crunchbase", url: "https://www.crunchbase.com/", follow_up_of: O1 }, destination: "https://www.crunchbase.com/", updated_at: went },
    { id: O1, subject_id: SUBJ, state: "sent", provider_receipt: { send: { status: "sent", at: went } }, place: { name: "Crunchbase", url: "https://www.crunchbase.com/", item_type: "listing" }, place_type: "directory_listing", destination: "https://www.crunchbase.com/", updated_at: went, created_at: went }],
  submissions: [{ id: SUB1, subject_id: SUBJ, state: "submitted", submitted_at: went, destinations: { name: "Product Hunt", official_url: "https://www.producthunt.com/", channel_type: "launch_showcase" } }],
  submission_proofs: [{ submission_id: SUB1, kind: "confirmation", page_url: "https://www.producthunt.com/products/aloya" }],
  subject_events: [], subjects: [{ id: SUBJ, display_name: "Aloya CY", primary_url: "https://aloya.cy" }], placements: [], audit_log: [],
};
pages["https://www.producthunt.com/products/aloya"] = { text: "Nothing yet" };
const writes: Obj[] = [];
const db = {
  select: async (t: string, q: string) => { if (t === "subject_events" && /refs->>placement_id/.test(q)) return T.subject_events.slice(0, 1); return T[t] ?? []; },
  insert: async (t: string, row: Obj) => { const r = { id: crypto.randomUUID(), ...row }; writes.push({ t, row: r }); (T[t] ??= []).push(r); return [r]; },
  rpc: async (fn: string, a: Obj) => { if (fn === "subject_plan") return "starter"; writes.push({ t: `rpc:${fn}`, row: a }); if (fn === "append_subject_event") T.subject_events.push({ refs: a.p_refs, created_at: "2026-12-02T06:00:00Z" }); return 1; },
};
const watch = await loadWatch(db as any, [SUBJ]);
assert.equal(watch.length, 2); assert.equal(watch[1].item, "showcase", "a launch site submission is a showcase listing"); assert.equal(watch[1].urls[0], "https://www.producthunt.com/products/aloya", "the confirmation page first");
const dry = await runProof(db as any, deps(), [SUBJ], { now: at(1), run: "am", dryRun: true });
assert.equal(dry.found.length, 1); assert.equal(writes.length, 0, "a dry run writes nothing");
const shots: string[] = [];
const live = await runProof(db as any, deps({ shot: async () => ({ bytes: new Uint8Array([1, 2]), type: "image/jpeg" }), store: async (p) => { shots.push(p); return p; } }), [SUBJ], { now: at(1), run: "am" });
assert.equal(live.found.length, 1);
const pl = writes.find((w) => w.t === "placements")!.row;
assert.equal(pl.verification, "supported"); assert.equal(pl.label, "owned"); assert.equal(pl.outreach_id, O1); assert.equal(pl.url, "https://www.crunchbase.com/organization/aloya-cy");
const ev = writes.find((w) => w.t === "rpc:append_subject_event")!.row;
assert.equal(ev.p_kind, "result"); assert.equal(ev.p_message, "Your listing on Crunchbase is live."); assert.equal(ev.p_visible, true);
assert.equal(ev.p_refs.ref_id, O1); assert.match(ev.p_refs.screenshot, /^proof\/6769db3d-.*\.jpg$/); assert.equal(shots.length, 1);
assert.ok(writes.some((w) => w.t === "audit_log" && w.row.action === "placement.found"));
assert.equal((await loadWatch(db as any, [SUBJ])).length, 1, "a proven item leaves the watch list");
const off = await runProof(db as any, deps(), [SUBJ], { now: at(1), plans: new Map([[SUBJ, null]]) });
assert.ok(off.skipped.every((s: Obj) => s.why === "no_active_plan"), "no plan, no checks");

// ---- Results view and page
const v = buildProof(T.subject_events, T.placements, await loadWatch(db as any, [SUBJ]), "starter", at(1));
assert.equal(v.live.length, 1); assert.equal(v.live[0].label, "Listing"); assert.equal(v.watching.length, 1);
assert.match(v.line, /^One place shows you now, each with the live link\. Your team is still checking one more\.$/);
const zero = buildProof([], [], [], "starter", at(1));
assert.match(zero.line, /^Nothing is live yet\./, "zero coverage stays visible");
const main = resultsMain("Aloya CY", v, null, new Map([[v.live[0].placement_id, "tok"]]));
assert.ok(main.includes("Listing \u00b7 Crunchbase") && main.includes("Open the live page") && main.includes("/app/results/shot/") && main.includes("/proof/tok"));
assert.ok(!/[\u2013\u2014]/.test(main), "no dashes in Results");
const pg = asResultsPage(appTodayPage);
assert.ok(pg.includes('href="/app/results" aria-current="page"') && !pg.includes('href="/app/today" aria-current="page"'), "Results is the current tab");
assert.ok(!/aria-disabled="true"><svg[^>]*><path d="M4 20\.5h16/.test(pg), "the Results tab is a link now");

// ---- share token and the public card
const tok = await shareToken("s3cret", pl.id);
assert.equal(await readShareToken("s3cret", tok), pl.id); assert.equal(await readShareToken("other", tok), null); assert.equal(await readShareToken("s3cret", tok.slice(0, -1) + "x"), null);
const app = makeProofRoutes(() => ({ select: async (t: string, q: string) => t === "placements" ? T.placements.filter((p) => q.includes(p.id)).map((p) => ({ ...p, verification: "supported" })) : t === "subjects" ? T.subjects : T.subject_events.slice(0, 1) }) as any);
const env = { PROOF_ENABLED: "true", PROOF_SHARE_SECRET: "s3cret" } as any;
let res = await app.request(`/${tok}`, {}, env); assert.equal(res.status, 200);
const html = await res.text(); assert.ok(html.includes("Aloya CY on <b>Crunchbase</b>") && html.includes("noindex") && !/[\u2013\u2014]/.test(html));
res = await app.request(`/${tok}x`, {}, env); assert.equal(res.status, 404);
res = await app.request(`/${tok}`, {}, { PROOF_ENABLED: "true" } as any); assert.equal(res.status, 404, "no secret, no sharing");
console.log("proof.test: ok");
