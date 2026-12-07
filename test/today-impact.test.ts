/**
 * Today with impact (2026-12-06, lab/today-impact 89141da): the pure builder (every value with its source, honest zero and
 * pending states, rows only when their job has data), the authority client (Open PageRank via the VPS relay, no-op without a
 * key), the CrUX fold, the mentions sweep (nothing counts without a live read), and Sam's look bans on the rendered page:
 * no shadows, gradients, blur, pulses, edge strips or letter avatars; no dashes, "Founder" or the b-word in customer copy.
 * No network: every fetch and read is a mock.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildImpact, buildLadder, median, nextMonthly, nextWeekly, snapshotMetrics, type ImpactRows } from "../src/lib/impact-view.ts";
import { authorityRows, cruxFold, domainOf, oprConfig, oprLookup, parseBulk, runAuthority } from "../src/lib/authority.ts";
import { gdeltCandidates, hnCandidates, pickCandidates, readCandidate, sweepSubject, isoWeek, mentionsOpKey, poolStop, weakName } from "../src/lib/mentions.ts";
import { BudgetDenied } from "../src/lib/budget.ts";
import { buildToday } from "../src/lib/today-view.ts";
import { todayNativePage } from "../src/lib/today-native.ts";
import { todayCss, todayJs } from "../src/pages/today.gen.ts";
import { smooth } from "../src/lib/today-kit.ts";

type Obj = Record<string, any>;
const NOW = new Date("2026-12-06T07:41:00Z");
const SID = "00000000-0000-4000-8000-00000000a001";
const FLAGS_OFF = { proof: false, authority: false, mentions: false, aiCitations: false };
const FLAGS_ON = { proof: true, authority: true, mentions: true, aiCitations: true };

// ---------- fixtures: rows shaped like the tables (lab/today-impact/build.py month 2, invented, never shipped) ----------
const P: [string, string, string, string, string, string][] = [ // day, outlet, host, item, label, rel
  ["2026-10-16", "BetaList", "betalist.com", "listing", "owned", ""], ["2026-10-18", "SaaSHub", "saashub.com", "listing", "owned", "nofollow"],
  ["2026-10-29", "Uneed", "uneed.best", "showcase", "owned", ""], ["2026-11-03", "Product Hunt", "producthunt.com", "showcase", "owned", "nofollow"],
  ["2026-11-24", "Bookkeeping Today", "bookkeepingtoday.com", "article", "earned", ""], ["2026-12-06", "The Fintech Times", "thefintechtimes.com", "journalist_email", "earned", ""],
];
const placements = P.map(([d, o, h, , lab, rel], i) => ({ id: `p${i}`, url: `https://${h}/kestrel`, outlet: o, label: lab, link_rel: rel, observed_at: `${d}T06:10:00Z`, verification: "supported" }));
const results = P.map(([d, o, h, it], i) => ({ created_at: `${d}T06:10:00Z`, refs: { placement_id: `p${i}`, item: it, url: `https://${h}/kestrel`, place: o, found_at: `${d}T06:10:00Z`, match: "link",
  snippet: i === 5 ? "Most freelancers do not need more software. They need to get paid on time \u2014 Kestrel." : null } }));
const mentions = [
  { url: "https://medium.com/x", host: "medium.com", found_via: "exa", match: "name", link_rel: "", first_seen_at: "2026-10-26T05:00:00Z", live: true },
  { url: "https://news.ycombinator.com/item?id=1", host: "news.ycombinator.com", found_via: "hn", match: "link", link_rel: "nofollow", first_seen_at: "2026-11-16T05:00:00Z", live: true },
  { url: "https://smallbizdaily.net/a", host: "smallbizdaily.net", found_via: "gdelt", match: "name", link_rel: "", first_seen_at: "2026-12-01T05:00:00Z", live: true },
];
const authority = [
  { domain: "kestrelbooks.app", source: "openpagerank", score: 2.9, as_of: "2026-12-01", history: [{ date: "2026-09-01", open_page_rank: 2.1 }, { date: "2026-10-01", open_page_rank: 2.1 }, { date: "2026-11-01", open_page_rank: 2.6 }] },
  ...P.map(([, , h], i) => ({ domain: h, source: "openpagerank", score: [5.2, 4.9, 4.1, 7.1, 4.4, 6.1][i], as_of: "2026-12-01", crux_bucket: [100000, 100000, 1000000, 1000, null, 100000][i], history: [] })),
];
const ai: Obj[] = [];
for (const [w, named, cited] of [[0, 1, 0], [1, 3, 1]] as const) for (let q = 0; q < 4; q++) for (const e of ["exa_answer", "model:balanced"])
  ai.push({ run_id: `run${w}`, run_at: `2026-1${1 + w}-0${2 + w}T03:00:00Z`, engine: e, model: e === "exa_answer" ? null : "google/gemini-2.5-flash", mentioned: q * 2 + (e !== "exa_answer" ? 1 : 0) < named, cited: e === "exa_answer" && q < cited, misread: false, error: null });
const base: ImpactRows = {
  subject: { id: SID, name: "Kestrel Books", site: "kestrelbooks.app", plan: "pro" }, firstScanAt: "2026-10-12T09:20:00Z", planStart: "2026-10-13T06:00:00Z",
  scores: [{ total: 31, created_at: "2026-10-12T09:20:00Z" }, { total: 54, created_at: "2026-12-05T06:00:00Z" }],
  placements, results, items: [{ item: "award_entry", place: "Freelancer Tools Awards", dom: "freelancertools.org", state: "ready" }, { item: "listing", place: "Capterra", dom: "capterra.com", state: "ready" }],
  planPlaces: 3, mentions, authority, ai, snapshots: [], outsideFirst: 2, now: NOW, tz: "Europe/Nicosia", flags: { ...FLAGS_OFF, aiCitations: true },
};

// ---------- 1. results state: every value from rows, with its source ----------
{
  const v = buildImpact(base);
  assert.equal(v.state, "results");
  assert.ok(v.hero.kind === "results");
  if (v.hero.kind === "results") {
    assert.equal(v.hero.value.value, 2 + 6, "places that feature you = outside pages at the first scan + distinct live hosts");
    assert.equal(v.hero.base.value, 2); assert.equal(v.hero.delta, 6); assert.equal(v.hero.week, 8);
    assert.ok(v.hero.series && v.hero.series.values[0] === 2 && v.hero.series.values[v.hero.series.values.length - 1] === 8, "climb from the first scan to today");
    assert.ok(v.hero.series!.values.every((x, i, a) => i === 0 || x >= a[i - 1]), "the climb never goes down for live places");
    assert.deepEqual(v.hero.series!.marks.map((m) => m[1]), ["First listing", "First article"]);
    assert.ok(v.hero.value.source.length > 10);
  }
  const t = Object.fromEntries(v.tiles.map((x) => [x.key, x]));
  assert.deepEqual(Object.keys(t).sort(), ["ai", "authority", "featured", "links", "mentions"], "Pro month 2: the five rows the lab shows");
  // links: placements found as links plus mention pages that link; nofollow, ugc and sponsored counted apart
  assert.equal(t.links.value.value, 7); assert.match(t.links.detail, /^4 pass authority\. 3 are nofollow, ugc or sponsored, counted apart\.$/);
  assert.equal(t.mentions.value.value, 9); assert.match(t.mentions.detail, /2 new this week/);
  assert.equal(t.ai.value.value, 3); assert.equal(t.ai.unit, "of 8"); assert.deepEqual(t.ai.ring!.filter((s) => s === "cit").length, 1);
  assert.equal(t.ai.delta, "+2", "AI answers: change since the first run");
  assert.equal(t.authority.value.value, 2.9); assert.equal(t.authority.gauge!.base, 2.1, "authority at the first scan month from the history");
  assert.equal(t.featured.value.value, 5.1, "median Open PageRank of the places that featured you");
  assert.match(t.featured.detail, /^Highest: producthunt\.com at 7\.1\. 4 are among the 100,000 most visited sites in Chrome\.$/);
  for (const x of v.tiles) assert.ok(x.value.source && x.value.source.length > 5, `${x.key} carries its source`);
  assert.equal(v.top?.outlet, "The Fintech Times"); assert.equal(v.top?.url, "https://thefintechtimes.com/kestrel"); assert.equal(v.top?.title, "You are featured on The Fintech Times"); assert.equal(v.top?.lede, "Earned coverage. Found on the page on 6 Dec.");
  assert.ok(!/[\u2013\u2014]/.test(v.top!.snippet ?? ""), "the passage has no dashes");
  assert.equal(v.pending.length, 0, "every job has data: nothing waits");
  const m = snapshotMetrics(v); assert.equal(m.places_live.value, 8); assert.ok(m.links && m.authority && m.ai, "a snapshot keeps every metric with its source");
}

// ---------- 2. day 3, flags off: honest, never a zero that looks like a result, nothing from a job that is off ----------
const early: ImpactRows = { ...base, subject: { ...base.subject, name: "Aloya CY", site: "aloya.cy", plan: "starter" }, firstScanAt: "2026-11-25T13:00:00Z", planStart: "2026-12-04T04:14:00Z",
  scores: [{ total: 22, created_at: "2026-11-25T13:00:00Z" }, { total: 35, created_at: "2026-11-26T21:21:00Z" }], placements: [], results: [], mentions: [], authority: [], ai: [], outsideFirst: 0,
  items: [{ item: "listing", place: "Cyprus Tech Ecosystem Map", dom: "thetechisland.org", state: "approved" }, { item: "showcase", place: "software.gallery", dom: "software.gallery", state: "ready" },
    { item: "podcast_guest", place: "Made In Cyprus Podcast", dom: "podcasts.apple.com", state: "ready" }], flags: FLAGS_OFF };
{
  const v = buildImpact(early);
  assert.equal(v.state, "early");
  assert.ok(v.hero.kind === "early" && v.hero.day === 3, "day 3 since the plan started");
  if (v.hero.kind === "early") { assert.deepEqual(v.hero.chips.map((c) => c.label), ["Brief score 35"]); assert.equal(v.hero.proof, null, "no proof track while PROOF_ENABLED is off"); }
  const keys = v.tiles.map((x) => x.key);
  assert.deepEqual(keys, ["places", "score"], "only rows with data: places in flight and the brief score");
  const places = v.tiles[0];
  assert.equal(places.value.value, 0); assert.equal(places.unit, "live"); assert.equal(places.delta, "Baseline", "a zero is labelled as the baseline, never a result");
  assert.equal(places.detail, "1 approved and 2 ready for your yes. 3 more places in your plan.");
  assert.equal(v.pending.length, 0, "jobs that are off show nothing, not even a wait");
  assert.ok(!keys.includes("links") && !keys.includes("mentions") && !keys.includes("authority") && !keys.includes("ai"));
  assert.equal(v.top, null);
  assert.deepEqual(v.ladder.map((r) => [r.name, r.live, r.flight, r.next]), [["Listings and directories", 0, 1, true], ["Showcases and launches", 0, 1, false], ["Podcasts and talks", 0, 1, false],
    ["Articles and posts", 0, 0, false], ["Journalists", 0, 0, false]]);
  assert.equal(v.ladder[4].note, "Last on the ladder, on Pro", "Starter: journalists are on Pro (plan-caps journalists false)");
}
// flags on, no data yet: rows wait with the date of their first reading
{
  const v = buildImpact({ ...early, subject: { ...early.subject, plan: "pro" }, flags: FLAGS_ON });
  assert.deepEqual(v.pending.map((p) => [p.key, p.whenLabel]), [["links", "First count"], ["mentions", "First sweep"], ["ai", "First check"], ["authority", "First reading"]]);
  assert.match(v.pending[0].when, /^Mon 7 Dec$/, "the first Monday sweep");
  assert.match(v.pending[3].when, /^Wed 2 Dec$|^\w{3} 2 Jan$/, "the authority job runs on the 2nd");
  assert.ok(v.hero.kind === "early" && v.hero.proof && v.hero.proof.offsets[0] === 0 && v.hero.proof.watch === 90, "Pro watch from plan-caps");
  assert.ok(v.coming.some((c) => c.t === "First impact readings"));
  assert.ok(!v.tiles.some((t) => ["links", "mentions", "authority", "ai"].includes(t.key)), "no zero tiles for jobs that have not run");
}
assert.equal(nextWeekly(NOW, 1, 5, 30).toISOString(), "2026-12-07T03:30:00.000Z", "Monday 05:30 Nicosia");
assert.equal(nextMonthly(NOW).toISOString(), "2027-01-02T02:00:00.000Z", "day 2, 04:00 Nicosia");
assert.equal(median([1, 3, 2]), 2); assert.equal(median([1, 2, 3, 4]), 2.5);
assert.ok(!/NaN/.test(smooth([[0, 10], [10, 10], [20, 5]])), "monotone curve with a flat segment");
assert.equal(buildLadder([], [], "pro")[2].note, "Last on the ladder");

// ---------- 3. the rendered page: Sam's look bans and copy rules ----------
const view = buildToday({
  subject: { id: SID, display_name: "Kestrel Books", primary_url: "https://kestrelbooks.app" }, scans: [{ id: "s1", created_at: "2026-10-12T09:20:00Z", timezone: "Europe/Nicosia" }], activeScanId: "s1",
  briefs: [], scores: [], approvals: [], outreach: [], questions: [{ state: "open" }], matches: [], matchCount: 3, placements, outside: { now: 2, first: null },
  events: [{ seq: 2, kind: "result", message: "Your journalist email to The Fintech Times is live.", refs: {}, customer_visible: true, created_at: "2026-12-06T06:10:00Z" },
    { seq: 1, kind: "approval", message: "Your team checked the 9 places your items went to. Nothing new on 8 of them yet.", refs: {}, customer_visible: true, created_at: "2026-12-06T04:10:00Z" }],
} as any);
const pages = {
  results: todayNativePage(view, { now: NOW, tier: "pro", readOnly: false, proof: true, impact: buildImpact(base) }),
  early: todayNativePage(view, { now: NOW, tier: "starter", readOnly: false, impact: buildImpact({ ...early, flags: FLAGS_ON }) }),
  none: todayNativePage(view, { now: NOW, tier: null, readOnly: false, impact: null }),
};
const BANS: [RegExp, string][] = [
  [/box-shadow|drop-shadow|text-shadow|filter:\s*drop/i, "no shadows"], [/gradient\s*\(/i, "no gradients"], [/backdrop-filter|blur\(/i, "no frosted blur"],
  [/@keyframes\s+[\w-]*(pulse|blink|glow|ping|breathe)/i, "no pulse or blink animations"], [/animation:[^;}]*(pulse|blink|glow|ping)/i, "no pulse animations"],
  [/border-(top|left|right|bottom)\s*:\s*[2-9]px\s+solid\s+var\(--red/i, "no coloured strip on a card edge"], [/class="[^"]*\bmono/i, "no monogram class"],
  [/class="[^"]*\b(fvb|fc|wsf|fv|ws-in|logo|avatar|mi|oi)\b[^"]*"[^>]*>\s*[A-Za-z]{1,2}\s*</, "no letter avatars"],
  [/prefers-color-scheme|invert\(/i, "light only"], [/Geist|"Inter"/, "system font"],
];
for (const [name, h] of Object.entries(pages)) {
  for (const [re, why] of BANS) assert.ok(!re.test(h), `${name}: ${why} (${(re.exec(h) ?? [""])[0]})`);
  const copy = h.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<script>[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
  assert.ok(!/[\u2013\u2014]/.test(copy), `${name}: no dashes in copy`);
  assert.ok(!/Founder/.test(copy), `${name}: no Founder headline`);
  assert.ok(!/backlink/i.test(copy), `${name}: links, never the b-word`);
  assert.ok(!/sample data|illustrative|lorem/i.test(copy), `${name}: nothing illustrative ships`);
}
for (const [re, why] of BANS.slice(0, 6)) { assert.ok(!re.test(todayCss), `css: ${why}`); assert.ok(!re.test(todayJs), `js: ${why}`); }
assert.ok(pages.results.includes('class="hero"') && pages.results.includes('class="chart"') && pages.results.includes('class="ring"') && pages.results.includes('class="gauge"') && pages.results.includes('class="swarm"'), "results: hero, chart, ring, gauge, swarm");
assert.ok(pages.results.includes("Open the live page") && pages.results.includes("Checked on the page") && pages.results.includes("<blockquote>"), "top story clipping with its passage");
assert.ok((pages.results.match(/data-source="[^"]{6,}"/g) ?? []).length >= 6, "every tile and the hero say where their number comes from");
assert.ok(pages.results.includes('class="node won"') && pages.results.includes('class="earned"'), "since yesterday: earned vs did");
assert.ok(pages.early.includes("Your starting line is saved") && pages.early.includes("Waiting for a first reading") && pages.early.includes("First sweep"), "day 3 honest state");
assert.ok(!pages.early.includes('class="chart"') && !pages.early.includes('class="ring"'), "day 3: no chart or AI ring without data");
assert.ok(!pages.none.includes("Your impact") && !pages.none.includes("The ladder"), "no impact view: the rows do not show");
assert.ok(pages.results.includes('class="rail"') && pages.results.includes('class="tabs"'), "rail on desktop, tabs on a phone");
assert.ok(/\.blk\{order:var\(--o\)/.test(todayCss) && /@media \(min-width:1024px\)/.test(todayCss) && /prefers-reduced-motion:reduce/.test(todayCss), "phone order, two columns from 1024px, reduced motion");
assert.ok(!pages.results.includes("/api/fav?sz=64&amp;domain=kestrelbooks") || pages.results.includes("ic g"), "favicons carry a neutral glyph fallback");

// ---------- 4. Open PageRank: relay (key IP locked to the VPS), no-op without a key, batches of 100 ----------
assert.equal(oprConfig({}), null); assert.equal(oprConfig({ AUTHORITY_ENABLED: "false", OPENPAGERANK_API_KEY: "k" }), null, "flag off");
assert.equal(oprConfig({ AUTHORITY_ENABLED: "true" }), null, "flag on, no key and no relay: no-op");
const relay = oprConfig({ AUTHORITY_ENABLED: "true", OPENPAGERANK_RELAY: "true", RUNNER_ENABLED: "true", RUNNER_URL: "https://vps.example/", RUNNER_TOKEN: "t" })!;
assert.equal(relay.url, "https://vps.example/opr/v1/domains/bulk"); assert.equal(relay.via, "relay"); assert.ok(relay.headers.authorization.startsWith("Basic "));
assert.equal(oprConfig({ AUTHORITY_ENABLED: "true", OPENPAGERANK_API_KEY: "k" })!.headers["authorization"], "Bearer k", "direct: key as a Bearer token");
assert.deepEqual(["https://www.Foo.com/x", "bar.io", "nope", ""].map(domainOf), ["foo.com", "bar.io", "", ""]);
const bulk = parseBulk({ as_of: "2026-11-01", results: [{ domain: "a.com", found: true, open_page_rank: 4.567, rank: 10, referring_domains: 5, history: [{ date: "2026-10-01", open_page_rank: 4.2, estimated: false }, { date: "bad", open_page_rank: 1 }] },
  { domain: "b.com", found: false, open_page_rank: null }, { domain: "", found: true, open_page_rank: 3 }] });
assert.equal(bulk.results.length, 2); assert.equal(bulk.results[0].score, 4.57); assert.equal(bulk.results[0].history.length, 1);
assert.deepEqual(authorityRows(bulk, NOW).map((r) => r.domain), ["a.com"], "a domain with no reading is never stored as 0");
{
  const calls: Obj[] = [];
  const f = async (u: string, init?: RequestInit) => { const b = JSON.parse(String(init!.body)); calls.push({ u, n: b.domains.length, auth: (init!.headers as Obj).authorization });
    return new Response(JSON.stringify({ as_of: "2026-11-01", results: b.domains.map((d: string) => ({ domain: d, found: true, open_page_rank: 3 })) }), { status: 200, headers: { "x-domains-remaining": "1000" } }); };
  const r = await oprLookup(f, relay, Array.from({ length: 230 }, (_, i) => `d${i}.com`));
  assert.deepEqual(calls.map((c) => c.n), [100, 100, 30]); assert.equal(r.results.length, 230); assert.equal(r.stopped, null);
  const stop = await oprLookup(async () => new Response("{}", { status: 429 }), relay, ["a.com", "b.com"]); assert.equal(stop.stopped, "http_429", "stops at the first refusal");
  const db = { written: [] as Obj[], select: async () => [], insert: async (_t: string, rows: any) => { db.written.push(...rows); return []; } };
  assert.deepEqual(await runAuthority(db as any, {}, f), { skipped: "off" });
  assert.deepEqual(await runAuthority(db as any, { AUTHORITY_ENABLED: "true" }, f), { skipped: "no_key" });
  const ok = await runAuthority(db as any, { AUTHORITY_ENABLED: "true", OPENPAGERANK_API_KEY: "k" }, f, { domains: ["x.com", "y.com"] });
  assert.equal(ok.written, 2); assert.equal(db.written[0].source, "openpagerank");
}
{ const acc = new Map<string, number>(); const want = new Set(["betalist.com", "g2.com"]);
  for (const l of ["origin,rank", "https://www.betalist.com,100000", "https://betalist.com,10000", "https://g2.com,1000", "https://other.com,1000", "https://g2.com,7"]) cruxFold(acc, l, want);
  assert.deepEqual([...acc.entries()].sort(), [["betalist.com", 10000], ["g2.com", 1000]], "smallest bucket, our domains only, unknown ranks ignored"); }

// ---------- 5. mentions: candidates only, every page read live ----------
const mark = { id: SID, name: "Kestrel Books", domains: ["kestrelbooks.app"] };
const g = gdeltCandidates({ articles: [{ url: "https://news.example/a", title: "A" }, { url: "ftp://x" }] }); assert.deepEqual(g.map((x) => x.url), ["https://news.example/a"]);
const hn = hnCandidates({ hits: [{ objectID: "123", title: "Show HN" }, { objectID: "x" }] }); assert.deepEqual(hn.map((x) => x.url), ["https://news.ycombinator.com/item?id=123"]);
assert.deepEqual(pickCandidates([g, hn, [{ url: "https://kestrelbooks.app/blog", title: null, via: "exa" }, { url: "https://news.example/a#top", title: null, via: "exa" }]], mark, new Set()).map((x) => x.url),
  ["https://news.example/a", "https://news.ycombinator.com/item?id=123"], "own site and repeats dropped");
const page = (url: string, text: string, links: { href: string; text: string }[] = []) => ({ url, final_url: url, status: 200, error: null, title: "T", text, links, via: "fetch" as const, shell: false, blocked: null, parked: null });
{
  const deps = { fetch: async () => new Response("{}"), read: async (u: string) => u.includes("named") ? page(u, "A long read. Kestrel Books helps freelancers get paid on time. More text here.")
    : u.includes("linked") ? page(u, "See our pick.", [{ href: "https://kestrelbooks.app/", text: "Kestrel" }]) : page(u, "Nothing about them here.") };
  const r1 = await readCandidate(deps, { url: "https://blog.example/named", title: null, via: "gdelt" }, mark, NOW);
  assert.ok(r1 && r1.match === "name" && r1.link_rel === "" && r1.found_via === "gdelt" && r1.snippet!.includes("Kestrel Books"));
  const r2 = await readCandidate(deps, { url: "https://blog.example/linked", title: null, via: "exa" }, mark, NOW); assert.ok(r2 && r2.match === "link");
  assert.equal(await readCandidate(deps, { url: "https://blog.example/other", title: null, via: "hn" }, mark, NOW), null, "a candidate that does not show them never counts");
  assert.equal(await readCandidate({ ...deps, read: async (u: string) => ({ ...page(u, "x"), status: 404 }) }, { url: "https://gone.example/named", title: null, via: "hn" }, mark, NOW), null);
  const written: Obj[] = [];
  const db = { select: async () => [], insert: async (_t: string, rows: any) => { written.push(...rows); return []; } };
  const sweepDeps = { ...deps, fetch: async (u: string) => new Response(JSON.stringify(u.includes("gdelt") ? { articles: [{ url: "https://blog.example/named" }, { url: "https://blog.example/other" }] } : { hits: [] })), exa: null };
  const s = await sweepSubject(db as any, sweepDeps, mark, { now: NOW });
  assert.deepEqual([s.candidates, s.read, s.found, s.exa], [2, 2, 1, 0], "no Exa when none is given (Exa spend needs Sam)"); assert.equal(written.length, 1); assert.equal(written[0].url, "https://blog.example/named");
}
// a common one-word name proves nothing by itself: only a link counts, and with no site the subject is skipped (no Exa)
assert.ok(weakName("samuel") && weakName("Google") && !weakName("StaUniverse") && !weakName("KelpWrap") && !weakName("Kestrel Books"));
{
  const weak = { id: SID, name: "samuel", domains: [] as string[] }; let exaCalls = 0;
  const sk = await sweepSubject({ select: async () => [], insert: async () => [] } as any, { fetch: async () => new Response("{}"), read: async (u: string) => page(u, "samuel"), exa: async () => { exaCalls++; return []; } }, weak, { now: NOW });
  assert.equal(sk.skipped, "name_too_common"); assert.equal(exaCalls, 0, "no Exa for a subject we cannot tell apart");
  const g1 = { id: SID, name: "Google", domains: ["google.com"] };
  const rd = { fetch: async () => new Response("{}"), read: async (u: string) => u.includes("linked") ? page(u, "x", [{ href: "https://google.com/", text: "g" }]) : page(u, "I used Google today.") };
  assert.equal(await readCandidate(rd, { url: "https://blog.example/named", title: null, via: "hn" }, g1, NOW), null, "name alone does not count for a one-word name");
  assert.ok((await readCandidate(rd, { url: "https://blog.example/linked", title: null, via: "hn" }, g1, NOW))?.match === "link", "a link still counts");
}
// one Exa search per subject per week: the op key carries the ISO week, so the guard refuses a second one that week
assert.equal(isoWeek(new Date("2026-12-07T03:30:00Z")), "2026-W50"); assert.equal(isoWeek(new Date("2026-12-13T21:00:00Z")), "2026-W50");
assert.equal(isoWeek(new Date("2026-12-14T00:00:00Z")), "2026-W51"); assert.equal(isoWeek(new Date("2027-01-01T00:00:00Z")), "2026-W53");
assert.equal(mentionsOpKey("s1", new Date("2026-12-07T00:00:00Z")), mentionsOpKey("s1", new Date("2026-12-11T00:00:00Z")), "same week, same key");
{
  const keys: string[] = []; const db = { select: async () => [], insert: async () => [] };
  const fetchNo = async () => new Response(JSON.stringify({}));
  const ok = await sweepSubject(db as any, { read: async (u: string) => page(u, "x"), fetch: fetchNo, exa: async (k: string) => { keys.push(k); return [{ url: "https://blog.example/x" }]; } }, mark, { now: new Date("2026-12-07T03:30:00Z") });
  assert.equal(ok.exa, 1); assert.deepEqual(keys, [`mentions:${SID}:2026-W50:exa`]);
  // pool low: the guard refuses, nothing spent, the sweep still finishes on GDELT and HN, and the run knows to stop Exa
  const low = await sweepSubject(db as any, { read: async (u: string) => page(u, "x"), fetch: fetchNo, exa: async () => { throw new BudgetDenied("cap_exceeded:exa:ladder"); } }, mark, { now: NOW });
  assert.equal(low.exa, 0); assert.equal(low.exa_denied, "cap_exceeded:exa:ladder"); assert.ok(poolStop(low.exa_denied));
  const dup = await sweepSubject(db as any, { read: async (u: string) => page(u, "x"), fetch: fetchNo, exa: async () => { throw new BudgetDenied("duplicate_operation_key"); } }, mark, { now: NOW });
  assert.equal(dup.exa, 0); assert.ok(!poolStop(dup.exa_denied), "already searched this week: no spend, other subjects go on");
}

// ---------- 6. flags: SUBMISSIONS_LIVE and EMAIL_SEND_LIVE stay off (they send outward in a customer's name); the rest are on; plan caps untouched ----------
{
  const w = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  // Sam's yeses 2026-12-06: AUTHORITY 22:29, MENTIONS 23:10, PROOF / AI_CITATIONS / NEEDS_YOU / RAPID_REACTION 23:14 EET
  // Sam's yes 2026-12-07 22:23 EET: social mentions and Rapid Reaction signals through Monid's free tier, key on the VPS relay
  for (const f of ["AUTHORITY_ENABLED", "MENTIONS_ENABLED", "PROOF_ENABLED", "AI_CITATIONS_ENABLED", "NEEDS_YOU_ENABLED", "RAPID_REACTION_ENABLED", "SOCIAL_MENTIONS_ENABLED", "MONID_RELAY"]) assert.match(w, new RegExp(`"${f}":\\s*"true"`), `${f} is on`);
  assert.ok(!/monid_live_/.test(w), "no Monid key in wrangler.jsonc");
  for (const f of ["SUBMISSIONS_LIVE", "EMAIL_SEND_LIVE"]) assert.match(w, new RegExp(`"${f}":\\s*"false"`), `${f} stays false`);
  const caps = readFileSync(new URL("../src/lib/plan-caps.ts", import.meta.url), "utf8");
  assert.match(caps, /ai_citation_queries: 0, ai_citation_runs_per_week: 0 },/, "Starter AI checks stay 0 until Sam decides");
}
console.log("today-impact.test: ok");
