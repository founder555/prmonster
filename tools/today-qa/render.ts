// Renders Today with fixture rows (invented sample customer, never shipped) to static HTML for the Playwright QA (shot.py).
// Usage: npx tsx tools/today-qa/render.ts <outdir>
import { writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { buildImpact, type ImpactRows } from "../../src/lib/impact-view";
import { buildToday } from "../../src/lib/today-view";
import { todayNativePage } from "../../src/lib/today-native";
const out = process.argv[2] ?? "/tmp/today-qa"; mkdirSync(out, { recursive: true });
const NOW = new Date("2026-12-06T07:41:00Z"); const SID = "00000000-0000-4000-8000-00000000a001";
const P: [string, string, string, string, string, string][] = [
  ["2026-10-16", "BetaList", "betalist.com", "listing", "owned", ""], ["2026-10-18", "SaaSHub", "saashub.com", "listing", "owned", "nofollow"],
  ["2026-10-21", "AlternativeTo", "alternativeto.net", "listing", "owned", "ugc nofollow"], ["2026-10-29", "Uneed", "uneed.best", "showcase", "owned", ""],
  ["2026-11-03", "Product Hunt", "producthunt.com", "showcase", "owned", "nofollow"], ["2026-11-06", "G2", "g2.com", "listing", "owned", "nofollow"],
  ["2026-11-19", "Dealroom", "dealroom.co", "listing", "owned", ""], ["2026-11-24", "Bookkeeping Today", "bookkeepingtoday.com", "article", "earned", ""],
  ["2026-12-06", "The Fintech Times", "thefintechtimes.com", "journalist_email", "earned", ""],
];
const placements = P.map(([d, o, h, , lab, rel], i) => ({ id: `p${i}`, url: `https://${h}/kestrel`, outlet: o, label: lab, link_rel: rel, observed_at: `${d}T06:10:00Z`, verification: "supported" }));
const results = P.map(([d, o, h, it], i) => ({ created_at: `${d}T06:10:00Z`, refs: { placement_id: `p${i}`, item: it, url: `https://${h}/kestrel`, place: o, found_at: `${d}T06:10:00Z`, match: "link",
  snippet: i === P.length - 1 ? "Most freelancers do not need more software. They need to get paid on time." : null } }));
const mentions = [["2026-10-26", "medium.com", "exa", "name", ""], ["2026-11-16", "news.ycombinator.com", "hn", "link", "nofollow"], ["2026-11-23", "reddit.com", "gdelt", "name", ""], ["2026-12-01", "crunchbase.com", "exa", "link", ""]]
  .map(([d, h, v, m, r]) => ({ url: `https://${h}/x`, host: h, found_via: v, match: m, link_rel: r, first_seen_at: `${d}T05:00:00Z`, live: true }));
const scores = [3.4, 4.9, 5.6, 4.1, 7.1, 6.8, 5.5, 4.4, 6.1];
const authority = [{ domain: "kestrelbooks.app", source: "openpagerank", score: 2.9, as_of: "2026-12-01", history: [{ date: "2026-10-01", open_page_rank: 2.1 }, { date: "2026-11-01", open_page_rank: 2.6 }] },
  ...P.map(([, , h], i) => ({ domain: h, source: "openpagerank", score: scores[i], as_of: "2026-12-01", crux_bucket: [100000, 100000, 10000, null, 1000, 10000, 100000, null, 100000][i], history: [] }))];
const ai: any[] = [];
for (const [w, named, cited] of [[0, 1, 0], [1, 5, 3]] as const) for (let q = 0; q < 8; q++) for (const e of ["exa_answer", "model:balanced"])
  ai.push({ run_id: `run${w}`, run_at: `2026-1${1 + w}-0${2 + w}T03:00:00Z`, engine: e, model: e === "exa_answer" ? null : "google/gemini-2.5-flash", mentioned: q * 2 + (e !== "exa_answer" ? 1 : 0) < named, cited: e === "exa_answer" && q < cited, misread: false, error: null });
const flags = { proof: true, authority: true, mentions: true, aiCitations: true };
const rowsA: ImpactRows = { subject: { id: SID, name: "Kestrel Books", site: "kestrelbooks.app", plan: "pro" }, firstScanAt: "2026-10-12T09:20:00Z", planStart: "2026-10-13T06:00:00Z",
  scores: [{ total: 31, created_at: "2026-10-12T09:20:00Z" }, { total: 54, created_at: "2026-12-05T06:00:00Z" }], placements, results,
  items: [{ item: "award_entry", place: "Freelancer Tools Awards", dom: "", state: "ready" }, { item: "podcast_guest", place: "The Solo Business", dom: "podcasts.apple.com", state: "ready" }, { item: "listing", place: "Capterra", dom: "capterra.com", state: "ready" }, { item: "data_story", place: "Late invoices survey", dom: "", state: "approved" }],
  planPlaces: 3, mentions, authority, ai, snapshots: [], outsideFirst: 2, now: NOW, tz: "Europe/Nicosia", flags };
const o = (n: number, name: string, url: string, type: string, item: string, parts: any[], ph: string[]) => ({ id: `c0000000-0000-4000-8000-00000000000${n}`, state: "awaiting_approval", origin: "pitch_desk", place: { name, url, item_type: item }, place_type: type, draft: { parts, placeholders: ph }, body_hash: `h${n}`, created_at: "2026-12-06T04:04:00Z" });
const outreach = [o(1, "Freelancer Tools Awards 2027", "https://freelancertools.example/apply", "program_application", "award_entry", [{ key: "category", text: "Best tool for solo businesses" }, { key: "result", text: "[One result a customer got, in numbers]" }], ["[One result a customer got, in numbers]"]),
  o(2, "The Solo Business", "https://podcasts.apple.com/solo", "podcast_guest", "podcast_guest", [], []), o(3, "Capterra", "https://capterra.com/add", "directory_listing", "listing", [], [])];
const approvals = outreach.map((x, i) => ({ id: `a000000${i}-0000-4000-8000-000000000001`, subject_id: SID, kind: "outreach", ref_id: x.id, state: "pending", title: x.place.name, route_rank: 10 + i, requested_at: "2026-12-06T04:04:00Z", payload_hash: x.body_hash }));
const events = [{ seq: 5, kind: "result", message: "You are featured on The Fintech Times. Found on the page. It links to your site.", refs: {}, customer_visible: true, created_at: "2026-12-06T04:10:00Z" },
  { seq: 4, kind: "approval", message: "Your team prepared an award entry for Freelancer Tools Awards 2027. It is ready for your approval.", refs: {}, customer_visible: true, created_at: "2026-12-06T04:04:00Z" },
  { seq: 3, kind: "result", message: "Bookkeeping Today added a link to your site. Your team asked after it named you without one.", refs: {}, customer_visible: true, created_at: "2026-12-05T16:00:00Z" },
  { seq: 2, kind: "note", message: "Your team checked the 9 places your items went to. Nothing new on 8 of them yet.", refs: {}, customer_visible: true, created_at: "2026-12-05T15:00:00Z" }];
const base = { subject: { id: SID, display_name: "Kestrel Books", primary_url: "https://kestrelbooks.app" }, scans: [{ id: "s1", created_at: "2026-10-12T09:20:00Z", timezone: "Europe/Nicosia" }], activeScanId: "s1",
  briefs: [], scores: [], questions: [{ state: "open" }], matches: [], matchCount: 3, outside: { now: 2, first: null } };
const vA = buildToday({ ...base, approvals, outreach, events, placements, asks: [{ id: "k1", kind: "manual_step", title: "Verify your G2 profile", urgent: false, state: "open" }] } as any);
const vB = buildToday({ ...base, subject: { ...base.subject, display_name: "Aloya CY", primary_url: "https://aloya.cy" }, approvals, outreach, events: events.slice(1, 2).concat(events.slice(3)), placements: [] } as any);
const rowsB: ImpactRows = { ...rowsA, subject: { ...rowsA.subject, name: "Aloya CY", site: "aloya.cy", plan: "starter" }, planStart: "2026-12-04T04:14:00Z", placements: [], results: [], mentions: [], authority: [], ai: [], outsideFirst: 0,
  scores: [{ total: 22, created_at: "2026-11-25T13:00:00Z" }, { total: 35, created_at: "2026-11-26T21:21:00Z" }], flags: { ...flags, aiCitations: false } };
// "live" (third arg): asset and favicon URLs point at the live Worker, motion is settled (for the VPS browser /screenshot)
const LIVE = process.argv[3] === "live"; const W = "https://prmonster.stauniverse.tech";
const fixLive = (h: string) => h.replaceAll('src="/a/', `src="${W}/a/`).replaceAll('src="/api/fav', `src="${W}/api/fav`).replace('location.hash.indexOf("still") >= 0', "true");
const fixLocal = (h: string) => h.replace(/\/a\/today-monster-([a-z]+)\.png/g, "img/monster-$1.png").replaceAll("/a/prmonster-logo-transparent-onlight-1200.webp", "img/wordmark.png")
  .replace(/\/api\/fav\?sz=64&amp;domain=([a-z0-9.-]+)/g, (_m, d) => `img/fav/${d}.png`);
const fix = LIVE ? fixLive : fixLocal;
writeFileSync(`${out}/month2.html`, fix(todayNativePage(vA, { now: NOW, tier: "pro", readOnly: false, proof: true, impact: buildImpact(rowsA) })));
writeFileSync(`${out}/day3.html`, fix(todayNativePage(vB, { now: NOW, tier: "starter", readOnly: false, proof: false, impact: buildImpact(rowsB) })));
console.log("wrote", out);
