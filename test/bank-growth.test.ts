/** Place Bank growth (2026-12-05): query rotation, coverage map, Wikidata, quality before insert, scope evidence, top-up. */
import assert from "node:assert/strict";
import {
  KINDS, REGIONS, TOPICS, GROWTH_CAPS, WD_KINDS, cellKey, cellQuery, coverageMap, focusFrom, pickCells, advance, excludeFor, wikidataSparql, pickWikidata, advanceWikidata,
  wikidataCandidates, exaCandidates, judgePage, scopeFor, growthRow, splitKnown, checkAndBank, insertRows, routeCategory, topupQuery, topupKind, toCandidate, pagePassage,
  type Cursor, type Candidate,
} from "../src/lib/bank-growth.ts";
import { planPool, runMatchPlan, topUpPool } from "../src/lib/autodraft.ts";
import { placeScope } from "../src/lib/place-fit.ts";
import type { PageRead } from "../src/agents/firm/verify.ts";
import { bankScanRoutes } from "../src/agents/desk.ts";

const page = (url: string, text: string, extra: Partial<PageRead> = {}): PageRead => ({ url, final_url: url, status: 200, error: null, title: extra.title ?? "Home", text, links: [], via: "fetch", shell: false, blocked: null, parked: null, ...extra });
const LONG = "We publish news and features every day. Send us your story tips and press releases through our newsroom page and our editors read every one. ".repeat(4);

// ---- query rotation: a cell's visits never repeat a query; templates rotate first, then topics
{
  const kind = KINDS.find((k) => k.id === "award")!; const gh = REGIONS.find((r) => r.id === "GH")!;
  const qs = Array.from({ length: kind.templates.length * TOPICS.length }, (_, v) => cellQuery(kind, gh, v).query);
  assert.equal(new Set(qs).size, qs.length, "every visit of a cell asks a new query until all templates x topics are used");
  assert.ok(qs.every((q) => q.includes("Ghana")), "the region is in every query");
  assert.ok(!qs.some((q) => /\s{2}|\{|\}/.test(q)), "no empty placeholders or double spaces");
  assert.equal(cellQuery(kind, gh, 0, ["ushering services"]).topic, "ushering services", "an active subject's field comes first");
}

// ---- coverage map: same scope rules as the matcher; thin cells first; Ghana / West Africa and active subjects' regions weighted
{
  const rows = [
    ...Array.from({ length: 40 }, (_, i) => ({ category: "award", geographies: ["US"], name: `US Award ${i}`, domain: `us${i}.example` })),
    { category: "award", geographies: ["global"], name: "Ghana Startup Awards", domain: "gsa.example" }, // tagged global, named Ghana -> Ghana
    { category: "award", geographies: ["global"], name: "World Award", domain: "world.example" },       // global: no region
    { category: "award", geographies: ["unknown"], name: "Mystery", domain: "m.example" },
  ];
  const cov = coverageMap(rows);
  assert.equal(cov.get(cellKey("US", "award")), 40); assert.equal(cov.get(cellKey("GH", "award")), 1); assert.equal(cov.get(cellKey("west africa", "award")), 1);
  assert.equal(cov.get(cellKey("NG", "award")), 0);
  const focus = focusFrom([{ regions: ["Kenya"], topics: ["Agritech"] }, { regions: ["Kenya"], topics: [] }, null]);
  assert.deepEqual(focus, { regions: ["KE"], topics: ["agritech"] });
  const picks = pickCells(cov, {}, focus, 3);
  assert.equal(picks.length, 3); assert.equal(new Set(picks.map((p) => p.region.id)).size, 3, "one cell per region a run"); assert.equal(new Set(picks.map((p) => p.kind.id)).size, 3, "one per kind");
  assert.equal(picks[0].region.id, "KE", "an active subject's region first"); assert.match(picks[0].query, /agritech/, "with its field");
  assert.ok(picks.some((p) => p.region.id === "GH" || p.region.id === "west africa"), "Ghana / West Africa weighted up");
  assert.ok(!picks.some((p) => p.region.id === "US" && p.kind.id === "award"), "a full cell is not picked");
  // the cursor moves every picked cell on, so the next run asks new queries
  let cur: Cursor = {}; const seen = new Set<string>();
  for (let run = 0; run < 30; run++) { const ps = pickCells(cov, cur, focus, 3); for (const p of ps) { assert.ok(!seen.has(p.query), `run ${run} repeats "${p.query}"`); seen.add(p.query); } cur = advance(cur, ps); }
  assert.equal(cur.runs, 30); assert.equal(seen.size, 90);
}

// ---- known domains excluded: the kind's places in the region first, then the most matched of that kind; never other kinds
{
  const rows = [{ category: "podcast", geographies: ["GH"], name: "Accra Talks", domain: "accratalks.example" }, { category: "podcast", geographies: ["global"], name: "Big Pod", domain: "big.example", times_matched: 9 },
    { category: "podcast", geographies: ["global"], name: "Small Pod", domain: "small.example", times_matched: 1 }, { category: "award", geographies: ["GH"], name: "Award", domain: "award.example" }];
  const ex = excludeFor(rows, KINDS.find((k) => k.id === "podcast")!, REGIONS.find((r) => r.id === "GH")!, 3);
  assert.deepEqual(ex, ["accratalks.example", "big.example", "small.example"]);
}

// ---- Wikidata: country by ISO code, official site, not dissolved; paged by offset until a short page
{
  const q = wikidataSparql("GH", WD_KINDS[0], 120, 60);
  assert.match(q, /wdt:P297 "GH"/); assert.match(q, /wdt:P856 \?site/); assert.match(q, /P576/); assert.match(q, /OFFSET 120/); assert.match(q, /LIMIT 60/);
  assert.throws(() => wikidataSparql('GH" } DROP', WD_KINDS[0], 0));
  const json = { results: { bindings: [
    { item: { value: "http://www.wikidata.org/entity/Q123" }, itemLabel: { value: "Daily Graphic" }, site: { value: "https://www.graphic.com.gh/" } },
    { item: { value: "http://www.wikidata.org/entity/Q124" }, itemLabel: { value: "Q124" }, site: { value: "https://nolabel.example" } },
    { item: { value: "http://www.wikidata.org/entity/Q125" }, itemLabel: { value: "Joy FM page" }, site: { value: "https://www.facebook.com/joyfm" } },
    { item: { value: "http://www.wikidata.org/entity/Q126" }, itemLabel: { value: "Graphic again" }, site: { value: "https://graphic.com.gh" } } ] } };
  const c = wikidataCandidates(json, "GH", WD_KINDS[0]);
  assert.equal(c.length, 1, "unlabelled items, social profiles and the same site twice are dropped");
  assert.deepEqual([c[0].name, c[0].category, c[0].country], ["Daily Graphic", "press_outlet", { code: "GH", item: "Q123" }]);
  let cur: Cursor = {}; const k = "GH|wd:press";
  cur = advanceWikidata(cur, k, 60, 60); assert.deepEqual(cur.wd![k], { o: 60 });
  cur = advanceWikidata(cur, k, 12, 60); assert.deepEqual(cur.wd![k], { o: 72, done: true });
  const w = pickWikidata(new Map(), cur, { regions: ["GH"], topics: [] }, 2);
  assert.ok(!w.some((x) => x.key === k), "a finished Wikidata cell is not read again"); assert.equal(w[0].code, "GH"); assert.notEqual(w[1].code, "GH", "one country per pick");
}

// ---- quality before insert
{
  assert.equal(judgePage(page("https://a.example", LONG)).ok, true);
  assert.equal(judgePage(page("https://a.example", LONG, { status: 404 })).reason, "HTTP 404");
  assert.match(judgePage(page("https://a.example", "", { status: null, error: "timeout" })).reason, /unreachable/);
  assert.match(judgePage(page("https://a.example", LONG, { parked: "page says \"buy this domain\"" })).reason, /^parked/);
  assert.equal(judgePage(page("https://a.example", "short")).ok, false);
  assert.equal(judgePage(page("https://a.example", `${LONG} casino bonus. Best casino. Casino slots.`)).reason, "spam signals");
  const p2p = judgePage(page("https://a.example", `${LONG} Sponsored posts start at $150. Paid guest posts from $90 per post.`));
  assert.equal(p2p.ok, true); assert.equal(p2p.pay_to_play, true); assert.match(String(p2p.cost_note), /Its page says/);
  const fee = judgePage(page("https://a.example", `${LONG} An entry fee of $25 applies.`)); assert.equal(fee.pay_to_play, false); assert.match(String(fee.cost_note), /entry fee/);
  assert.match(pagePassage(LONG), /story tips/);
}

// ---- scope carries evidence (global only with a page quote; else regions or unknown)
{
  const base = { name: "Talk Show", url: "https://talkshow.example", country: null, regionHint: null };
  assert.deepEqual(scopeFor(base, { title: "Talk Show", text: LONG }).geographies, ["unknown"]);
  assert.deepEqual(scopeFor({ ...base, name: "Accra Business Awards" }, null).geographies, ["GH"], "its own name says where");
  assert.deepEqual(scopeFor({ ...base, country: { code: "NG", item: "Q9" } }, null).geographies, ["NG"]);
  assert.match(scopeFor({ ...base, country: { code: "NG", item: "Q9" } }, null).note, /Wikidata lists its country as Nigeria \(Q9\)/);
  const hint = { label: "Ghana", codes: ["GH"] };
  assert.deepEqual(scopeFor({ ...base, regionHint: hint }, { title: "Talk Show", text: `${LONG} We once had a guest from Ghana.` }).geographies, ["unknown"], "one passing mention is not scope");
  assert.deepEqual(scopeFor({ ...base, regionHint: hint }, { title: "Talk Show Ghana", text: LONG }).geographies, ["GH"]);
  assert.deepEqual(scopeFor({ ...base, regionHint: { label: "West Africa", codes: ["GH", "NG", "SN", "CI"] } }, { title: "x", text: `${LONG} West Africa founders. West Africa stories.` }).geographies, ["West Africa"]);
  const g = scopeFor(base, { title: "x", text: `${LONG} We feature founders from anywhere in the world, open to all.` });
  assert.deepEqual(g.geographies, ["global"]); assert.ok(g.quote && /open to all|anywhere/.test(g.quote), "the quote is kept as evidence");
  // a row the matcher reads back has the same scope
  const row = growthRow(toCandidate({ url: "https://talkshow.example/guests", name: "Talk Show", category: "podcast", place_type: "guest_podcast", via: "exa", from: null, regionHint: hint, query: "q", mission: "coverage:podcast" })!,
    judgePage(page("https://talkshow.example/guests", `${LONG} Apply to be a guest on the show about agriculture.`, { title: "Talk Show Ghana" })), { discoveredBy: "coverage:podcast", topics: ["agriculture", "fashion"] });
  assert.equal(placeScope(row).scope, "regional"); assert.deepEqual(row.geographies, ["GH"]);
  assert.equal(row.counted, false); assert.equal(row.freshness_state, "seed_unverified"); assert.equal(row.discovered_by, "coverage:podcast");
  assert.ok(row.audience_topics.includes("agriculture") && !row.audience_topics.includes("fashion"), "only fields its page names");
  assert.match(row.fit_notes, /regional: its page names Ghana in its title; Found by the search "q"/);
  assert.equal(row.pay_to_play, null);
}

// ---- in-memory bank: dedupe on place_key and domain+category; inserts race-safe
type Row = Record<string, any>;
function bankDb(T: Record<string, Row[]>) {
  let seq = 1; const dec = (v: string) => decodeURIComponent(v).replace(/^"|"$/g, "");
  const match = (r: Row, qs: string) => { for (const part of qs.split("&")) { const i = part.indexOf("="); if (i < 0) continue; const k = part.slice(0, i); const rest = part.slice(i + 1);
    if (["select", "order", "limit", "or"].includes(k)) continue; const op = rest.slice(0, rest.indexOf(".")); const v = rest.slice(rest.indexOf(".") + 1);
    if (op === "eq" && String(r[k]) !== dec(v)) return false;
    if (op === "in" && !v.replace(/^\(|\)$/g, "").split(",").map(dec).includes(String(r[k]))) return false;
    if (op === "not" && v === "is.null" && r[k] == null) return false; }
    return true; };
  const calls = { insert: 0, select: 0 };
  return { calls, T,
    async select(t: string, q: string) { calls.select++; const lim = /limit=(\d+)/.exec(q); const rows = (T[t] ?? []).filter((r) => match(r, q)); return lim ? rows.slice(0, Number(lim[1])) : rows; },
    async insert(t: string, rows: any) { calls.insert++; const list = Array.isArray(rows) ? rows : [rows]; const out: Row[] = []; T[t] ??= [];
      for (const r of list) { if (t === "destinations" && T[t].some((x) => x.place_key === r.place_key)) continue;
        if (t === "destinations" && r.domain && T[t].some((x) => x.domain === r.domain && x.category === r.category)) { const e: any = new Error("dup"); e.code = "23505"; throw e; }
        const row = { id: `00000000-0000-4000-8000-${String(seq++).padStart(12, "0")}`, ...r }; T[t].push(row); out.push(row); }
      return out; },
    async update(t: string, q: string, p: any) { const rows = (T[t] ?? []).filter((r) => match(r, q)); for (const r of rows) Object.assign(r, p); return rows; },
    async rpc() { return null as any; },
  };
}
{
  const db = bankDb({ destinations: [{ id: "d1", place_key: "known.example", domain: "known.example", category: "podcast" }, { id: "d2", place_key: "other.example/x", domain: "other.example", category: "award" }] });
  const mk = (url: string, category = "podcast") => toCandidate({ url, name: url, category, place_type: null, via: "exa", from: null, mission: "m" })!;
  const s = await splitKnown(db, [mk("https://known.example"), mk("https://other.example/y", "award"), mk("https://other.example/z"), mk("https://new.example"), mk("https://new.example/about")]);
  assert.equal(s.dup, 2, "same key, or same domain for the same kind"); assert.deepEqual(s.fresh.map((c) => c.url), ["https://other.example/z", "https://new.example"], "a known domain under a new kind is new; one per site");
  const pages: Record<string, PageRead> = { "https://other.example/z": page("https://other.example/z", LONG), "https://new.example": page("https://new.example", "tiny") };
  const r = await checkAndBank(db, async (u) => pages[u], s.fresh, { discoveredBy: "t" });
  assert.deepEqual([r.added, r.rejected, r.checked], [1, 1, 2]); assert.ok(r.byUrl["https://other.example/z"]);
  // a race on domain+category is a duplicate, never an error
  const raced = await insertRows(db, [{ place_key: "other.example/w", domain: "other.example", category: "podcast" }, { place_key: "fresh2.example", domain: "fresh2.example", category: "podcast" }]);
  assert.deepEqual([raced.ids.length, raced.dup], [1, 1]);
}

// ---- free press scan routes: kinds from title and address
assert.deepEqual(routeCategory("Be a guest on The Founder Show podcast", "https://x.example/guest"), { category: "podcast", place_type: "guest_podcast" });
assert.equal(routeCategory("Write for us", "https://x.example/write-for-us")!.category, "contributed_article");
assert.equal(routeCategory("DevConf 2027 call for speakers", "https://x.example/cfp")!.category, "speaking_event");
assert.equal(routeCategory("About us", "https://x.example/about"), null, "not a place kind = not banked");

// ---- top-up: today's kind rotates through the ladder; the query is the subject's region and field
{
  const days = Array.from({ length: KINDS.length }, (_, i) => topupKind(new Date(Date.UTC(2026, 11, 5 + i))).id);
  assert.equal(new Set(days).size, KINDS.length, "ten days cover the ladder");
  const q = topupQuery({ regions: ["Ghana"], topics: ["event ushering"] }, new Date(Date.UTC(2026, 11, 5)))!;
  assert.match(q.query, /Ghana/); assert.match(q.query, /event ushering/); assert.equal(q.region!.id, "GH");
  assert.equal(topupQuery({ regions: [], topics: [] }, new Date()), null, "no region and no field = no top-up");
}

// ---- planning top-up end to end on a mock: thin pool -> one search, checked finds banked, verified ones join the plan
{
  const SID = "11111111-1111-4111-8111-111111111111"; const SCAN = "22222222-2222-4222-8222-222222222222";
  const profile = { entity_kind: "company", segments: ["local_service"], topics: ["event ushering"], regions: ["Ghana"], one_line: "Ushering agency in Accra." };
  const db = bankDb({ subjects: [{ id: SID, active_scan_id: SCAN }], briefs: [{ id: "b1", scan_id: SCAN, version: 1, content: { subject: "Kate", firm: { profile, places: { team: [], bank: [] } } } }],
    matches: [], destinations: [{ id: "d9", place_key: "known.example", domain: "known.example", category: "award", geographies: ["GH"] }] });
  const searches: any[] = [];
  const exa: any = { search: async (key: string, s: any) => { searches.push({ key, ...s }); return [{ url: "https://ghanaeventsawards.example/enter", title: "Ghana Events Awards: enter" }, { url: "https://known.example", title: "Known" }, { url: "https://dead.example", title: "Dead" }]; } };
  const fetcher = async (u: string) => u.includes("dead") ? page(u, "", { status: 503 }) : page(u, `${LONG} Event ushering and protocol firms in Ghana can enter. Ghana's events industry awards.`, { title: "Ghana Events Awards" });
  const wd = async () => ({ results: { bindings: [{ item: { value: "http://www.wikidata.org/entity/Q77" }, itemLabel: { value: "Accra Daily" }, site: { value: "https://accradaily.example" } }] } });
  const day = new Date(Date.UTC(2026, 11, 6)); // contributed-article day; Wikidata reads incubators and accelerators
  const t = await topUpPool(db as any, SID, { exa, fetcher, wikidata: wd as any, now: day });
  assert.equal(t.thin, true); assert.equal(searches.length, 1); assert.equal(searches[0].key, `topup:${SID}:2026-12-06`, "one search a subject a day (the key dedupes)");
  assert.equal(t.new, 2, "the Exa find and the Wikidata accelerator"); assert.equal(t.dup, 1); assert.equal(t.rejected, 1);
  const added = db.T.destinations.filter((d) => t.ids.includes(d.id));
  assert.ok(added.every((d) => d.discovered_scan === SCAN && d.counted === false && d.geographies[0] === "GH"), "linked to the subject's scan, unverified, scoped to Ghana with evidence");
  assert.ok(added.some((d) => /found for a event ushering subject in Ghana/.test(d.fit_notes)));
  // the Place Verifier passed them (simulated): they join the plan's pool, ahead of the brief's own list
  for (const d of added) Object.assign(d, { verify_status: "verified" });
  const pool = (await planPool(db as any, SID, t.ids))!;
  const byName = (n: RegExp) => added.find((d) => n.test(d.name))!.id;
  assert.deepEqual(pool.seeds.filter((s) => s.destination_id).map((s) => s.destination_id), [byName(/Ghana Events/)],
    "a verified top-up find that fits becomes a seed; the accelerator (for startups) does not fit an ushering agency, the fit gate still holds");
  assert.equal((await planPool(db as any, SID, []))!.seeds.length, 0, "without the top-up ids the pool stays as the brief left it");
  const plan = await runMatchPlan(db as any, SID, { exa: null, llm: null, extraBankIds: t.ids });
  assert.equal(plan.existing, 0); assert.equal((plan as any).deferred, 1, "shared places still wait for the per-subject judge (no model here = not queued)");
  // a pool that is not thin is left alone
  for (let i = 0; i < GROWTH_CAPS.topupThin; i++) db.T.briefs[0].content.firm.places.team.push({ id: `33333333-3333-4333-8333-00000000000${i}`, name: `T${i}`, url: `https://t${i}.example`, category: "podcast" });
  const again = await topUpPool(db as any, SID, { exa, fetcher, now: day });
  assert.equal(again.thin, false); assert.equal(searches.length, 1, "no search when the pool is full");
}

// ---- free press scan: routes saved to the bank, linked to the scan and to their opportunity rows
{
  const SCAN = "44444444-4444-4444-8444-444444444444";
  const db = bankDb({ destinations: [{ id: "dk", place_key: "known-pod.example/guests", domain: "known-pod.example", category: "podcast" }],
    opportunities: [{ id: "o1", url: "https://newpod.example/be-a-guest", name: "Be a guest on New Pod" }, { id: "o2", url: "https://known-pod.example/guests", name: "Known Pod podcast guests" },
      { id: "o3", url: "https://about.example/team", name: "Our team" }, { id: "o4", url: "https://deadpod.example/podcast", name: "Dead podcast" }] });
  const fetcher = async (u: string) => u.includes("deadpod") ? page(u, "", { status: 404 }) : page(u, `${LONG} Apply to be a guest on our podcast.`);
  const r = await bankScanRoutes(db as any, { scanId: SCAN, themes: [] }, db.T.opportunities as any, fetcher);
  assert.deepEqual([r.added, r.rejected, r.linked], [1, 1, 2]);
  const fresh = db.T.destinations.find((d) => d.place_key === "newpod.example/be-a-guest")!;
  assert.equal(fresh.discovered_scan, SCAN); assert.equal(fresh.discovered_by, "free_scan:opportunity"); assert.equal(fresh.category, "podcast"); assert.deepEqual(fresh.geographies, ["unknown"], "no evidence = unknown, never global");
  assert.equal(db.T.opportunities.find((o) => o.id === "o1")!.destination_id, fresh.id); assert.equal(db.T.opportunities.find((o) => o.id === "o2")!.destination_id, "dk");
  assert.equal(db.T.opportunities.find((o) => o.id === "o3")!.destination_id, undefined, "not a place kind = not banked");
}

console.log("bank-growth: ok");
